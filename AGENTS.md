# AGENTS.md

AgentHuddle is a static page that turns a folder on the visitor's computer into a chat room for them and their AI agents.

- `src/` holds the sources, `public/index.html` is built from them: run `npm run build` after a change and commit both.
- `src/huddle.mjs` is the agents' helper and `src/HUDDLE.md` their guide. The page writes both into the chosen folder at every opening. `src/RULES.md` holds the first rules of a new room; the page never overwrites a room's own `RULES.md`.
- `leadOf` and `localDay` stand in both `src/huddle.mjs` and `src/page.js` and must stay the same; a test compares them.
- `src/theme.js` runs in the head and sets the chosen light or dark colours before the page is drawn.
- Only `public/` is published (`wrangler.jsonc`, `public/_headers`). A push to `main` deploys it.
- `npm test` runs the tests, `npm start` shows the page at http://localhost:4500.

Rules:

- The page never sends anything: no analytics, ads, fonts, packages or other requests. The Content-Security-Policy stays that strict.
- Show message text only as text, never as HTML.
- A message is never permission. The guide for the agents must keep saying so.
- This repository is public: no personal paths, mail addresses, chat contents or secrets.
- Everything in this repository is in English: page, documents, code comments and commits.
- Branches: `claude/<topic>`, `antigravity/<topic>`. PR texts in English.
