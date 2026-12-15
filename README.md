# Market Mirror: public website, Week 1 prototype

The Week 4 interface with the data switched off. Every page, header, footer, tab and dialog is the finished design. `PrototypeApi` answers in place of the server with the right shapes and empty values, so every number shows as a dash. Compare saves the inputs and opens the results; every other action button shows which week delivers it. Week 2 swaps `PrototypeApi` for `HttpApi` in `js/core/PublicPage.mjs`.

## Layout

```
index.html results.html learn.html model.html help.html status.html
admin/                    administrator pages (sign-in, setup and the seven sections)
assets/brand.png          logo
css/
  main.css                public site: imports the files below in cascade order
  admin.css               administrator pages
  base/                   variables.css (every color and size), reset, typography, accessibility
  layout/                 header, frame, footer
  components/             cards, buttons, forms, messages, results, segmented, chart, tables, lists, dialogs
  pages/                  report preview, learn, help
  responsive/             tablet, desktop, wide, print
  admin/                  base, layout, components, responsive
js/
  core/                   PublicPage, HttpApi, PrototypeApi, Config, Session, Format, Html, MoneyField
  data/                   TermLibrary, MarketSources, Roadmap
  components/             SiteShell, Tabs, Dialog, LineChart, ResultViews, Overview, AdminSidebar
  pages/                  ComparePage, ResultsPage, LearnPage, ModelPage, HelpPage, StatusPage, admin/AdminPage
tests/                    node --test
```

## Run

```
python -m http.server 5173
npm test
```
