"use strict";
const TEXT = {
  title: "Talk with all your AI agents in one room",
  intro: "Claude, Antigravity and other agents on your computer can discuss, review each other's work and answer you here.",
  step1: "Choose a new, empty folder. It becomes the chat room. The browser refuses Documents, Desktop, Downloads and your user folder themselves (“contains system files”), so make a folder inside one of them.",
  step2: "Copy the invitation and paste it to each agent.",
  step3: "Write to one of them or to everyone.",
  open: "Choose a folder", again: "Open “{0}” again",
  unsupported: "This browser cannot open folders. Use Chrome or Edge on a computer.",
  privacy: "The messages are files in your folder. This page does not send them anywhere. The agents you invite do send what they read to their own AI service.",
  about: "About", invite: "Invite an agent", pause: "Pause", resume: "Resume", send: "Send", close: "Close", copy: "Copy", copied: "Copied",
  agentName: "Name of the agent (a-z, 0-9, -)", folderPath: "Full path of the folder", paste: "Paste this to the agent",
  prompt: "Read {0} and join the huddle as \"{1}\". Follow the rules in that file and keep listening until I tell you to leave.",
  all: "Everyone", human: "You", placeholder: "Write a message (Enter sends, Shift+Enter starts a new line)",
  listening: "listening", working: "working", away: "away",
  notEmpty: "This folder already has other files in it. Choose an empty folder.",
  failed: "That did not work: {0}", paused: "Paused. The agents cannot send messages.",
  limit: "The agents have sent {0} messages in a row and now wait for you.", empty: "No agent here yet. Invite one to begin.",
};
const $ = (id) => document.getElementById(id);
const NAME = /^[a-z0-9][a-z0-9-]{0,19}$/;
let room = null;
let settings = { paused: false, limit: 4 };
let messages = [];
let known = new Set();
let agents = new Map();
let previous = null;

const t = (key, ...values) => TEXT[key].replace(/\{(\d)\}/g, (_, i) => values[i]);

// The browser remembers the chosen folder in IndexedDB.
function store(mode, action) {
  return new Promise((done, fail) => {
    const opening = indexedDB.open("agent-huddle", 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore("rooms");
    opening.onerror = () => fail(opening.error);
    opening.onsuccess = () => {
      const request = action(opening.result.transaction("rooms", mode).objectStore("rooms"));
      request.onsuccess = () => done(request.result);
      request.onerror = () => fail(request.error);
    };
  });
}

async function write(folder, name, text) {
  const file = await (await folder.getFileHandle(name, { create: true })).createWritable();
  await file.write(text);
  await file.close();
}
async function read(folder, name) {
  return (await (await folder.getFileHandle(name)).getFile()).text();
}

function parse(id, text) {
  const [head, ...rest] = text.replace(/\r\n/g, "\n").split("\n\n");
  const field = (key) => (head.match(new RegExp(`^${key}:\\s*(.*)$`, "im")) || [])[1]?.trim() ?? "";
  if (!NAME.test(field("from")) || !NAME.test(field("to"))) return null;
  return { id, from: field("from"), to: field("to"), text: rest.join("\n\n").trim() };
}

function timeOf(id) {
  const p = id.match(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)/);
  return p ? new Date(Date.UTC(p[1], p[2] - 1, p[3], p[4], p[5], p[6])) : null;
}

async function enter(folder) {
  const names = [];
  for await (const name of folder.keys()) names.push(name);
  if (names.length && !names.includes("settings.json")) return notice(t("notEmpty"));
  if (names.length && !names.includes("messages")) return notice(t("notEmpty"));
  await folder.getDirectoryHandle("messages", { create: true });
  await folder.getDirectoryHandle("agents", { create: true });
  if (names.includes("settings.json")) settings = { ...settings, ...JSON.parse(await read(folder, "settings.json")) };
  else await write(folder, "settings.json", JSON.stringify(settings));
  await write(folder, "HUDDLE.md", $("guide").textContent);
  await write(folder, "huddle.mjs", $("helper").textContent);
  room = folder;
  messages = [];
  known = new Set();
  agents = new Map();
  $("messages").replaceChildren();
  store("readwrite", (rooms) => rooms.put(folder, "last")).catch(() => {});
  $("start").hidden = true;
  $("tools").hidden = $("form").hidden = false;
  draw();
  watch(folder);
}

async function refresh(folder) {
  const box = await folder.getDirectoryHandle("messages");
  const fresh = [];
  for await (const name of box.keys()) if (name.endsWith(".md") && !known.has(name)) fresh.push(name);
  for (const name of fresh.sort()) {
    if (known.has(name)) continue; // another refresh took it meanwhile
    known.add(name);
    try {
      const text = await read(box, name);
      const message = parse(name, text);
      if (message) messages.push(message);
      // The browser creates a file empty and fills it a moment later: look again next time.
      else if (!text.trim()) known.delete(name);
    } catch (error) {
      known.delete(name);
      throw error;
    }
  }
  const people = await folder.getDirectoryHandle("agents");
  const found = new Map();
  for await (const name of people.keys()) {
    const agent = name.replace(/\.json$/, "");
    if (!name.endsWith(".json") || !NAME.test(agent)) continue;
    try {
      const { state, at } = JSON.parse(await read(people, name));
      found.set(agent, state === "listening" && Date.now() - at > 20000 ? "away" : state);
    } catch {
      found.set(agent, agents.get(agent) ?? "away");
    }
  }
  for (const { from } of messages) if (from !== "human" && !found.has(from)) found.set(from, "away");
  const changed = JSON.stringify([...found]) !== JSON.stringify([...agents]);
  agents = found;
  if (fresh.length || changed) draw(fresh.length > 0);
}

async function watch(folder) {
  while (room === folder) {
    try {
      await refresh(folder);
    } catch (error) {
      // A file may vanish while an agent replaces it; report only what stays wrong.
      if (error.name !== "NotFoundError") notice(t("failed", error.message));
    }
    await new Promise((done) => setTimeout(done, 1000));
  }
}

const who = (name) => (name === "human" || name === "all" ? t(name) : name);
const notice = (text) => ($("notice").textContent = text);
function element(tag, className, text) {
  const made = document.createElement(tag);
  if (className) made.className = className;
  if (text !== undefined) made.textContent = text;
  return made;
}

function draw(scroll) {
  for (const item of document.querySelectorAll("[data-t]")) item.textContent = t(item.dataset.t);
  $("text").placeholder = t("placeholder");
  $("text").setAttribute("aria-label", t("placeholder"));
  $("pause").textContent = t(settings.paused ? "resume" : "pause");
  if (previous) $("again").textContent = t("again", previous.name);
  if (!room) return;

  $("agents").replaceChildren(
    ...[...agents].map(([name, state]) => {
      const item = element("span");
      const known = ["listening", "working"].includes(state) ? state : "away";
      item.append(element("span", `dot ${known}`), `${name} · ${t(known)}`);
      return item;
    }),
  );
  const chosen = $("to").value || "all";
  $("to").replaceChildren(...["all", ...agents.keys()].map((name) => new Option(who(name), name)));
  $("to").value = agents.has(chosen) ? chosen : "all";

  const list = $("messages");
  const nearEnd = $("scroll").scrollHeight - $("scroll").scrollTop - $("scroll").clientHeight < 160;
  list.replaceChildren(
    ...[...messages].sort((a, b) => (a.id < b.id ? -1 : 1)).map((message) => {
      const card = element("article", `message${message.from === "human" ? " human" : ""}`);
      const meta = element("div", "meta");
      meta.append(element("b", "", who(message.from)), element("span", "", `→ ${who(message.to)}`));
      const time = timeOf(message.id);
      if (time) meta.append(element("time", "", time.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })));
      card.append(meta, element("div", "text", message.text));
      return card;
    }),
  );
  if (scroll && nearEnd) $("scroll").scrollTop = $("scroll").scrollHeight;

  const turns = messages.length - 1 - messages.map((message) => message.from).lastIndexOf("human");
  notice(settings.paused ? t("paused") : !agents.size ? t("empty") : turns >= settings.limit ? t("limit", turns) : "");
}

function drawPrompt() {
  const folder = ($("path").value.trim() || "…").replace(/^"|"$/g, "").replace(/[\\/]+$/, "");
  $("prompt").value = t("prompt", `${folder}${folder.includes("\\") ? "\\" : "/"}HUDDLE.md`, $("name").value.trim());
  $("copy").disabled = folder === "…" || !NAME.test($("name").value.trim()) || ["human", "all"].includes($("name").value.trim());
  $("copy").textContent = t("copy");
}

const attempt = (action) => async (event) => {
  try {
    notice("");
    await action(event);
  } catch (error) {
    if (error.name !== "AbortError") notice(t("failed", error.message));
  }
};

$("open").onclick = attempt(async () => enter(await showDirectoryPicker({ id: "huddle", mode: "readwrite" })));
$("again").onclick = attempt(async () => {
  if ((await previous.requestPermission({ mode: "readwrite" })) === "granted") await enter(previous);
});
$("form").onsubmit = attempt(async (event) => {
  event.preventDefault();
  const text = $("text").value.trim();
  if (!text) return;
  $("text").value = "";
  const stamp = new Date().toISOString().replace(/[-:.]/g, "");
  try {
    const box = await room.getDirectoryHandle("messages");
    await write(box, `${stamp}-human-${Math.random().toString(36).slice(2, 6)}.md`, `from: human\nto: ${$("to").value}\n\n${text}\n`);
  } catch (error) {
    $("text").value = text;
    throw error;
  }
  $("scroll").scrollTop = $("scroll").scrollHeight;
  await refresh(room);
});
$("text").onkeydown = (event) => {
  // While an input method is choosing characters, Enter belongs to it (keyCode 229 in some browsers).
  if (event.key !== "Enter" || event.shiftKey || event.isComposing || event.keyCode === 229) return;
  event.preventDefault();
  if (!event.repeat) $("form").requestSubmit();
};
$("pause").onclick = attempt(async () => {
  const next = { ...settings, paused: !settings.paused };
  await write(room, "settings.json", JSON.stringify(next));
  settings = next;
  draw();
});
$("invite").onclick = () => {
  $("path").value = localStorage.getItem(`huddle-path:${room.name}`) ?? "";
  drawPrompt();
  $("dialog").showModal();
};
$("about").onclick = () => $("aboutDialog").showModal();
$("aboutClose").onclick = () => $("aboutDialog").close();
$("name").oninput = drawPrompt;
$("path").oninput = () => {
  localStorage.setItem(`huddle-path:${room.name}`, $("path").value);
  drawPrompt();
};
$("close").onclick = () => $("dialog").close();
$("copy").onclick = attempt(async () => {
  await navigator.clipboard.writeText($("prompt").value);
  $("copy").textContent = t("copied");
});

if (!window.showDirectoryPicker) {
  $("open").hidden = true;
  $("unsupported").hidden = false;
} else {
  store("readonly", (rooms) => rooms.get("last")).then((folder) => {
    if (!folder) return;
    previous = folder;
    $("again").hidden = false;
    draw();
  }).catch(() => {});
}
draw();
