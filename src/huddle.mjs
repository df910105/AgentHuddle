// AgentHuddle helper: lets an AI agent talk in this folder. Plain Node.js, no packages, no network.
//   node huddle.mjs wait --as <name> [--timeout <seconds>]
//   node huddle.mjs send --as <name> --to <name|human|all> --file <text file>   (or pipe the text in)
//   node huddle.mjs read [--last <count>]
//   node huddle.mjs rules
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const NAME = /^[a-z0-9][a-z0-9-]{0,19}$/;
const MAX_TEXT = 20000;
const MAX_RULES = 4000;
const DEFAULTS = { paused: false, limit: 4, lead: null, leadDay: "", rotate: true };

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

export function parseMessage(id, text) {
  const [head, ...rest] = text.replace(/\r\n/g, "\n").split("\n\n");
  const fields = Object.fromEntries(
    head.split("\n").map((line) => {
      const at = line.indexOf(":");
      return [line.slice(0, at).trim().toLowerCase(), line.slice(at + 1).trim()];
    }),
  );
  if (!NAME.test(fields.from ?? "") || !NAME.test(fields.to ?? "")) return null;
  return { id, from: fields.from, to: fields.to, text: rest.join("\n\n").trim() };
}

export function readMessages(room) {
  const folder = path.join(room, "messages");
  if (!fs.existsSync(folder)) return [];
  return fs
    .readdirSync(folder)
    .filter((name) => name.endsWith(".md"))
    .sort()
    .map((name) => parseMessage(name, fs.readFileSync(path.join(folder, name), "utf8")))
    .filter(Boolean);
}

export function settings(room) {
  const found = { ...DEFAULTS, ...readJson(path.join(room, "settings.json"), {}) };
  if (!Number.isInteger(found.limit) || found.limit < 1 || found.limit > 20) found.limit = DEFAULTS.limit;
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
const localDay = (date = new Date()) => [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, "0")).join("-");

function agentNames(room) {
  const folder = path.join(room, "agents");
  const files = fs.existsSync(folder) ? fs.readdirSync(folder) : [];
  const listed = files.filter((name) => name.endsWith(".json")).map((name) => name.slice(0, -5));
  return [...new Set([...listed, ...readMessages(room).map((message) => message.from)])].filter((name) => NAME.test(name) && name !== "human");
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
  message.from !== name && (message.to === name || (message.to === "all" && message.from === "human"));

export function sendMessage(room, { from, to, text }) {
  if (!NAME.test(from ?? "") || from === "human" || from === "all") throw new Error("Give your own name with --as (a-z, 0-9, -).");
  if (!NAME.test(to ?? "")) throw new Error("Say who it is for with --to: a name, human or all.");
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

export async function waitForMessages(room, name, { timeout = 0, every = 1000 } = {}) {
  if (!NAME.test(name ?? "") || name === "human" || name === "all") throw new Error("Give your own name with --as (a-z, 0-9, -).");
  const folder = path.join(room, "agents");
  fs.mkdirSync(folder, { recursive: true });
  const seenFile = path.join(folder, `${name}.seen.json`);
  const presence = path.join(folder, `${name}.json`);
  const report = (state) => {
    try {
      writeWhole(presence, JSON.stringify({ state, at: Date.now() }));
    } catch {
      // The page shows an old state for a while; that must not end the listening.
    }
  };
  const end = timeout ? Date.now() + timeout * 1000 : Infinity;
  let reported = 0;
  for (;;) {
    const seen = new Set(readJson(seenFile, []));
    const messages = readMessages(room);
    const unread = messages.filter((message) => !seen.has(message.id) && message.from !== name);
    if (!settings(room).paused && unread.some((message) => isFor(message, name))) {
      writeWhole(seenFile, JSON.stringify(messages.map((message) => message.id)));
      report("working");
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
  if (command === "wait") {
    const found = await waitForMessages(room, option("as"), { timeout: Number(option("timeout") ?? 0) });
    const rules = found.length ? newRules(room, option("as")) : "";
    if (rules) console.log(rules);
    console.log(found.length ? found.map(show).join("\n") : "No new message for you yet. Run the same command again to keep listening.");
  } else if (command === "send") {
    const text = fs.readFileSync(option("file") ?? 0, "utf8");
    console.log(`Sent ${sendMessage(room, { from: option("as"), to: option("to"), text })}`);
  } else if (command === "read") {
    console.log(readMessages(room).slice(-Number(option("last") ?? 20)).map(show).join("\n"));
  } else if (command === "rules") {
    console.log(roomRules(room));
  } else {
    console.log("Commands: wait --as <name> [--timeout <seconds>] | send --as <name> --to <name|human|all> --file <file> | read [--last <count>] | rules");
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
