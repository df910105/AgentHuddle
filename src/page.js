"use strict";
const TEXT = {
  title: "Talk with all your AI agents in one room",
  intro: "Claude, Antigravity and other agents on your computer can discuss, review each other's work and answer you here.",
  step1: "Choose a new, empty folder. It becomes the chat room. The browser refuses Documents, Desktop, Downloads and your user folder themselves (“contains system files”), so make a folder inside one of them.",
  step2: "Copy the invitation and paste it to each agent.",
  step3: "Write your message. It goes to the lead of the day; use @name for another agent, or @all for everyone.",
  open: "Choose a folder", again: "Open “{0}” again",
  unsupported: "This browser cannot open folders. Use Chrome or Edge on a computer.",
  privacy: "The messages are files in your folder. This page does not send them anywhere. The agents you invite do send what they read to their own AI service.",
  about: "About", toLight: "Switch to light colours", toDark: "Switch to dark colours", replay: "Play again", latest: "Go to the latest message", latestNew: "New messages: go to the latest", newMessages: "New messages", invite: "Invite an agent", inviteShort: "Invite", pause: "Pause", resume: "Resume",
  pauseHint: "Stop the agents from sending messages. You can still write.", resumeHint: "Let the agents send messages again.", send: "Send", close: "Close", copy: "Copy", copied: "Copied",
  agentName: "Name of the agent (a-z, 0-9, -)", folderPath: "Full path of the folder", folder: "Folder", change: "Change",
  pathHint: "Paste it once: right-click the folder and choose “Copy as path”.", pathHintMac: "Paste it once: right-click the folder, hold Option and choose “Copy as Pathname”.",
  pathOther: "This is not the full path of “{0}”, the folder you opened.",
  paste: "Paste this to the agent",
  prompt: "Read {0} and join the huddle as \"{1}\". Follow the rules in that file and keep listening until I tell you to leave.",
  all: "everyone", human: "You", placeholder: "Write a message, or type @ for agents and / for commands. Shift+Enter starts a new line.",
  listening: "listening", working: "working", away: "away",
  notEmpty: "This folder already has other files in it. Choose an empty folder.",
  failed: "That did not work: {0}", paused: "Paused. The agents cannot send messages.",
  rules: "Rules", rulesText: "Rules for the agents in this room", lead: "Lead today", nobody: "Nobody", rotate: "Another agent every day",
  leadHint: "The lead collects the views of the others and gives you one summary.", limitLabel: "Agent messages in a row before they wait for you (1 to 20)",
  rulesHint: "The agents get changes with their next message. Rules never give permission to push, delete or publish.", save: "Save", cancel: "Cancel",
  rulesReset: "Reset to default",
  saved: "Saved. The agents get the rules with their next message.",
  limit: "The agents have sent {0} messages in a row and now wait for you.",
  to: "To {0}", roomCommand: "Room command (not sent to agents)",
  usageAbout: "Ask how much of their allowance the agents have used",
  statusAbout: "Ask what the agents are working on",
  leadAbout: "Change today's lead (/lead @name or /lead nobody)",
  leaveAbout: "Ask all or one agent to stop listening and leave",
  archiveAbout: "Move current messages into an archive subfolder",
  clearAbout: "Clear this screen (keeps the messages and the agents' memory)",
  summaryAbout: "Ask the lead to summarize the current discussion",
  helpAbout: "List all commands",
  noAgent: "There is no agent called “{0}” here.",
  badCommand: "Usage: {0}",
  needLead: "There is no lead today. Set one first with /lead @name, or mention an agent with @name.",
  usageAsked: "Asked. Point at an agent at the top to see its usage; it updates as soon as the agent answers.",
  statusAsked: "Asked {0} for a status. The answer comes as a message.",
  leaveAsked: "Asked {0} to leave. To bring an agent back later, invite it again or ask it in its own window to rejoin.",
  summaryAsked: "Asked {0} for a summary.",
  leadCurrent: "Lead today: {0}. Write /lead @name or /lead nobody to change it.",
  leadSet: "Lead set to {0}. Agents get this with their next message.",
  leadSetRotate: "Lead today: {0}. Tomorrow: {1} (daily rotation). Agents get this with their next message.",
  leadNobody: "Lead set to nobody. Agents get this with their next message.",
  archiveTitle: "Archive current messages?",
  archiveBody: "Move {0} messages from messages/ into a new subfolder under archive/. Nothing is deleted.",
  archiveSafe: "Each message is copied and verified before the original is moved out of messages/. Messages an agent has not read yet will not be delivered after archiving.",
  archiveConfirm: "Archive", archiveEmpty: "There are no messages to archive.",
  archived: "Moved {0} messages to archive/{1}.",
  archivedPartial: "Moved {0} messages to archive/{1}, then stopped: {2}",
  archiveHidden: "{0} of them are hidden by /clear.",
  cleared: "Screen cleared. All messages are kept.", clearEmpty: "There is nothing to clear.", earlier: "Show earlier messages ({0})",
  helpTitle: "Commands",
  helpMention: "Type @name anywhere to address one or more agents, or @all for everyone. Without a name, the message goes to today's lead, or to everyone if the lead is not there.",
  usageOf: "Usage of {0}", fiveHour: "5-hour limit", weekly: "Weekly limit", tokens: "This conversation", unknown: "Not available",
  used: "{0}% used", resets: "resets {0}", wasReset: "old number, reset {0}", tokenCount: "{0} tokens", tokenOf: "{0} of {1} tokens",
  removeAgent: "Remove from room", removed: "{0} is hidden until it comes back. Its messages stay.",
  reported: "Reported {0}", noReport: "No report yet. Write /usage to ask.",
  usageWhen: "Agents report their usage", usageAsk: "only when I write /usage", usageAnswer: "with every answer", usageEvery: "with an answer, at most every", minutes: "minutes",
  usageHint: "No agent is woken only for a report. An agent that has reached its limit cannot report; you then see its last numbers.",
  empty: "No agent here yet. Invite one to begin.",
};
const $ = (id) => document.getElementById(id);
const NAME = /^[a-z0-9][a-z0-9-]{0,19}$/;
let room = null;
let settings = { paused: false, limit: 4, lead: null, leadDay: "", rotate: true, usage: "ask", usageEvery: 30, cleared: "" }; // cleared: the last message that /clear hid
let messages = [];
let known = new Set();
let opened = false; // the messages that were already in the folder have been read
let arrivals = new Map(); // when each message came that still moves into place
let unread = false; // a message came while the human read further up
let missed = 0; // messages of agents that came while the page was out of sight
let mark = ""; // the first of them: a line stands above it
let agents = new Map();
let usage = new Map();
let archiving = false;
let pendingArchive = [];
let reportedPath = ""; // where the folder is, as the last agent that listened wrote it
let pinned = ""; // the agent whose usage stays open after a click
let tip = { text: "", key: "" }; // the standing notice, such as "Paused"
let dismissed = ""; // the key of the standing notice that the human closed
let choices = [];
let choice = 0;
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
// An agent the human removed from the room stays away until it does or says something after that.
function isRemoved(removed, name, at, messages) {
  const since = removed?.[name];
  if (!(since > 0 && since < 1e14) || at > since) return false;
  const stamp = new Date(since).toISOString().replace(/[-:.]/g, "");
  return !messages.some((message) => message.from === name && message.id > stamp);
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
async function writeBytes(folder, name, bytes) {
  const file = await (await folder.getFileHandle(name, { create: true })).createWritable();
  await file.write(bytes);
  await file.close();
}
async function readBytes(folder, name) {
  return new Uint8Array(await (await (await folder.getFileHandle(name)).getFile()).arrayBuffer());
}
const sameBytes = (a, b) => a.length === b.length && a.every((byte, i) => byte === b[i]);

// "to" holds one name, or several with commas.
const readers = (to) => to.split(",").map((name) => name.trim());
function parse(id, text) {
  const [head, ...rest] = text.replace(/\r\n/g, "\n").split("\n\n");
  const field = (key) => (head.match(new RegExp(`^${key}:\\s*(.*)$`, "im")) || [])[1]?.trim() ?? "";
  if (!NAME.test(field("from")) || !readers(field("to")).every((name) => NAME.test(name))) return null;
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
  if (names.includes("settings.json")) settings = { ...settings, cleared: "", removed: {}, ...JSON.parse(await read(folder, "settings.json")) };
  else await write(folder, "settings.json", JSON.stringify(settings));
  if (!Number.isInteger(settings.limit) || settings.limit < 1 || settings.limit > 20) settings.limit = 4;
  if (typeof settings.cleared !== "string") settings.cleared = "";
  if (typeof settings.removed !== "object" || !settings.removed) settings.removed = {};
  if (!["ask", "answer", "every"].includes(settings.usage)) settings.usage = "ask";
  if (!Number.isInteger(settings.usageEvery) || settings.usageEvery < 1 || settings.usageEvery > 1440) settings.usageEvery = 30;
  if (!names.includes("RULES.md")) await write(folder, "RULES.md", $("defaults").textContent);
  await write(folder, "HUDDLE.md", $("guide").textContent);
  await write(folder, "huddle.mjs", $("helper").textContent);
  // The room may stand inside a project: keep what is said out of Git. A .gitignore that is there stays as it is.
  if (!names.includes(".gitignore")) {
    try {
      await write(folder, ".gitignore", "# AgentHuddle: keep this chat room out of Git.\n*\n");
    } catch {
      // Some browsers refuse such a name; the room works without it.
    }
  }
  room = folder;
  messages = [];
  known = new Set();
  opened = unread = false;
  missed = 0;
  mark = "";
  arrivals = new Map();
  agents = new Map();
  usage = new Map();
  reportedPath = "";
  pinned = "";
  $("messages").replaceChildren();
  store("readwrite", (rooms) => rooms.put(folder, "last")).catch(() => {});
  $("start").hidden = true;
  $("room").textContent = $("room").title = folder.name;
  $("room").hidden = false;
  drawTitle();
  $("tools").hidden = $("form").hidden = false;
  draw();
  watch(folder);
}

async function refresh(folder) {
  if (archiving) return;
  const box = await folder.getDirectoryHandle("messages");
  const before = [...known];
  const present = new Set();
  const fresh = [];
  for await (const name of box.keys()) {
    if (!name.endsWith(".md")) continue;
    present.add(name);
    if (!known.has(name)) fresh.push(name);
  }
  let removed = false;
  for (const id of before) {
    if (!present.has(id)) {
      known.delete(id);
      removed = true;
    }
  }
  if (removed) messages = messages.filter((message) => known.has(message.id));
  for (const name of fresh.sort()) {
    if (known.has(name)) continue; // another refresh took it meanwhile
    known.add(name);
    try {
      const text = await read(box, name);
      const message = parse(name, text);
      if (message) {
        messages.push(message);
        if (opened) arrivals.set(name, performance.now());
        if (opened && document.hidden && message.from !== "human") {
          missed++;
          if (!mark || name < mark) mark = name; // a file read late can be the older one
          drawTitle();
        }
      }
      // The browser creates a file empty and fills it a moment later: look again next time.
      else if (!text.trim()) known.delete(name);
    } catch (error) {
      known.delete(name);
      throw error;
    }
  }
  const people = await folder.getDirectoryHandle("agents");
  const found = new Map();
  const seenAt = new Map();
  const reports = new Map();
  let newest = { path: "", at: -1 };
  for await (const name of people.keys()) {
    if (name.endsWith(".usage.json")) {
      const owner = name.slice(0, -11);
      try {
        reports.set(owner, usageLines(JSON.parse(await read(people, name))));
      } catch {
        if (usage.has(owner)) reports.set(owner, usage.get(owner));
      }
      continue;
    }
    const agent = name.replace(/\.json$/, "");
    if (!name.endsWith(".json") || !NAME.test(agent)) continue;
    try {
      const { state, at, folder: place } = JSON.parse(await read(people, name));
      const path = placeOf(place, folder.name);
      if (path && at > newest.at) newest = { path, at };
      seenAt.set(agent, at);
      found.set(agent, state === "listening" && Date.now() - at > 20000 ? "away" : state);
    } catch {
      found.set(agent, agents.get(agent) ?? "away");
    }
  }
  for (const { from } of messages) if (from !== "human" && !found.has(from)) found.set(from, "away");
  for (const name of [...found.keys()]) if (isRemoved(settings.removed, name, seenAt.get(name), messages)) found.delete(name);
  const leading = leadOf(settings, [...found.keys()], localDay());
  const changed = leading !== lead || JSON.stringify([...found]) !== JSON.stringify([...agents]) || JSON.stringify([...reports]) !== JSON.stringify([...usage]);
  agents = found;
  if (newest.path) reportedPath = newest.path;
  usage = reports;
  lead = leading;
  if (fresh.length || removed || changed) draw(fresh.length > 0);
  opened = true;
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

const who = (to) => readers(to).map((name) => (name === "human" || name === "all" ? t(name) : name)).join(", ");

// An agent's report as lines of name and value. The file is only data: whatever is no number counts as unknown.
function usageLines(report) {
  const number = (key) => (Number.isFinite(report?.[key]) && report[key] >= 0 ? report[key] : null);
  const time = (key) => {
    const at = new Date(number(key) ?? NaN);
    return isNaN(at) ? "" : at.toLocaleString("en", { weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false });
  };
  const limit = (key) => {
    if (number(key) === null) return t("unknown");
    const reset = time(`${key}Reset`);
    const over = number(`${key}Reset`) <= Date.now();
    return [t("used", number(key)), reset && t(over ? "wasReset" : "resets", reset)].filter(Boolean).join(", ");
  };
  const count = (key) => number(key).toLocaleString("en");
  const tokens = number("tokens") === null ? t("unknown") : number("tokenLimit") ? t("tokenOf", count("tokens"), count("tokenLimit")) : t("tokenCount", count("tokens"));
  return { lines: [[t("fiveHour"), limit("fiveHour")], [t("weekly"), limit("weekly")], [t("tokens"), tokens]], at: time("at") };
}

// The agents named with @. Names inside `code` do not count.
function atNames(text) {
  const plain = text.replace(/```[\s\S]*?```|`[^`\n]*`/g, " ");
  return [...plain.matchAll(/(?<![\w.+-])[@＠]([a-z0-9][a-z0-9-]*)/gi)].map((found) => found[1].toLowerCase());
}
function mentioned(text, agentMap = agents) {
  return [...new Set(atNames(text))].filter((name) => agentMap.has(name));
}
// Who a message is for. Without a name only the lead wakes, because every agent that wakes costs tokens.
function addressed(text, agentMap = agents, currentLead = lead) {
  if (atNames(text).includes("all")) return "all";
  const named = mentioned(text, agentMap);
  if (named.length) return named.join(", ");
  return ["listening", "working"].includes(agentMap.get(currentLead)) ? currentLead : "all";
}
const COMMANDS = {
  "/usage": "usageAbout",
  "/status": "statusAbout",
  "/lead": "leadAbout",
  "/leave": "leaveAbout",
  "/clear": "clearAbout",
  "/archive": "archiveAbout",
  "/summary": "summaryAbout",
  "/help": "helpAbout",
};
const USAGE = /^[/／]usage(?:\s|$)/i;
const STATUS = /^[/／]status(?:\s|$)/i;
const LEAVE = /^[/／]leave(?:\s|$)/i;
const SUMMARY = /^[/／]summary(?:\s|$)/i;

// Parses a known slash command so malformed arguments never fall through as a normal message.
function parseSlash(text, agentMap = agents, currentLead = lead) {
  const match = text.trim().match(/^[/／]([a-z]+)(?:\s+([\s\S]*))?$/i);
  if (!match) return null;
  const cmd = `/${match[1].toLowerCase()}`;
  if (!Object.hasOwn(COMMANDS, cmd)) return null;
  const arg = (match[2] ?? "").trim();
  if (cmd === "/help" || cmd === "/archive" || cmd === "/clear") {
    return arg ? { cmd, error: ["badCommand", cmd] } : { cmd, local: true };
  }
  if (cmd === "/lead") {
    if (!arg) return { cmd, local: true, target: null };
    const tokens = arg.split(/\s+/);
    if (tokens.length > 1) return { cmd, error: ["badCommand", "/lead @name"] };
    const raw = tokens[0].replace(/^[@＠]/, "");
    const target = raw.toLowerCase();
    if (target !== "nobody" && !agentMap.has(target)) return { cmd, error: ["noAgent", raw] };
    return { cmd, local: true, target };
  }
  if (cmd === "/usage" || cmd === "/status" || cmd === "/leave") {
    if (!arg) return { cmd, to: "all" };
    const targets = [];
    for (const token of arg.split(/[\s,]+/).filter(Boolean)) {
      const raw = token.replace(/^[@＠]/, "");
      const name = raw.toLowerCase();
      if (name === "all") return { cmd, to: "all" };
      if (!agentMap.has(name)) return { cmd, error: ["noAgent", raw] };
      if (!targets.includes(name)) targets.push(name);
    }
    return { cmd, to: targets.join(", ") || "all" };
  }
  if (cmd === "/summary") {
    const named = mentioned(text, agentMap);
    if (named.length) return { cmd, to: named.join(", ") };
    if (currentLead && agentMap.has(currentLead)) return { cmd, to: currentLead };
    return { cmd, error: ["needLead"] };
  }
  return null;
}

function receivers(text) {
  const parsed = parseSlash(text);
  if (parsed) return parsed.to ?? "";
  return addressed(text);
}
function targetLabel(text) {
  const parsed = parseSlash(text);
  if (parsed?.local) return t("roomCommand");
  if (parsed?.error) return t(...parsed.error);
  return t("to", who(receivers(text)));
}

// The list that opens while the human types "/" at the beginning or "@" anywhere.
function suggest() {
  const before = $("text").value.slice(0, $("text").selectionStart);
  const command = before.match(/^[/／]([a-z]*)$/i);
  const name = before.match(/(?<![\w.+-])[@＠]([a-z0-9-]*)$/i);
  const typed = (command ?? name)?.[1].toLowerCase();
  const all = command ? Object.keys(COMMANDS) : name ? [...[...agents.keys()].sort(), ...(agents.size > 1 ? ["all"] : [])].map((agent) => `@${agent}`) : [];
  choices = all.filter((item) => item.slice(1).startsWith(typed));
  // A name typed to its end needs no list; Enter sends then.
  if (choices.length === 1 && choices[0].slice(1) === typed) choices = [];
  choice = 0;
  drawChoices();
}
function drawChoices() {
  $("menu").hidden = !choices.length;
  $("menu").replaceChildren(
    ...choices.map((item, i) => {
      const line = element("li", "", item);
      line.id = `choice${i}`;
      line.setAttribute("role", "option");
      line.setAttribute("aria-selected", i === choice);
      if (COMMANDS[item]) line.append(element("small", "", t(COMMANDS[item])));
      line.onpointerdown = (event) => {
        event.preventDefault(); // the text field keeps the cursor
        take(i);
      };
      return line;
    }),
  );
  $("text").setAttribute("aria-expanded", choices.length > 0);
  if (choices.length) $("text").setAttribute("aria-activedescendant", `choice${choice}`);
  else $("text").removeAttribute("aria-activedescendant");
  $("to").textContent = targetLabel($("text").value);
}
function take(i) {
  const at = $("text").selectionStart;
  const start = $("text").value.slice(0, at).search(/[/／@＠][a-z0-9-]*$/i);
  $("text").setRangeText(`${choices[i]} `, start, at, "end");
  suggest();
}
function notice(text) {
  $("noticeText").textContent = text;
  $("notice").hidden = !text;
}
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
  const made = element("span", `face c${colours.get(name)}`, name.split("-").filter(Boolean).slice(0, 2).map((part) => part[0].toUpperCase()).join(""));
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

// What /clear left on the screen. Ids sort by time.
const onScreen = (all, cleared) => all.filter((message) => message.id > cleared);
async function setCleared(cleared) {
  const next = { ...settings, cleared };
  await write(room, "settings.json", JSON.stringify(next));
  settings = next;
  draw();
}

// Only hides the agent: no file of it is touched. The others keep today's lead.
async function removeAgent(name) {
  const next = { ...settings, removed: { ...settings.removed, [name]: Date.now() } };
  if (settings.lead !== "") {
    const rest = [...agents.keys()].filter((other) => other !== name).sort();
    Object.assign(next, { lead: (lead !== name ? lead : rest.find((other) => other > name) ?? rest[0]) || null, leadDay: localDay() });
  }
  await write(room, "settings.json", JSON.stringify(next));
  settings = next;
  pinned = "";
  await refresh(room);
  draw();
  notice(t("removed", name));
}

// Options an agent offers: lines "A: …", "B: …" at the very end of its message, at least two and in order.
function choicesOf(text) {
  // What stands in a ``` block is only shown, also when the block is not closed.
  const lines = text.replace(/^```[\s\S]*?(?:^```[ \t]*$|(?![\s\S]))/gm, "```").trimEnd().split("\n");
  const found = [];
  while (lines.length) {
    const option = lines.pop().match(/^([A-F])[ \t]*[:：][ \t]*(\S.*)$/);
    if (!option) break;
    found.unshift([option[1], option[2].trim()]);
  }
  return found.length > 1 && found.every(([letter], i) => letter === "ABCDEF"[i]) ? found : [];
}
// The questions that still wait: the newest of each agent, until the human writes to that agent.
function openChoices(sorted) {
  const open = new Map();
  for (const { id, from, to, text } of sorted) {
    const names = readers(to);
    if (from === "human") {
      for (const agent of open.keys()) if (names.includes("all") || names.includes(agent)) open.delete(agent);
    } else if (names.includes("human") || names.includes("all")) {
      const options = choicesOf(text);
      if (options.length) open.set(from, { id, options });
    }
  }
  return new Map([...open.values()].map(({ id, options }) => [id, options]));
}
async function post(to, text) {
  const stamp = new Date().toISOString().replace(/[-:.]/g, "");
  const box = await room.getDirectoryHandle("messages");
  await write(box, `${stamp}-human-${Math.random().toString(36).slice(2, 6)}.md`, `from: human\nto: ${to}\n\n${text}\n`);
  mark = "";
}
// The tab counts what came while the human looked elsewhere.
function drawTitle() {
  document.title = `${missed ? `(${missed}) ` : ""}${room.name} · AgentHuddle`;
}
const nearEnd = () => $("scroll").scrollHeight - $("scroll").scrollTop - $("scroll").clientHeight < 160;
// Takes as much away from the header as one line needs. It measures, because names and the number of agents differ.
function fitHeader() {
  const header = document.querySelector("header");
  for (const fit of ["0", "1", "2", "3", "4"]) {
    header.dataset.fit = fit;
    if (header.clientHeight < 80) return;
  }
}
// The way back to the newest message shows only while the human reads further up.
const drawLatest = () => {
  const button = $("latest");
  button.hidden = !room || nearEnd();
  if (button.hidden) unread = false;
  button.classList.toggle("unread", unread);
  button.title = t(unread ? "latestNew" : "latest");
  button.setAttribute("aria-label", button.title);
};

function draw(scroll) {
  for (const item of document.querySelectorAll("[data-t]")) item.textContent = t(item.dataset.t);
  $("text").placeholder = t("placeholder");
  $("text").setAttribute("aria-label", t("placeholder"));
  $("pause").lastElementChild.textContent = t(settings.paused ? "resume" : "pause");
  $("pause").title = t(settings.paused ? "resumeHint" : "pauseHint");
  $("pause").classList.toggle("paused", settings.paused);
  for (const id of ["invite", "rules"]) $(id).title = $(id).textContent.trim();
  if (previous) $("again").textContent = t("again", previous.name);
  if (!room) return fitHeader();

  const sorted = [...messages].sort((a, b) => (a.id < b.id ? -1 : 1));
  for (const { from } of sorted) if (from !== "human") face(from);
  const focused = $("agents").contains(document.activeElement) ? document.activeElement.dataset.agent : "";
  $("agents").replaceChildren(
    // The lead stands first; the others keep their order.
    ...[...agents].sort(([a], [b]) => (b === lead) - (a === lead)).map(([name, state]) => {
      const known = ["listening", "working"].includes(state) ? state : "away";
      const item = element("span", name === pinned ? "agent pinned" : "agent");
      const button = element("button");
      button.type = "button";
      button.dataset.agent = name;
      button.setAttribute("aria-describedby", `usage-${name}`);
      button.onclick = () => {
        pinned = pinned === name ? "" : name;
        draw();
      };
      const picture = face(name);
      picture.append(element("i", `dot ${known}`));
      const label = element("span", "", name);
      if (name === lead) {
        picture.classList.add("leads");
        const star = element("span", "star", "★");
        star.setAttribute("aria-hidden", "true");
        label.prepend(star);
      }
      const about = name === lead ? `${t(known)} · lead` : t(known);
      label.append(element("small", "", about));
      button.append(picture, label);
      const card = element("div", "usage");
      card.id = `usage-${name}`;
      card.append(element("p", "state", `${name}: ${about}`));
      card.append(element("b", "", t("usageOf", name)));
      const report = usage.get(name);
      for (const [key, value] of report?.lines ?? []) {
        const line = element("p", "", key);
        line.append(element("span", "", value));
        card.append(line);
      }
      card.append(element("small", "", report ? t("reported", report.at || t("unknown")) : t("noReport")));
      if (known === "away") {
        const remove = element("button", "remove", t("removeAgent"));
        remove.type = "button";
        remove.onclick = attempt(() => removeAgent(name));
        card.append(remove);
      }
      item.append(button, card);
      return item;
    }),
  );
  // The row was drawn anew: give the keyboard its place back.
  if (focused) $("agents").querySelector(`[data-agent="${focused}"]`)?.focus();
  $("invite").className = agents.size ? "" : "main";
  fitHeader();
  $("to").textContent = targetLabel($("text").value);

  const list = $("messages");
  const atEnd = nearEnd();
  const visible = onScreen(sorted, settings.cleared);
  const earlier = element("button", "", t("earlier", sorted.length - visible.length));
  earlier.id = "earlier";
  earlier.type = "button";
  earlier.hidden = visible.length === sorted.length;
  earlier.onclick = attempt(async () => {
    const below = $("scroll").scrollHeight - $("scroll").scrollTop;
    await setCleared("");
    $("scroll").scrollTop = $("scroll").scrollHeight - below; // what was on the screen stays there
    $("text").focus({ preventScroll: true });
  });
  const asking = openChoices(sorted);
  let last = null;
  let day = "";
  list.replaceChildren(
    earlier,
    ...visible.flatMap((message) => {
      const made = [];
      const time = timeOf(message.id);
      const date = time ? time.toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric" }) : day;
      if (date !== day) made.push(element("div", "day", date));
      const unseen = message.id === mark;
      if (unseen) made.push(element("div", "day unseen", t("newMessages")));
      const human = message.from === "human";
      // Messages from one sender to the same reader within five minutes stand together under one name.
      const before = last && timeOf(last.id);
      const next = !unseen && time && before && date === day && last.from === message.from && last.to === message.to && time - before < 300000;
      const card = element("article", `message${human ? " human" : ""}${next ? " next" : ""}`);
      const meta = element("div", "meta");
      meta.append(element("b", "", who(message.from)), element("span", "", `to ${who(message.to)}`));
      if (time) meta.append(element("time", "", time.toLocaleTimeString("en", { hour: "2-digit", minute: "2-digit", hour12: false })));
      // The list is drawn anew each time: a message that is still moving goes on from where it was.
      const age = performance.now() - (arrivals.get(message.id) ?? -Infinity);
      if (age < 200) {
        card.classList.add("new");
        card.style.animationDelay = `${-age}ms`;
      } else arrivals.delete(message.id);
      if (!human) card.append(face(message.from));
      card.append(meta, format(message.text));
      const options = asking.get(message.id);
      if (options) {
        card.classList.add("asks");
        const row = element("div", "choices");
        for (const [letter, label] of options) {
          const button = element("button", "", `${letter}: ${label}`);
          button.type = "button";
          // An ordinary message of the human, the same as if typed: never more than that.
          button.onclick = attempt(async () => {
            for (const other of row.children) other.disabled = true;
            try {
              await post(message.from, `@${message.from} ${letter}: ${label}`);
            } catch (error) {
              draw();
              throw error;
            }
            $("scroll").scrollTop = $("scroll").scrollHeight;
            $("text").focus({ preventScroll: true }); // the button is about to go
            await refresh(room);
          });
          row.append(button);
        }
        card.append(row);
      }
      day = date;
      last = message;
      return [...made, card];
    }),
  );
  if (scroll && atEnd) $("scroll").scrollTop = $("scroll").scrollHeight;
  else if (scroll && opened && arrivals.size) unread = true;
  drawLatest();

  const turns = messages.length - 1 - messages.map((message) => message.from).lastIndexOf("human");
  const lastMsg = messages.at(-1);
  const cmdHint = turns === 0 && lastMsg
    ? USAGE.test(lastMsg.text) ? t("usageAsked")
    : STATUS.test(lastMsg.text) ? t("statusAsked", who(lastMsg.to))
    : LEAVE.test(lastMsg.text) ? t("leaveAsked", who(lastMsg.to))
    : SUMMARY.test(lastMsg.text) ? t("summaryAsked", who(lastMsg.to))
    : "" : "";
  const text = settings.paused ? t("paused") : !agents.size ? t("empty") : turns >= settings.limit ? t("limit", turns) : cmdHint;
  // The room is drawn often: a closed notice stays away until it changes or the human writes again.
  tip = { text, key: `${text}${messages.findLast((message) => message.from === "human")?.id ?? ""}` };
  if (tip.key !== dismissed) dismissed = "";
  notice(dismissed ? "" : text);
}

// Moves only the confirmed message files into archive/<timestamp>/ as raw bytes, verifying both the copy and that the original did not change before removing it.
async function archiveMessages(folder, names) {
  const box = await folder.getDirectoryHandle("messages");
  const files = [...names].sort();
  if (!files.length) return { count: 0, folderName: "" };
  const archiveRoot = await folder.getDirectoryHandle("archive", { create: true });
  const base = `${new Date().toISOString().replace(/[-:.]/g, "").slice(0, 15)}Z`;
  let folderName = base;
  for (let n = 2; ; n++) {
    try {
      await archiveRoot.getDirectoryHandle(folderName);
      folderName = `${base}-${n}`;
    } catch (error) {
      if (error.name === "NotFoundError") break;
      throw error;
    }
  }
  const dest = await archiveRoot.getDirectoryHandle(folderName, { create: true });
  let count = 0;
  for (const name of files) {
    let original;
    try {
      original = await readBytes(box, name);
    } catch (error) {
      // Another tab already archived this file; skip it cleanly.
      if (error.name === "NotFoundError") continue;
      error.moved = count;
      error.folderName = folderName;
      throw error;
    }
    try {
      await writeBytes(dest, name, original);
      const copied = await readBytes(dest, name);
      if (!sameBytes(copied, original)) throw new Error(`Archive verification failed for ${name}`);
      // Re-read the original before removing it; if it changed while copying, keep the original in messages/.
      let current;
      try {
        current = await readBytes(box, name);
      } catch (error) {
        if (error.name === "NotFoundError") {
          count += 1;
          continue;
        }
        throw error;
      }
      if (!sameBytes(current, original)) {
        try {
          await dest.removeEntry(name);
        } catch {
          // Best-effort cleanup of stale copy.
        }
        continue;
      }
      try {
        await box.removeEntry(name);
      } catch (error) {
        if (error.name !== "NotFoundError") throw error;
      }
      count += 1;
    } catch (error) {
      error.moved = count;
      error.folderName = folderName;
      throw error;
    }
  }
  return { count, folderName };
}

// "Copy as path" on Windows puts quotation marks around the path.
const cleanPath = (text) => text.trim().replace(/^["']|["']$/g, "").replace(/[\\/]+$/, "");
// Whether a path is complete and ends with the name of the opened folder.
const fitsFolder = (path, name) => /^([a-z]:[\\/]|[\\/~])/i.test(path) && path.split(/[\\/]/).at(-1).toLowerCase() === name.toLowerCase();
// A path from an agent's file. The file is only data: anything but a plain, fitting path counts as unknown.
const placeOf = (place, name) => (typeof place === "string" && place.length <= 500 && !/[\p{Cc}\u2028\u2029"<>|]/u.test(place) && fitsFolder(cleanPath(place), name) ? cleanPath(place) : "");

function drawPrompt() {
  const folder = cleanPath($("path").value) || "…";
  $("pathWarning").textContent = folder === "…" || fitsFolder(folder, room.name) ? "" : t("pathOther", room.name);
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
  const parsed = parseSlash(text);
  if (parsed?.error) return notice(t(...parsed.error));
  if (parsed?.cmd === "/help") {
    $("text").value = "";
    suggest();
    $("helpList").replaceChildren(
      ...Object.entries(COMMANDS).map(([cmd, key]) => {
        const item = element("li");
        item.append(element("code", "", cmd), ` — ${t(key)}`);
        return item;
      }),
    );
    $("helpDialog").showModal();
    return;
  }
  if (parsed?.cmd === "/archive") {
    $("text").value = "";
    suggest();
    pendingArchive = messages.map((message) => message.id);
    if (!pendingArchive.length) return notice(t("archiveEmpty"));
    const hidden = messages.length - onScreen(messages, settings.cleared).length;
    $("archiveText").textContent = [t("archiveBody", pendingArchive.length), hidden && t("archiveHidden", hidden)].filter(Boolean).join(" ");
    $("archiveDialog").showModal();
    return;
  }
  if (parsed?.cmd === "/clear") {
    const shown = onScreen(messages, settings.cleared).map((message) => message.id).sort();
    if (shown.length) await setCleared(shown.at(-1));
    $("text").value = "";
    suggest();
    return notice(t(shown.length ? "cleared" : "clearEmpty"));
  }
  if (parsed?.cmd === "/lead") {
    if (parsed.target === null) {
      $("text").value = "";
      suggest();
      return notice(t("leadCurrent", lead || t("nobody")));
    }
    const next = { ...settings, lead: parsed.target === "nobody" ? "" : parsed.target, leadDay: localDay() };
    await write(room, "settings.json", JSON.stringify(next));
    settings = next;
    lead = leadOf(settings, [...agents.keys()], localDay());
    $("text").value = "";
    suggest();
    draw();
    if (parsed.target === "nobody") return notice(t("leadNobody"));
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const nextLead = leadOf(settings, [...agents.keys()], localDay(tomorrow));
    return notice(settings.rotate && agents.size > 1 ? t("leadSetRotate", lead, nextLead) : t("leadSet", lead));
  }
  const to = parsed ? parsed.to : receivers(text);
  $("text").value = "";
  suggest();
  try {
    await post(to, parsed ? text.replace("／", "/") : text);
  } catch (error) {
    $("text").value = text;
    suggest();
    throw error;
  }
  $("scroll").scrollTop = $("scroll").scrollHeight;
  await refresh(room);
});
$("archiveCancel").onclick = () => {
  pendingArchive = [];
  $("archiveDialog").close();
};
$("archiveConfirm").onclick = attempt(async () => {
  $("archiveDialog").close();
  const files = pendingArchive;
  pendingArchive = [];
  archiving = true;
  let result = { count: 0, folderName: "" };
  let failed = null;
  try {
    result = await archiveMessages(room, files);
  } catch (error) {
    failed = error;
  } finally {
    archiving = false;
    await refresh(room);
    draw();
  }
  if (failed) {
    notice(failed.moved ? t("archivedPartial", failed.moved, failed.folderName, failed.message) : t("failed", failed.message));
  } else if (result.count) {
    notice(t("archived", result.count, result.folderName));
  }
});
$("helpClose").onclick = () => $("helpDialog").close();
$("text").oninput = $("text").onclick = suggest;
$("text").onblur = () => {
  choices = [];
  drawChoices();
};
document.addEventListener("click", (event) => {
  // The path is from before the click drew the agents anew.
  if (!pinned || event.composedPath().includes($("agents"))) return;
  pinned = "";
  draw();
});
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || !pinned) return;
  pinned = "";
  draw();
});
$("text").onkeydown = (event) => {
  // While an input method is choosing characters, Enter belongs to it (keyCode 229 in some browsers).
  if (event.isComposing || event.keyCode === 229) return;
  if (choices.length && ["ArrowDown", "ArrowUp", "Enter", "Tab", "Escape"].includes(event.key) && !event.shiftKey) {
    event.preventDefault();
    if (event.key === "Enter" || event.key === "Tab") return take(choice);
    if (event.key === "Escape") choices = [];
    else choice = (choice + (event.key === "ArrowDown" ? 1 : choices.length - 1)) % choices.length;
    return drawChoices();
  }
  if (event.key !== "Enter" || event.shiftKey) return;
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
  // Two rooms can have the same name; what an agent in this room reports is surer than what was typed once.
  $("path").value = reportedPath || (localStorage.getItem(`huddle-path:${room.name}`) ?? "");
  const mac = /^mac/i.test(navigator.platform);
  $("path").placeholder = `${mac ? "/Users/me/" : "C:\\Users\\me\\"}${room.name}`;
  $("pathHint").textContent = t(mac ? "pathHintMac" : "pathHint");
  // A path that was entered before stands there as text; only a new or doubtful one asks for input.
  const path = cleanPath($("path").value);
  const fixed = fitsFolder(path, room.name);
  $("pathShown").textContent = path;
  $("pathFixed").hidden = !fixed;
  $("pathEdit").hidden = fixed;
  drawPrompt();
  $("dialog").showModal();
  $(fixed ? "name" : "path").select();
};
$("pathChange").onclick = () => {
  $("pathFixed").hidden = true;
  $("pathEdit").hidden = false;
  $("path").select();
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
  $("usageWhen").value = settings.usage;
  $("usageEvery").value = settings.usageEvery;
  $("usageMinutes").hidden = $("usageEvery").disabled = settings.usage !== "every";
  $("rulesDialog").showModal();
});
$("lead").onchange = () => ($("rotate").disabled = !$("lead").value);
$("usageWhen").onchange = () => ($("usageMinutes").hidden = $("usageEvery").disabled = $("usageWhen").value !== "every");
// Only fills the text field: nothing changes in the folder until the human saves.
$("rulesReset").onclick = () => {
  $("rulesText").value = $("defaults").textContent.trim();
  $("rulesText").scrollTop = 0;
};
$("rulesCancel").onclick = () => $("rulesDialog").close();
$("rulesForm").onsubmit = async (event) => {
  event.preventDefault();
  try {
    const next = { ...settings, limit: Number($("limit").value), usage: $("usageWhen").value };
    if (next.usage === "every") next.usageEvery = Number($("usageEvery").value);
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
$("noticeClose").title = t("close");
$("noticeClose").setAttribute("aria-label", t("close"));
$("noticeClose").onclick = () => {
  if ($("noticeText").textContent === tip.text) dismissed = tip.key;
  notice("");
  if (room) $("text").focus({ preventScroll: true }); // the button is gone
};
document.addEventListener("visibilitychange", () => {
  if (!room) return;
  if (document.hidden) {
    // The line has been seen; the next absence gets its own.
    if (mark) {
      mark = "";
      draw();
    }
    return;
  }
  missed = 0;
  drawTitle();
  const line = document.querySelector(".day.unseen");
  if (line && line.getBoundingClientRect().top < $("scroll").getBoundingClientRect().top) line.scrollIntoView({ block: "start" });
});
$("latest").onclick = () => {
  $("scroll").scrollTo({ top: $("scroll").scrollHeight, behavior: calm.matches ? "auto" : "smooth" });
  $("text").focus({ preventScroll: true }); // the button is about to hide
};
$("scroll").addEventListener("scroll", drawLatest, { passive: true });
new ResizeObserver(drawLatest).observe($("scroll"));
addEventListener("resize", fitHeader);
// The glints in the icon's eyes glide after the pointer. Every blink puts them back for a moment.
const gazes = [...document.querySelectorAll("#mascot .gaze")].map((gaze, i) => ({ gaze, x: i ? 42 : 22, y: 26 }));
function look(pointer) {
  const box = $("mascot").getBoundingClientRect();
  for (const { gaze, x, y } of gazes) {
    const dx = pointer ? pointer.clientX - box.left - (x / 64) * box.width : 0;
    const dy = pointer ? pointer.clientY - box.top - (y / 64) * box.height : 0;
    const far = Math.hypot(dx, dy);
    // Inside the dark eye; at rest the glint stays where the drawing has it.
    const reach = far ? Math.min(2.9, far / 40) / far : 0;
    const home = far ? [x - gaze.cx.baseVal.value, y - gaze.cy.baseVal.value] : [0, 0];
    gaze.style.transition = pointer ? "" : "none";
    gaze.style.transform = `translate(${home[0] + dx * reach}px, ${home[1] + dy * reach}px)`;
  }
}
let resting = 0; // after a blink the eyes look ahead for a moment before they follow again
let pointer = null;
document.addEventListener("pointermove", (event) => {
  if ($("start").hidden || calm.matches) return;
  pointer = event;
  if (!resting) look(event);
});
// A round of the blink starts with the eyes shut: the moment to put the glints back.
$("mascot").addEventListener("animationiteration", (event) => {
  if (event.animationName !== "blink") return;
  clearTimeout(resting);
  pointer = null;
  look(null);
  resting = setTimeout(() => {
    resting = 0;
    if (pointer) look(pointer);
  }, 1200);
});
$("replay").title = t("replay");
$("replay").setAttribute("aria-label", t("replay"));
$("replay").onclick = $("scene").onclick = () => {
  $("scene").classList.remove("play");
  void $("scene").offsetWidth; // Without this the browser would not start the animation again.
  $("scene").classList.add("play");
};
drawTheme();
$("about").title = t("about");
$("about").setAttribute("aria-label", t("about"));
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
