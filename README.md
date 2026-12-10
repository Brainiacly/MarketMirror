# MarketMirror

This repository is the sole source of the public Market Mirror website. All calculations and verified market data come from the HTTPS API in `config.mjs`. The private backend repository contains no duplicate public website. Never commit administrator assets, credentials, runtime data or database exports here.

## Local development

Clone this repository into `market-mirror/frontend`, beside `market-mirror/backend`. Run `start-all.ps1` from the parent workspace. The launcher tests both applications, serves this actual checkout at http://127.0.0.1:5173/, and points the served configuration at the local API on port 8000. It does not modify the committed production configuration. Refresh after editing existing assets; restart after adding a new file. Node 22 can also run `npm test` independently in this repository.

## GitHub Pages

Select Settings > Pages > Build and deployment > Source > GitHub Actions. The supplied workflow runs the public JavaScript tests and publishes only browser assets on main. The public URL is https://brainiacly.github.io/MarketMirror/. No export from the backend and no copying into a docs folder are needed. A frontend-only change requires only a commit and push here. Coordinate releases only when the API contract changes. Verify the actual published site against the production API.

## Theme

The `:root` block in `style.css` holds the common colors, typography, spacing and control dimensions. Preserve the CSS import order. Edit the five imported modules for component and page layout rules. The private administrator has its own style files. A fallback SVG is included; the workspace installer retains original approved branding from the old source if available.
