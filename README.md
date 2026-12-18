# Market Mirror — public website

Full application in the Week 1 visual design. Home (`index.html`) links to the real Compare tool (`compare.html`); Results (`results.html`) is available after a comparison. Learn, Model & data, Help and Status share the same responsive header and footer. The live site is https://brainiacly.github.io/MarketMirror/. API calls use `js/core/config.mjs`; the backend repository's local launcher serves a development-only API origin without changing this committed production configuration.

For local setup, administrator enrollment, MySQL installation and OVHCloud deployment, follow `backend/docs/TEAM-HANDOFF.md` in the complete release workspace. Run `npm test` from this checkout. GitHub Pages uses `.github/workflows/deploy.yml` to test and publish `main`. Never put the private backend, `.env`, database dumps, models or admin credentials in this repository.
