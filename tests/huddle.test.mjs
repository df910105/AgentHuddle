import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { asksUsage, isFor, leadOf, newRules, parseMessage, readMessages, saveUsage, sendMessage, usageDue, waitForMessages } from "../src/huddle.mjs";

const room = () => fs.mkdtempSync(path.join(os.tmpdir(), "huddle-"));
let count = 0;
function human(folder, to, text) {
  fs.mkdirSync(path.join(folder, "messages"), { recursive: true });
  const stamp = new Date().toISOString().replace(/[-:.]/g, "");
  fs.writeFileSync(path.join(folder, "messages", `${stamp}-human-${count++}.md`), `from: human\nto: ${to}\n\n${text}\n`);
}

test("a message keeps its text, empty lines included", () => {
  const folder = room();
  sendMessage(folder, { from: "claude", to: "human", text: "caf\u00e9\n\nkey: \u6f22" });
  const [message] = readMessages(folder);
  assert.deepEqual([message.from, message.to, message.text], ["claude", "human", "caf\u00e9\n\nkey: \u6f22"]);
});

test("files that are no message are skipped", () => {
  assert.equal(parseMessage("x.md", "hello"), null);
  assert.equal(parseMessage("x.md", "from: ../a\nto: all\n\nx"), null);
});

test("only the addressed agent wakes, and everyone for the human's word to all", () => {
  assert.equal(isFor({ from: "human", to: "claude" }, "claude"), true);
  assert.equal(isFor({ from: "human", to: "claude" }, "antigravity"), false);
  assert.equal(isFor({ from: "human", to: "all" }, "antigravity"), true);
  assert.equal(isFor({ from: "claude", to: "all" }, "antigravity"), false);
});

test("wait returns a message once", async () => {
  const folder = room();
  human(folder, "claude", "hi");
  assert.equal((await waitForMessages(folder, "claude", { timeout: 0.05, every: 10 })).length, 1);
  assert.equal((await waitForMessages(folder, "claude", { timeout: 0.05, every: 10 })).length, 0);
});

test("agents must stop after the limit until the human speaks", () => {
  const folder = room();
  human(folder, "all", "start");
  for (let i = 0; i < 4; i++) sendMessage(folder, { from: i % 2 ? "a" : "b", to: "all", text: "x" });
  assert.throws(() => sendMessage(folder, { from: "a", to: "b", text: "x" }), /wait for the human/);
  human(folder, "all", "go on");
  sendMessage(folder, { from: "a", to: "b", text: "x" });
});

test("pause stops sending and waking", async () => {
  const folder = room();
  human(folder, "a", "hi");
  fs.writeFileSync(path.join(folder, "settings.json"), '{"paused":true}');
  assert.throws(() => sendMessage(folder, { from: "a", to: "human", text: "x" }), /paused/);
  assert.equal((await waitForMessages(folder, "a", { timeout: 0.05, every: 10 })).length, 0);
  fs.writeFileSync(path.join(folder, "settings.json"), '{"paused":false}');
  assert.equal((await waitForMessages(folder, "a", { timeout: 0.05, every: 10 })).length, 1);
});

test("an agent cannot sign as human or use a path as its name", () => {
  for (const from of ["human", "all", "../x", "A", ""]) assert.throws(() => sendMessage(room(), { from, to: "all", text: "x" }));
});

test("two agents talk through the command line", async () => {
  const folder = room();
  const tool = path.join(folder, "huddle.mjs");
  fs.copyFileSync(new URL("../src/huddle.mjs", import.meta.url), tool);
  const listener = spawn(process.execPath, [tool, "wait", "--as", "b", "--timeout", "20"]);
  let heard = "";
  listener.stdout.on("data", (chunk) => (heard += chunk));
  const ended = new Promise((done) => listener.on("close", done));
  execFileSync(process.execPath, [tool, "send", "--as", "a", "--to", "b"], { input: "Review `x.ts` \u2713" });
  await ended;
  assert.match(heard, /a -> b/);
  assert.match(heard, /Review `x\.ts` \u2713/);
});

test("the lead changes every day, or stays when the human wants that", () => {
  const names = ["claude", "antigravity", "codex"];
  const daily = { lead: "antigravity", leadDay: "2026-12-30", rotate: true };
  const days = ["2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"];
  assert.deepEqual(days.map((day) => leadOf(daily, names, day)), ["codex", "antigravity", "claude", "codex", "antigravity"]);
  assert.equal(leadOf({ ...daily, rotate: false }, names, "2027-01-01"), "antigravity");
  assert.equal(leadOf({ ...daily, lead: "" }, names, "2027-01-01"), "");
  assert.ok(names.includes(leadOf({ lead: null, leadDay: "", rotate: true }, names, "2027-01-01")));
  assert.equal(leadOf(daily, [], "2027-01-01"), "");
});

test("an agent gets the rules once, and again after a change", () => {
  const folder = room();
  sendMessage(folder, { from: "a", to: "human", text: "x" });
  fs.mkdirSync(path.join(folder, "agents"));
  fs.writeFileSync(path.join(folder, "RULES.md"), "- Be kind.\n");
  assert.match(newRules(folder, "a"), /Be kind[\s\S]*Lead today: a\. .*at most 4/);
  assert.equal(newRules(folder, "a"), "");
  assert.match(newRules(folder, "b"), /Be kind/);
  fs.writeFileSync(path.join(folder, "settings.json"), '{"limit":7,"lead":""}');
  assert.match(newRules(folder, "a"), /Lead today: nobody\. .*at most 7/);
});

test("the human's limit counts, and a broken one falls back to four", () => {
  for (const [limit, sends] of [[2, 2], [0, 4], [999, 4], ['"x"', 4]]) {
    const folder = room();
    fs.writeFileSync(path.join(folder, "settings.json"), `{"limit":${limit}}`);
    for (let i = 0; i < sends; i++) sendMessage(folder, { from: "a", to: "human", text: "x" });
    assert.throws(() => sendMessage(folder, { from: "a", to: "human", text: "x" }), /wait for the human/);
  }
});

test("page and helper choose the lead in the same way", () => {
  const part = (name) => {
    const text = fs.readFileSync(new URL(`../src/${name}`, import.meta.url), "utf8").replace(/\r\n/g, "\n").replace("export function leadOf", "function leadOf");
    return text.slice(text.indexOf("function leadOf"), text.indexOf("\n", text.indexOf("const localDay")));
  };
  assert.ok(part("page.js").length > 300);
  assert.equal(part("page.js"), part("huddle.mjs"));
});

test("messages sent in the same millisecond keep their order", () => {
  const folder = room();
  fs.writeFileSync(path.join(folder, "settings.json"), '{"limit":20}');
  const names = Array.from({ length: 20 }, (_, i) => `a${99 - i}`);
  for (const from of names) sendMessage(folder, { from, to: "human", text: "x" });
  assert.deepEqual(readMessages(folder).map((message) => message.from), names);
});

test("a state file that cannot be written does not end the listening", async () => {
  const folder = room();
  fs.mkdirSync(path.join(folder, "agents", "a.json", "x"), { recursive: true });
  human(folder, "a", "hi");
  assert.equal((await waitForMessages(folder, "a", { timeout: 5, every: 10 })).length, 1);
  assert.deepEqual(fs.readdirSync(path.join(folder, "agents")).filter((name) => name.endsWith(".tmp")), []);
});

test("a message can have several readers", () => {
  const message = parseMessage("x.md", "from: human\nto: claude, codex\n\nhi");
  assert.deepEqual(["claude", "codex", "antigravity"].map((name) => isFor(message, name)), [true, true, false]);
  assert.equal(parseMessage("x.md", "from: human\nto: claude, ../x\n\nhi"), null);
  assert.throws(() => sendMessage(room(), { from: "a", to: "b,", text: "x" }));
});

test("a usage report holds only what the agent knows, and is no message", () => {
  const folder = room();
  const saved = () => JSON.parse(fs.readFileSync(path.join(folder, "agents", "a.usage.json"), "utf8"));
  saveUsage(folder, "a", { "five-hour": "9.5", "five-hour-reset": "2026-01-31T09:00:00Z" });
  const { at, ...rest } = saved();
  assert.ok(Date.now() - at < 5000);
  assert.deepEqual(rest, { fiveHour: 9.5, fiveHourReset: Date.parse("2026-01-31T09:00:00Z") });
  for (const wrong of [{ weekly: "101" }, { weekly: "about 5" }, { weekly: undefined }, { "weekly-reset": "soon" }, { week: "5" }, { toString: "5" }]) {
    assert.throws(() => saveUsage(folder, "a", wrong));
  }
  assert.equal(saved().fiveHour, 9.5);
  assert.equal(readMessages(folder).length, 0);
  assert.throws(() => saveUsage(folder, "../a", {}));
  assert.match(newRules(folder, "b"), /Lead today: nobody/);
});

test("usage is due as the human chose", () => {
  const folder = room();
  const choose = (value) => fs.writeFileSync(path.join(folder, "settings.json"), JSON.stringify(value));
  assert.equal(usageDue(folder, "a"), false);
  choose({ usage: "every", usageEvery: 10 });
  assert.equal(usageDue(folder, "a"), true);
  saveUsage(folder, "a", {});
  assert.equal(usageDue(folder, "a"), false);
  fs.writeFileSync(path.join(folder, "agents", "a.usage.json"), JSON.stringify({ at: Date.now() - 11 * 60000 }));
  assert.equal(usageDue(folder, "a"), true);
  saveUsage(folder, "a", {});
  choose({ usage: "answer" });
  assert.equal(usageDue(folder, "a"), true);
  choose({ usage: "nonsense" });
  assert.equal(usageDue(folder, "a"), false);
});

test("wait explains /usage to the agent that is asked", () => {
  const folder = room();
  const tool = path.join(folder, "huddle.mjs");
  fs.copyFileSync(new URL("../src/huddle.mjs", import.meta.url), tool);
  human(folder, "a", "/usage @a");
  assert.match(execFileSync(process.execPath, [tool, "wait", "--as", "a", "--timeout", "5"], { encoding: "utf8" }), /usage --as <name>/);
  assert.match(execFileSync(process.execPath, [tool, "usage", "--as", "a", "--weekly", "34"], { encoding: "utf8" }), /Usage saved/);
  assert.equal(asksUsage({ from: "human", text: "/usages" }), false);
  assert.equal(asksUsage({ from: "b", text: "/usage" }), false);
});
