import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { isFor, parseMessage, readMessages, sendMessage, waitForMessages } from "../src/huddle.mjs";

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
