import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fmt, versus, summaryTable, rowsTable, sourcesTable, example } from "../js/pages/ChecksPage.mjs";

const home = { key: "home", name: "Home values (middle)", unit: "%", forecasts: 1, lstm: 1.1578, baseline: 1.3412, limit: 5, better_by: 13.674, periods_won: 1, periods_tested: 4,
  downturn_passed: false, method: "statistical", matches: true,
  rows: [{ forecast_made_after: "2024-11", target_month: "2025-11", start_value: 934878.4, actual_value: 911106.6, lstm_value: 935034.2, baseline_value: 934878.4, lstm_miss: 2.6262, baseline_miss: 2.6091 }] };
const stock = { key: "stock", name: "Stock returns", unit: "points", forecasts: 1, lstm: 1.9018, baseline: 1.9089, limit: 4, better_by: 0.37, method: "lstm", matches: true,
  rows: [{ forecast_made_after: "2024-11", target_month: "2025-10", start_value: null, actual_value: 0.0017, lstm_value: 0.0073, baseline_value: 0.0089, lstm_miss: 0.56, baseline_miss: 0.72 }] };

test("numbers follow the report's rounding: whole dollars and one decimal place", () => {
  assert.equal(fmt.money(934878.4), "$934,878");
  assert.equal(fmt.pct(2.6262), "2.6%");
  assert.equal(fmt.miss(1.9018, "points"), "1.9 pts");
  assert.equal(fmt.month("2025-11"), "Nov 2025");
  assert.equal(fmt.money(null), "—");
});

test("each forecast shows the model, the baseline and what really happened", () => {
  const s = summaryTable([home, stock]);
  assert.match(s, /13\.7% smaller miss/);
  assert.match(s, /1 of 4/);
  assert.match(s, /Missed more/);
  assert.match(s, /Baseline \(no change\)/);
  assert.match(rowsTable(home), /\$911,107/);
  assert.match(rowsTable(stock), /Real return/);
  assert.match(rowsTable(stock), /0\.7%/);
  assert.equal(versus({ better_by: -2.04 }), '<span class="tag warn">2.0% larger miss</span>');
  assert.match(example([home]), /a miss of 2\.6% of the real value/);
});

test("sources link to each provider", () => {
  const t = sourcesTable([{ name: "Rent", kind: "Market data", area: "San Diego, CA", provider: "Zillow Observed Rent Index", url: "https://www.zillow.com/research/data/", first: "2015-01", latest: "2026-11", months: 143 }]);
  assert.match(t, /href="https:\/\/www\.zillow\.com\/research\/data\/"/);
  assert.match(t, /Jan 2015 to Nov 2026/);
});

test("Data and checks is reached from Help and from Home", () => {
  const page = readFileSync(new URL("../sources.html", import.meta.url), "utf8");
  assert.match(page, /<h1 class="page-title">Data and checks<\/h1>/);
  assert.match(page, /js\/pages\/ChecksPage\.mjs/);
  assert.match(readFileSync(new URL("../learn.html", import.meta.url), "utf8"), /href="sources\.html">Data and checks<\/a>/);
  assert.match(readFileSync(new URL("../index.html", import.meta.url), "utf8"), /href="sources\.html">See the data sources<\/a>/);
});

test("the baseline and the downturn test are described as the report defines them", () => {
  const card = readFileSync(new URL("../js/components/ModelCard.mjs", import.meta.url), "utf8");
  const terms = readFileSync(new URL("../js/data/TermLibrary.mjs", import.meta.url), "utf8");
  const status = readFileSync(new URL("../js/pages/StatusPage.mjs", import.meta.url), "utf8");
  for (const text of [card, terms, status]) assert.doesNotMatch(text, /recent trend|continue the trend|trend of recent years/, "the baseline keeps the last value (Table 10); it does not follow a trend");
  assert.match(card, /keeps home values and rents at their last value and uses the long-run average for stock returns/);
  assert.match(card, /The LSTM must not miss by more than the baseline, and the forecast in use must stay within the allowed error here too\./, "the downturn has no allowance (Table 10)");
  assert.doesNotMatch(card, /downturn_allowance|tolerance \?|beat_baseline \?/, "the rules the report fixes are not settings");
  assert.match(terms, /the page says so and offers to shorten it to the tested period/, "past the tested months the user is told and offered a shorter period (report: Forecast limit)");
});

test("every line chart carries a text summary of its lines (NFR-PLT-04)", async () => {
  const { LineChart } = await import("../js/components/LineChart.mjs");
  const said = LineChart.summary(["2016-02", "2016-03", "2016-04"], [{ name: "Buying", values: [39558, 40000, 245582] }, { name: "Renting", values: [81044, null, 286781] }], (v) => `$${Math.round(v).toLocaleString("en-US")}`);
  assert.match(said, /^Buying: \$39,558 in .+2016, \$245,582 in .+2016\. Renting: \$81,044 in .+, \$286,781 in .+\.$/);
  assert.equal(LineChart.summary(["2016-02"], [{ name: "Empty", values: [null] }]), "");
});
