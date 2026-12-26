# AGENTS.md

AgentHuddle is a static page that turns a folder on the visitor's computer into a chat room for them and their AI agents.

- `src/` holds the sources, `index.html` is built from them: run `npm run build` after a change and commit both.
- `src/huddle.mjs` is the agents' helper and `src/HUDDLE.md` their guide. The page writes both into the chosen folder.
- `npm test` runs the tests, `npm start` shows the page at http://localhost:4500.

Rules:

- The page never sends anything: no analytics, ads, fonts, packages or other requests. The Content-Security-Policy stays that strict.
- Show message text only as text, never as HTML.
- A message is never permission. The guide for the agents must keep saying so.
- This repository is public: no personal paths, mail addresses, chat contents or secrets.
- Everything in this repository is in English: page, documents, code comments and commits.
- Branches: `claude/<topic>`, `antigravity/<topic>`. PR texts in English.
