// Puts everything into one file, public/index.html. The page may run only its own script and may not connect anywhere.
import { createHash } from "node:crypto";
import fs from "node:fs";

const source = (name) => fs.readFileSync(new URL(`src/${name}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const hash = (text) => `'sha256-${createHash("sha256").update(text).digest("base64")}'`;
const script = source("page.js");
const theme = source("theme.js");
const parts = { HELPER: source("huddle.mjs"), GUIDE: source("HUDDLE.md"), RULES: source("RULES.md"), SCRIPT: script, SCRIPT_HASH: hash(script), THEME: theme, THEME_HASH: hash(theme) };
for (const text of [parts.HELPER, parts.GUIDE, parts.RULES, script, theme]) if (/<\/script|<!--/i.test(text)) throw new Error("A source file would end its script element.");
parts.ICON = `data:image/svg+xml;base64,${Buffer.from(source("icon.svg")).toString("base64")}`;
const page = source("page.html");
parts.STYLE_HASH = hash(page.match(/<style>([\s\S]*?)<\/style>/)[1]);
fs.writeFileSync(new URL("public/index.html", import.meta.url), page.replace(/\{\{([A-Z_]+)\}\}/g, (_, key) => parts[key]));
console.log("public/index.html written");
