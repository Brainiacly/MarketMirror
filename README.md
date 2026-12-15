# Market Mirror: public website, Week 1 prototype

Every screen in the window navigation diagrams (Figures 21 and 22 of Deliverable 2) with the data switched off. `PrototypeApi` answers in place of the server with the right shapes and empty values, so every number shows as a dash. Navigation between screens works; actions that need data show which week delivers them. Week 2 swaps `PrototypeApi` for `HttpApi` in `js/core/PublicPage.mjs`.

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

| Screen | File |
| --- | --- |
| Administrator Sign-In, Sign-In Locked | admin/signin.html |
| Two-Factor Code | admin/two-factor.html |
| First Sign-In Setup | admin/setup.html |
| Admin Dashboard | admin/index.html |
| Data Updates | admin/data-updates.html |
| Held Revisions | admin/held-revisions.html |
| Models | admin/models.html |
| Tests and Logs | admin/tests-logs.html |
| Alerts | admin/alerts.html |
| Settings | admin/settings.html |
| Accounts | admin/accounts.html |
| Backup and Restore | admin/backup-restore.html |
| Confirm Action | dialog on Held Revisions, Models, Accounts, Backup and Restore |

## Page layouts

The HTML pages are built by `tools/build_pages.py` (public) and `tools/build_admin.py` (administrator) from the setting in `tools/layout.py`:

| Setting | Header | Footer | Admin top bar |
| --- | --- | --- | --- |
| `diagram` (active) | Help, Status, Report a problem, as in Figure 21 | Admin sign in | Sign out only, as in Figure 22 |
| `v2` (not active) | Home, Compare, Results, Help | Status, Report a problem, Admin sign in | Home link on every admin page |

To switch, change `ACTIVE_LAYOUT` in `tools/layout.py`, then run:

```
python tools/build_pages.py
python tools/build_admin.py
```

`tests/layout.test.mjs` checks the pages against Figures 21 and 22, so update it together with the diagrams when the layout changes.

## Layout

```
*.html                    public screens
admin/                    administrator screens
assets/brand.png          logo
css/
  main.css                public site: imports the files below in cascade order
  admin.css               administrator screens
  base/                   variables.css (every color and size), reset, typography, accessibility
  layout/                 header, frame, footer
  components/             cards, buttons, forms, messages, results, segmented, chart, tables, lists, dialogs
  pages/                  report, learn, home, review
  responsive/             tablet, desktop, wide, print
  admin/                  base, layout, components, responsive
js/
  core/                   PublicPage, HttpApi, PrototypeApi, Config, Session, ScenarioDraft, RunHistory, Format, Html, MoneyField
  data/                   TermLibrary, MarketSources, Roadmap
  components/             SiteShell, Tabs, Dialog, MessageBox, LineChart, ResultViews, Overview, AdminSidebar
  pages/                  HomePage, InputsPage, AssumptionsPage, ResultsPage, SideBySidePage, ReportPage, SurveyPage,
                          LearnPage, StatusPage, ProblemPage, admin/AdminPage, admin/SignInGuard
tools/                    page builders and the layout setting (not deployed)
tests/                    node --test
```

## Run

```
python -m http.server 5173
npm test
```
