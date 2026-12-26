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
  about: "About", toLight: "Switch to light colours", toDark: "Switch to dark colours", replay: "Play again", invite: "Invite an agent", inviteShort: "Invite", pause: "Pause", resume: "Resume",
  pauseHint: "Stop the agents from sending messages. You can still write.", resumeHint: "Let the agents send messages again.", send: "Send", close: "Close", copy: "Copy", copied: "Copied",
  agentName: "Name of the agent (a-z, 0-9, -)", folderPath: "Full path of the folder", paste: "Paste this to the agent",
  prompt: "Read {0} and join the huddle as \"{1}\". Follow the rules in that file and keep listening until I tell you to leave.",
  all: "everyone", human: "You", placeholder: "Write a message. Shift+Enter starts a new line.",
  listening: "listening", working: "working", away: "away",
  notEmpty: "This folder already has other files in it. Choose an empty folder.",
  failed: "That did not work: {0}", paused: "Paused. The agents cannot send messages.",
  rules: "Rules", rulesText: "Rules for the agents in this room", lead: "Lead today", nobody: "Nobody", rotate: "Another agent every day",
  leadHint: "The lead collects the views of the others and gives you one summary.", limitLabel: "Agent messages in a row before they wait for you (1 to 20)",
  rulesHint: "The agents get changes with their next message. Rules never give permission to push, delete or publish.", save: "Save", cancel: "Cancel",
  saved: "Saved. The agents get the rules with their next message.",
  limit: "The agents have sent {0} messages in a row and now wait for you.", empty: "No agent here yet. Invite one to begin.",
};
const $ = (id) => document.getElementById(id);
const NAME = /^[a-z0-9][a-z0-9-]{0,19}$/;
let room = null;
let settings = { paused: false, limit: 4, lead: null, leadDay: "", rotate: true };
let messages = [];
let known = new Set();
let agents = new Map();
let previous = null;
let lead = "";

// The agent that sums up today. With daily turns the next name in the alphabet follows every day.
// settings.lead: a name, "" for nobody, null as long as the human has not chosen. huddle.mjs has the same function.
function leadOf({ lead, leadDay, rotate }, names, today) {
  if (lead === "" || !names.length) return "";
  if (!rotate && lead) return lead;
  const sorted = [...names].sort();
  const days = rotate ? Math.round((Date.parse(today) - (Date.parse(leadDay) || 0)) / 86400000) : 0;
  const at = Math.max(0, sorted.indexOf(lead)) + days;
  return sorted[((at % sorted.length) + sorted.length) % sorted.length];
}
const localDay = (date = new Date()) => [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, "0")).join("-");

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
  if (!Number.isInteger(settings.limit) || settings.limit < 1 || settings.limit > 20) settings.limit = 4;
  if (!names.includes("RULES.md")) await write(folder, "RULES.md", $("defaults").textContent);
  await write(folder, "HUDDLE.md", $("guide").textContent);
  await write(folder, "huddle.mjs", $("helper").textContent);
  room = folder;
  messages = [];
  known = new Set();
  agents = new Map();
  $("messages").replaceChildren();
  store("readwrite", (rooms) => rooms.put(folder, "last")).catch(() => {});
  $("start").hidden = true;
  $("room").textContent = $("room").title = folder.name;
  $("room").hidden = false;
  document.title = `${folder.name} · AgentHuddle`;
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
  const leading = leadOf(settings, [...found.keys()], localDay());
  const changed = leading !== lead || JSON.stringify([...found]) !== JSON.stringify([...agents]);
  agents = found;
  lead = leading;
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

// Every agent keeps one colour, in the order in which they appear.
const colours = new Map();
function face(name) {
  if (!colours.has(name)) colours.set(name, colours.size % 6);
  const made = element("span", `face c${colours.get(name)}`, name[0].toUpperCase());
  made.setAttribute("aria-hidden", "true");
  return made;
}

// Shows `code`, **bold**, web addresses and ``` blocks. Everything stays text; a message can never add markup.
function link(address, shown) {
  const made = element("a");
  made.href = address;
  made.target = "_blank";
  made.rel = "noopener noreferrer";
  made.append(shown);
  return made;
}
function inline(target, text) {
  let end = 0;
  for (const found of text.matchAll(/`([^`\n]+)`|\*\*([^\n]+?)\*\*|https?:\/\/[^\s<>"'`*()（）「」，。、；！？]+/g)) {
    const [whole, code, bold] = found;
    target.append(text.slice(end, found.index));
    end = found.index + whole.length;
    if (code) target.append(/^https?:\/\/\S+$/.test(code) ? link(code, element("code", "", code)) : element("code", "", code));
    else if (bold) inline(target.appendChild(element("b")), bold);
    else {
      const address = whole.replace(/[.,;:!?]+$/, "");
      target.append(link(address, address), whole.slice(address.length));
    }
  }
  target.append(text.slice(end));
}
function format(text) {
  const made = element("div", "text");
  text.split(/^```[^\n]*\n([\s\S]*?)\n?^```[ \t]*$\n?/m).forEach((part, i) => {
    if (i % 2) made.append(element("pre", "", part));
    else if (part.trim()) inline(made, part.replace(/^\n+|\n+$/g, ""));
  });
  return made;
}

function draw(scroll) {
  for (const item of document.querySelectorAll("[data-t]")) item.textContent = t(item.dataset.t);
  $("text").placeholder = t("placeholder");
  $("text").setAttribute("aria-label", t("placeholder"));
  $("pause").lastElementChild.textContent = t(settings.paused ? "resume" : "pause");
  $("pause").title = t(settings.paused ? "resumeHint" : "pauseHint");
  $("pause").classList.toggle("paused", settings.paused);
  if (previous) $("again").textContent = t("again", previous.name);
  if (!room) return;

  const sorted = [...messages].sort((a, b) => (a.id < b.id ? -1 : 1));
  for (const { from } of sorted) if (from !== "human") face(from);
  $("agents").replaceChildren(
    ...[...agents].map(([name, state]) => {
      const known = ["listening", "working"].includes(state) ? state : "away";
      const item = element("span");
      const picture = face(name);
      picture.append(element("i", `dot ${known}`));
      const label = element("span", "", name);
      label.append(element("small", "", name === lead ? `${t(known)} · ★ lead` : t(known)));
      item.append(picture, label);
      return item;
    }),
  );
  $("invite").className = agents.size ? "" : "main";
  const chosen = $("to").value || "all";
  $("to").replaceChildren(...["all", ...agents.keys()].map((name) => new Option(`To ${who(name)}`, name)));
  $("to").value = agents.has(chosen) ? chosen : "all";

  const list = $("messages");
  const nearEnd = $("scroll").scrollHeight - $("scroll").scrollTop - $("scroll").clientHeight < 160;
  let last = null;
  let day = "";
  list.replaceChildren(
    ...sorted.flatMap((message) => {
      const made = [];
      const time = timeOf(message.id);
      const date = time ? time.toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric" }) : day;
      if (date !== day) made.push(element("div", "day", date));
      const human = message.from === "human";
      // Messages from one sender to the same reader within five minutes stand together under one name.
      const before = last && timeOf(last.id);
      const next = time && before && date === day && last.from === message.from && last.to === message.to && time - before < 300000;
      const card = element("article", `message${human ? " human" : ""}${next ? " next" : ""}`);
      const meta = element("div", "meta");
      meta.append(element("b", "", who(message.from)), element("span", "", `to ${who(message.to)}`));
      if (time) meta.append(element("time", "", time.toLocaleTimeString("en", { hour: "2-digit", minute: "2-digit", hour12: false })));
      if (!human) card.append(face(message.from));
      card.append(meta, format(message.text));
      day = date;
      last = message;
      return [...made, card];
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
$("rules").onclick = attempt(async () => {
  let text = "";
  try {
    text = await read(room, "RULES.md");
  } catch (error) {
    if (error.name !== "NotFoundError") throw error;
  }
  $("rulesText").value = text;
  $("rulesError").textContent = "";
  $("limit").value = settings.limit;
  const names = [...new Set([...agents.keys(), lead])].filter(Boolean).sort();
  $("lead").replaceChildren(new Option(t("nobody"), ""), ...names.map((name) => new Option(name, name)));
  $("lead").value = lead;
  $("lead").disabled = !names.length;
  $("rotate").checked = settings.rotate;
  $("rotate").disabled = !lead;
  $("rulesDialog").showModal();
});
$("lead").onchange = () => ($("rotate").disabled = !$("lead").value);
$("rulesCancel").onclick = () => $("rulesDialog").close();
$("rulesForm").onsubmit = async (event) => {
  event.preventDefault();
  try {
    const next = { ...settings, limit: Number($("limit").value) };
    // Without agents there is nobody to choose yet: keep the daily turns.
    if (!$("lead").disabled) Object.assign(next, { lead: $("lead").value, leadDay: localDay(), rotate: $("rotate").checked });
    await write(room, "RULES.md", `${$("rulesText").value.trim()}\n`);
    await write(room, "settings.json", JSON.stringify(next));
    settings = next;
    lead = leadOf(settings, [...agents.keys()], localDay());
    $("rulesDialog").close();
    draw();
    notice(t("saved"));
  } catch (error) {
    $("rulesError").textContent = t("failed", error.message);
  }
};
// Follows the system until the visitor chooses.
const systemDark = matchMedia("(prefers-color-scheme: dark)");
const isDark = () => (document.documentElement.style.colorScheme || (systemDark.matches ? "dark" : "light")) === "dark";
function drawTheme() {
  $("theme").classList.toggle("dark", isDark());
  $("theme").title = t(isDark() ? "toLight" : "toDark");
  $("theme").setAttribute("aria-label", $("theme").title);
}
systemDark.onchange = drawTheme;
const calm = matchMedia("(prefers-reduced-motion: reduce)");
function switchTheme() {
  const next = isDark() ? "light" : "dark";
  document.documentElement.style.colorScheme = next;
  drawTheme();
  try {
    localStorage.setItem("huddle-theme", next);
  } catch {
    // Storage is blocked: the choice lasts until the page is closed.
  }
}
$("theme").onclick = () => {
  if (calm.matches || !document.startViewTransition) return switchTheme();
  // A second click skips the running fade; that is no error.
  document.startViewTransition(switchTheme).ready.catch(() => {});
};
$("replay").title = t("replay");
$("replay").setAttribute("aria-label", t("replay"));
$("replay").onclick = $("scene").onclick = () => {
  $("scene").classList.remove("play");
  void $("scene").offsetWidth; // Without this the browser would not start the animation again.
  $("scene").classList.add("play");
};
drawTheme();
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
