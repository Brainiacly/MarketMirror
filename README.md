# Market Mirror: public website

Every public screen in the window navigation diagram (Figure 21 of Deliverable 2), connected to the Market Mirror
server through `HttpApi` (`js/core/PublicPage.mjs`); the server address is in `js/core/Config.mjs`. `PrototypeApi`
is kept for the tests and offline previews only.

## Public screens (Figure 21)

| Screen | File |
| --- | --- |
| Home | index.html |
| Comparison Inputs, Input Error | compare.html |
| Review Assumptions, Coverage Limitation | assumptions.html |
| Results | results.html |
| Side-by-Side View | runs.html |
| PDF Report | report.html |
| Survey Question | survey.html |
| Learning Resources (header: Help) | learn.html |
| Status Page (header: Status) | status.html |
| Report a Problem, Report Received (header: Report a problem) | problem.html |

## Administrator screens (Figure 22)

The administrator site is served only by the private server (`/admin` on the backend), never by GitHub Pages.
**Admin sign in** in the footer opens `https://142.44.240.172/admin/login`. Its windows are Dashboard, Data updates,
Held revisions, Models, Tests and logs, Alerts, Settings, Accounts and Backup and restore.

## Page layouts

The HTML pages are built by `tools/build_pages.py` from the setting in `tools/layout.py`:

| Setting | Header | Footer |
| --- | --- | --- |
| `diagram` (active) | Help, Status, Report a problem, as in Figure 21 | Admin sign in |
| `v2` (not active) | Home, Compare, Results, Help | Status, Report a problem, Admin sign in |

To switch, change `ACTIVE_LAYOUT` in `tools/layout.py`, then run:

```
python tools/build_pages.py
```

`tests/layout.test.mjs` checks the pages against Figure 21, so update it together with the diagrams when the layout changes.

## Layout

```
*.html                    public screens
assets/brand.png          logo
css/
  main.css                public site: imports the files below in cascade order
  base/                   variables.css (every color and size), reset, typography, accessibility
  layout/                 header, frame, footer
  components/             cards, buttons, forms, messages, results, segmented, chart, tables, lists, dialogs
  pages/                  report, learn, home, review
  responsive/             tablet, desktop, wide, print
js/
  core/                   PublicPage, HttpApi, PrototypeApi, Config, Session, ScenarioDraft, RunHistory, Format, Html, MoneyField
  data/                   TermLibrary, MarketSources, Roadmap
  components/             SiteShell, Tabs, Dialog, MessageBox, LineChart, ResultViews, Overview
  pages/                  HomePage, InputsPage, AssumptionsPage, ResultsPage, SideBySidePage, ReportPage, SurveyPage,
                          LearnPage, StatusPage, ProblemPage
tools/                    page builders and the layout setting (not deployed)
tests/                    node --test
```

## Run

```
python -m http.server 5173
npm test
```
