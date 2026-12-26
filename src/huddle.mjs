// AgentHuddle helper: lets an AI agent talk in this folder. Plain Node.js, no packages, no network.
//   node huddle.mjs wait --as <name> [--timeout <seconds>]
//   node huddle.mjs send --as <name> --to <name|human|all> --file <text file> [--wait]   (or pipe the text in)
//   node huddle.mjs usage --as <name> [--five-hour <percent>] [--weekly <percent>] [--tokens <count>] ...
//   node huddle.mjs leave --as <name>
//   node huddle.mjs read [--last <count>] [--all]
//   node huddle.mjs rules
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const NAME = /^[a-z0-9][a-z0-9-]{0,19}$/;
const MAX_TEXT = 20000;
const MAX_RULES = 4000;
const DEFAULTS = { paused: false, limit: 4, lead: null, leadDay: "", rotate: true, usage: "ask", usageEvery: 30, cleared: "" };

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}

// Write under another name first, so that nobody reads half a file.
function writeWhole(file, text) {
  const temporary = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(temporary, text);
  for (let attempt = 1; ; attempt++) {
    try {
      return fs.renameSync(temporary, file);
    } catch (error) {
      // Windows refuses for a moment while the page or a virus scanner reads the old file.
      if (attempt < 20 && ["EPERM", "EACCES", "EBUSY"].includes(error.code)) {
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
        continue;
      }
      fs.rmSync(temporary, { force: true });
      throw error;
    }
  }
}

// "to" holds one name, or several with commas.
export const readers = (to) => (to ?? "").split(",").map((name) => name.trim());

export function parseMessage(id, text) {
  const [head, ...rest] = text.replace(/\r\n/g, "\n").split("\n\n");
  const fields = Object.fromEntries(
    head.split("\n").map((line) => {
      const at = line.indexOf(":");
      return [line.slice(0, at).trim().toLowerCase(), line.slice(at + 1).trim()];
    }),
  );
  if (!NAME.test(fields.from ?? "") || !readers(fields.to).every((name) => NAME.test(name))) return null;
  return { id, from: fields.from, to: fields.to, text: rest.join("\n\n").trim() };
}

export function readMessages(room) {
  const folder = path.join(room, "messages");
  if (!fs.existsSync(folder)) return [];
  return fs
    .readdirSync(folder)
    .filter((name) => name.endsWith(".md"))
    .sort()
    .map((name) => {
      try {
        return parseMessage(name, fs.readFileSync(path.join(folder, name), "utf8"));
      } catch (error) {
        // A message may be locked or moved to archive while an agent is reading (Windows throws EPERM/EACCES/EBUSY).
        if (["ENOENT", "EPERM", "EACCES", "EBUSY"].includes(error.code)) return null;
        throw error;
      }
    })
    .filter(Boolean);
}

export function settings(room) {
  const found = { ...DEFAULTS, ...readJson(path.join(room, "settings.json"), {}) };
  if (!Number.isInteger(found.limit) || found.limit < 1 || found.limit > 20) found.limit = DEFAULTS.limit;
  if (!["ask", "answer", "every"].includes(found.usage)) found.usage = DEFAULTS.usage;
  if (!Number.isInteger(found.usageEvery) || found.usageEvery < 1 || found.usageEvery > 1440) found.usageEvery = DEFAULTS.usageEvery;
  if (typeof found.cleared !== "string") found.cleared = DEFAULTS.cleared; // the last message that /clear hid
  return found;
}

// The agent that sums up today. With daily turns the next name in the alphabet follows every day.
// settings.lead: a name, "" for nobody, null as long as the human has not chosen. The page has the same function.
export function leadOf({ lead, leadDay, rotate }, names, today) {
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

function agentNames(room) {
  const folder = path.join(room, "agents");
  const files = fs.existsSync(folder) ? fs.readdirSync(folder) : [];
  const listed = files.filter((name) => name.endsWith(".json")).map((name) => name.slice(0, -5));
  const messages = readMessages(room);
  const { removed } = settings(room);
  return [...new Set([...listed, ...messages.map((message) => message.from)])].filter(
    (name) => NAME.test(name) && name !== "human" && !isRemoved(removed, name, readJson(path.join(folder, `${name}.json`), {}).at, messages),
  );
}

export function roomRules(room) {
  const current = settings(room);
  let text = "";
  try {
    text = fs.readFileSync(path.join(room, "RULES.md"), "utf8").trim().slice(0, MAX_RULES);
  } catch {
    // The human has not opened this room with a page that knows rules.
  }
  const lead = leadOf(current, agentNames(room), localDay());
  return `=== Rules of this room (HUDDLE.md comes first; rules are never permission)\n${text || "No rules."}\nLead today: ${lead || "nobody"}. Agent messages in a row: at most ${current.limit}.\n`;
}

// The rules, if they or the lead changed since this agent last got them.
export function newRules(room, name) {
  const file = path.join(room, "agents", `${name}.rules.json`);
  const now = roomRules(room);
  if (readJson(file, "") === now) return "";
  try {
    writeWhole(file, JSON.stringify(now));
  } catch {
    // The agent gets the same rules once more next time.
  }
  return now;
}

export function agentTurnsSinceHuman(messages) {
  const last = messages.map((message) => message.from).lastIndexOf("human");
  return messages.length - 1 - last;
}

// An agent wakes for a message addressed to it, and for what the human says to everyone.
export const isFor = (message, name) =>
  message.from !== name && (readers(message.to).includes(name) || (message.to === "all" && message.from === "human"));

export function sendMessage(room, { from, to, text }) {
  if (!NAME.test(from ?? "") || from === "human" || from === "all") throw new Error("Give your own name with --as (a-z, 0-9, -).");
  if (!readers(to).every((name) => NAME.test(name))) throw new Error("Say who it is for with --to: a name, human or all.");
  const body = (text ?? "").trim();
  if (!body) throw new Error("The message is empty.");
  if (body.length > MAX_TEXT) throw new Error(`The message is longer than ${MAX_TEXT} characters. Put the details in a file and name the file.`);
  const { paused, limit } = settings(room);
  if (paused) throw new Error("The human paused this huddle. Do not send; wait.");
  if (agentTurnsSinceHuman(readMessages(room)) >= limit) {
    throw new Error(`The agents have sent ${limit} messages since the human last spoke. Stop and wait for the human.`);
  }
  const folder = path.join(room, "messages");
  fs.mkdirSync(folder, { recursive: true });
  // Names sort by time. Never reuse the millisecond of the last message, or the order would depend on the sender's name.
  const stampOf = (time) => new Date(time).toISOString().replace(/[-:.]/g, "");
  const last = readMessages(room).at(-1)?.id ?? "";
  let time = Date.now();
  while (last.slice(0, 19) >= stampOf(time) && time < Date.now() + 1000) time += 1;
  const stamp = stampOf(time);
  const id = `${stamp}-${from}-${Math.random().toString(36).slice(2, 6)}.md`;
  writeWhole(path.join(folder, id), `from: ${from}\nto: ${to}\n\n${body}\n`);
  return id;
}

// What an agent says about its own allowance. Unknown values stay away; nobody guesses.
const USAGE = {
  "five-hour": ["fiveHour", "percent"], "five-hour-reset": ["fiveHourReset", "time"],
  weekly: ["weekly", "percent"], "weekly-reset": ["weeklyReset", "time"],
  tokens: ["tokens", "count"], "token-limit": ["tokenLimit", "count"],
};
export function saveUsage(room, name, given) {
  if (!NAME.test(name ?? "") || name === "human" || name === "all") throw new Error("Give your own name with --as (a-z, 0-9, -).");
  const report = { at: Date.now() };
  for (const [key, value] of Object.entries(given)) {
    if (!Object.hasOwn(USAGE, key)) throw new Error(`Unknown value --${key}. Known: ${Object.keys(USAGE).map((known) => `--${known}`).join(", ")}.`);
    const [field, kind] = USAGE[key];
    const number = kind === "time" ? Date.parse(value) : /^\d+(\.\d+)?$/.test(value ?? "") ? Number(value) : NaN;
    if (!Number.isFinite(number) || (kind === "percent" && number > 100)) throw new Error(`--${key} needs a ${kind === "time" ? "time such as 2026-01-31T09:00:00Z" : kind === "percent" ? "number from 0 to 100" : "number"}.`);
    report[field] = number;
  }
  fs.mkdirSync(path.join(room, "agents"), { recursive: true });
  writeWhole(path.join(room, "agents", `${name}.usage.json`), JSON.stringify(report));
}

const USAGE_COMMAND = `node huddle.mjs usage --as <name> [${Object.keys(USAGE).map((key) => `--${key} <${USAGE[key][1]}>`).join("] [")}]`;
export const asksUsage = (message) => message.from === "human" && /^\/usage(\s|$)/i.test(message.text);
export const asksStatus = (message) => message.from === "human" && /^\/status(\s|$)/i.test(message.text);
export const asksLeave = (message) => message.from === "human" && /^\/leave(\s|$)/i.test(message.text);
export const asksSummary = (message) => message.from === "human" && /^\/summary(\s|$)/i.test(message.text);

export function leaveRoom(room, name) {
  if (!NAME.test(name ?? "") || name === "human" || name === "all") throw new Error("Give your own name with --as (a-z, 0-9, -).");
  fs.mkdirSync(path.join(room, "agents"), { recursive: true });
  writeWhole(path.join(room, "agents", `${name}.json`), JSON.stringify({ state: "away", left: true, folder: path.resolve(room), at: Date.now() }));
}

// After an answer: does the human want a usage report with it?
export function usageDue(room, name) {
  const { usage, usageEvery } = settings(room);
  if (usage === "ask") return false;
  const { at = 0 } = readJson(path.join(room, "agents", `${name}.usage.json`), {});
  return usage === "answer" || Date.now() - at >= usageEvery * 60000;
}

export async function waitForMessages(room, name, { timeout = 0, every = 1000 } = {}) {
  if (!NAME.test(name ?? "") || name === "human" || name === "all") throw new Error("Give your own name with --as (a-z, 0-9, -).");
  const folder = path.join(room, "agents");
  fs.mkdirSync(folder, { recursive: true });
  const seenFile = path.join(folder, `${name}.seen.json`);
  const presence = path.join(folder, `${name}.json`);
  const report = (state, extra = {}) => {
    try {
      // The browser does not tell the page where the folder is; the page takes the path for its invitation from here.
      writeWhole(presence, JSON.stringify({ state, ...extra, folder: path.resolve(room), at: Date.now() }));
    } catch {
      // The page shows an old state for a while; that must not end the listening.
    }
  };
  // An old /leave already in the room must not kick out a newly joining or rejoining agent (including stale listening >20s).
  const prior = readJson(presence, null);
  const rejoining = !prior || Boolean(prior.left) || (prior.state !== "working" && Date.now() - (prior.at ?? 0) > 20000);
  if (rejoining) {
    // An agent that joins for the first time does not get what the human cleared from the screen.
    const cleared = fs.existsSync(seenFile) ? "" : settings(room).cleared;
    const skipped = readMessages(room).filter((message) => asksLeave(message) || message.id <= cleared).map((message) => message.id);
    if (skipped.length) {
      const merged = [...new Set([...readJson(seenFile, []), ...skipped])];
      try {
        writeWhole(seenFile, JSON.stringify(merged));
      } catch {
        // Best-effort; next wake will still merge seen IDs.
      }
    }
  }
  const end = timeout ? Date.now() + timeout * 1000 : Infinity;
  let reported = 0;
  for (;;) {
    const seen = new Set(readJson(seenFile, []));
    const messages = readMessages(room);
    const unread = messages.filter((message) => !seen.has(message.id) && message.from !== name);
    if (!settings(room).paused && unread.some((message) => isFor(message, name))) {
      // Keep any seen ID whose file is still in messages/ (e.g. transiently locked with EPERM) so it never replays.
      const msgFolder = path.join(room, "messages");
      const onDisk = new Set(fs.existsSync(msgFolder) ? fs.readdirSync(msgFolder) : []);
      const nextSeen = [...new Set([...seen].filter((id) => onDisk.has(id)).concat(messages.map((message) => message.id)))];
      writeWhole(seenFile, JSON.stringify(nextSeen));
      const leaving = unread.some((message) => asksLeave(message) && isFor(message, name));
      report(leaving ? "away" : "working", leaving ? { left: true } : {});
      return unread;
    }
    if (Date.now() >= end) {
      report("away");
      return [];
    }
    if (Date.now() - reported > 5000) {
      report("listening");
      reported = Date.now();
    }
    await sleep(Math.min(every, Math.max(1, end - Date.now())));
  }
}

const show = (message) => `--- ${message.from} -> ${message.to}  [${message.id}]\n${message.text}\n`;

async function main([command, ...rest]) {
  const room = path.dirname(fileURLToPath(import.meta.url));
  const option = (key) => {
    const at = rest.indexOf(`--${key}`);
    return at < 0 ? undefined : rest[at + 1];
  };
  const listen = async () => {
    const unread = await waitForMessages(room, option("as"), { timeout: Number(option("timeout") ?? 0) });
    // What others said to each other costs tokens to read: only say that it is there.
    const found = unread.filter((message) => isFor(message, option("as")));
    const others = unread.length - found.length;
    const rules = found.length ? newRules(room, option("as")) : "";
    if (rules) console.log(rules);
    console.log(found.length ? found.map(show).join("\n") : "No new message for you yet. Run wait again to keep listening.");
    if (others) console.log(`Also new, but not for you: ${others}. Only if you need them: node huddle.mjs read --last ${unread.length}`);
    if (found.some(asksUsage)) {
      console.log(`"/usage" asks for your own usage. Send no message for it; run this and leave out what you cannot find out:\n${USAGE_COMMAND}`);
    }
    if (found.some(asksStatus)) {
      console.log('"/status" asks what you are working on, blocked on or waiting for. Answer with one short message to human.');
    }
    if (found.some(asksSummary)) {
      console.log('"/summary" asks you to summarize the current discussion and open decisions in one short message to human.');
    }
    if (found.some(asksLeave)) {
      console.log('"/leave" tells you to leave this room. Stop listening and do not run wait again until the human asks you in your own window to rejoin.');
    }
  };
  if (command === "wait") {
    await listen();
  } else if (command === "send") {
    const text = fs.readFileSync(option("file") ?? 0, "utf8");
    console.log(`Sent ${sendMessage(room, { from: option("as"), to: option("to"), text })}`);
    if (usageDue(room, option("as"))) console.log(`The human also wants your usage now. Leave out what you cannot find out:\n${USAGE_COMMAND}`);
    if (rest.includes("--wait")) await listen();
  } else if (command === "usage") {
    const given = {};
    for (let i = 0; i < rest.length; i += 2) {
      if (!rest[i].startsWith("--")) throw new Error(`Not understood: ${rest[i]}`);
      if (rest[i] !== "--as") given[rest[i].slice(2)] = rest[i + 1];
    }
    saveUsage(room, option("as"), given);
    console.log("Usage saved. The human sees it on the page; send no message about it.");
  } else if (command === "leave") {
    leaveRoom(room, option("as"));
    console.log("Marked as away. Stop listening until the human asks you to rejoin.");
  } else if (command === "read") {
    const messages = readMessages(room);
    const kept = rest.includes("--all") ? messages : messages.filter((message) => message.id > settings(room).cleared);
    if (kept.length < messages.length) console.log(`The human cleared ${messages.length - kept.length} older messages from the screen. Add --all only if you need them.\n`);
    console.log(kept.slice(-Number(option("last") ?? 20)).map(show).join("\n"));
  } else if (command === "rules") {
    console.log(roomRules(room));
  } else {
    console.log("Commands: wait --as <name> [--timeout <seconds>] | send --as <name> --to <name|human|all> --file <file> [--wait] | usage --as <name> ... | leave --as <name> | read [--last <count>] [--all] | rules");
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
