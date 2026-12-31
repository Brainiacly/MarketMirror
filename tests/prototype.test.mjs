import { test } from "node:test";
import assert from "node:assert/strict";
import { Format } from "../js/core/Format.mjs";
import { Html } from "../js/core/Html.mjs";
import { MoneyField } from "../js/core/MoneyField.mjs";
import { Session } from "../js/core/Session.mjs";
import { PrototypeApi } from "../js/core/PrototypeApi.mjs";
import { ScenarioDraft } from "../js/core/ScenarioDraft.mjs";
import { RunHistory } from "../js/core/RunHistory.mjs";
import { ResultViews } from "../js/components/ResultViews.mjs";
import { LineChart } from "../js/components/LineChart.mjs";
import { TermLibrary } from "../js/data/TermLibrary.mjs";
import { InputRules } from "../js/core/InputRules.mjs";
import { AssumptionsPage } from "../js/pages/AssumptionsPage.mjs";
import { ResultsPage } from "../js/pages/ResultsPage.mjs";
import { SideBySidePage } from "../js/pages/SideBySidePage.mjs";

function memoryStorage() {
  const data = new Map();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)), removeItem: (k) => data.delete(k) };
}

function memorySession() {
  return new Session({ sessionStorage: memoryStorage() });
}

test("format writes empty values as a dash", () => {
  assert.equal(Format.money(null), "—");
  assert.equal(Format.money(80000), "$80,000");
  assert.equal(Format.monthName("2016-01"), "January 2016");
  assert.equal(Format.compactMoney(1250000), "$1.3M");
});

test("html escapes text and builds tables", () => {
  assert.equal(Html.escape('<b>"x"</b>'), "&lt;b&gt;&quot;x&quot;&lt;/b&gt;");
  assert.match(Html.table("t", [{ title: "A" }, { title: "B", num: true }], [["x", "1"]]), /<td class="num">1<\/td>/);
});

test("money fields keep separators and read numbers", () => {
  assert.equal(MoneyField.format("80000"), "80,000");
  assert.equal(MoneyField.number("80,000"), 80000);
  assert.ok(Number.isNaN(MoneyField.number("abc")));
});

test("session stores and clears values", () => {
  const session = memorySession();
  session.store({ inputs: { year: "2010" } });
  assert.equal(session.load().inputs.year, "2010");
  session.clear();
  assert.deepEqual(session.load(), {});
});

test("comparison inputs reject cash outside a reasonable range", () => {
  assert.match(InputRules.cashProblem(""), /Enter your total available cash/);
  assert.match(InputRules.cashProblem("abc"), /dollar amount/);
  assert.equal(InputRules.cashProblem("500"), "");
  assert.equal(InputRules.cashProblem("50,000,000"), "");
  assert.equal(InputRules.cashProblem("100,000,000"), "");
  assert.match(InputRules.cashProblem("999999999999999"), /100,000,000 or less/);
  assert.match(InputRules.cashProblem("0"), /more than \$0/);
  assert.match(InputRules.termNote("20"), /Its rate is an estimate: Freddie Mac publishes only 15- and 30-year rates/);
  assert.match(InputRules.termNote("10"), /an estimate/);
  assert.match(InputRules.termNote("25"), /an estimate/);
  assert.doesNotMatch(InputRules.termNote("30"), /estimate/);
  assert.equal(InputRules.termLabel(15), "15-year fixed · published rate");
  assert.equal(InputRules.termLabel(25), "25-year fixed · estimated rate");
  assert.deepEqual(InputRules.TERMS, ["10", "15", "20", "25", "30"]);
  assert.equal(InputRules.cashProblem("80,000"), "");
});

test("the draft builds the comparison request from inputs and assumptions", () => {
  const draft = new ScenarioDraft(memorySession());
  assert.equal(draft.started, false);
  draft.saveInputs({ year: "2012", cash: "120,000", years: "8", loan: "fha", term: "15" });
  draft.saveAssumptions({ price_tier: "upper", closing: "3", price_override: "750,000", years_in_home: "5" });
  const body = draft.payload();
  assert.equal(draft.started, true);
  assert.equal(body.year, 2012);
  assert.equal(body.duration_months, 96);
  assert.equal(body.cash, 120000);
  assert.equal(body.term, 15);
  assert.equal(body.price_tier, "upper");
  assert.equal(body.closing, 0.03);
  assert.equal(body.price_override, 750000);
  assert.equal(body.years_in_home, 5);
  assert.equal("tax" in body, false);
});

test("the prototype api limits coverage to the data range", async () => {
  const api = new PrototypeApi({ request: async () => ({ status: "ok" }) });
  const data = await api.request("/api/data");
  assert.equal(data.data_start, "2000-01");
  assert.equal(data.data_end, "2025-12");
  const fits = await api.request("/api/compare", PrototypeApi.defaultBody());
  assert.equal(fits.monthly.length, 120);
  assert.equal(fits.yearly.length, 10);
  const tooLong = await api.request("/api/compare", PrototypeApi.defaultBody({ year: 2020, years: 10, duration_months: 120 }));
  assert.equal(tooLong.coverage_limited, true);
  assert.equal(tooLong.needed_through, "2029-12");
  assert.match(AssumptionsPage.coverageMessage(tooLong), /through December 2029.*January 2000 to December 2025/);
  assert.equal((await api.request("/api/problem", { message: "x" })).received, true);
  await assert.rejects(api.download(), /Week 3/);
});

test("runs are numbered and the latest is current", () => {
  const history = new RunHistory(memorySession());
  const first = history.add(PrototypeApi.emptyResult(), 1);
  const second = history.add(PrototypeApi.emptyResult(PrototypeApi.defaultBody({ loan: "va" })), 2);
  assert.equal(first.number, 1);
  assert.equal(second.number, 2);
  assert.equal(history.current.id, second.id);
  assert.equal(history.find(first.id).scenario.loan, "conventional");
  assert.equal(RunHistory.label(second), "Run 2: 2016, 10 years, VA 30-year, $80,000");
  // The same inputs again replace that run instead of adding another; at most five are kept.
  const again = history.add(PrototypeApi.emptyResult(PrototypeApi.defaultBody({ loan: "va" })), 3);
  assert.equal(again.number, 2);
  assert.equal(history.runs.length, 2);
  for (let i = 0; i < 6; i++) history.add(PrototypeApi.emptyResult(PrototypeApi.defaultBody({ cash: 90000 + i })), 10 + i);
  assert.equal(history.runs.length, RunHistory.MAX_RUNS);
});

test("side-by-side view always has two runs in the prototype", () => {
  assert.equal(SideBySidePage.examples([]).length, 2);
  const one = [{ ...PrototypeApi.emptyResult(), id: "mine", number: 1 }];
  const filled = SideBySidePage.examples(one);
  assert.equal(filled[0].id, "mine");
  assert.equal(filled[1].example, true);
});

test("empty results show dashes, never NaN or $0", () => {
  const result = PrototypeApi.emptyResult();
  const html = ResultViews.metrics(result) + ResultViews.sideBySide(result, result, ["Run 1", "Run 2"]) + ResultViews.reportPreview(result);
  assert.doesNotMatch(html, /NaN|\$0\b/);
  assert.match(ResultViews.metrics(result), /Which path ended ahead/);
  assert.match(ResultsPage.exportCsv(result), /^Year,Month ending/);
});

test("an empty chart draws a grid with no lines", () => {
  const result = PrototypeApi.emptyResult();
  const svg = LineChart.render({ months: result.monthly.map((m) => m.month), series: [{ name: "Buying", color: "#000", values: result.monthly.map((m) => m.buy) }], title: "t" });
  assert.doesNotMatch(svg, /polyline|NaN/);
  assert.match(svg, /Values appear here/);
});

test("every information button on the pages has a term", () => {
  const library = TermLibrary.standard();
  for (const id of ["how-it-works", "period", "cash", "home-price", "loan-types", "loan-terms", "down-payment", "property-tax", "insurance-upkeep", "rent", "selling", "investing"]) {
    assert.ok(library.find(id), id);
  }
});

test("a deleted run leaves the list and the newest remaining run is shown", () => {
  const history = new RunHistory(memorySession());
  const a = history.add({ scenario: { year: 2015, years: 10, loan: "conventional", term: 30, cash: 50000 } });
  const b = history.add({ scenario: { year: 2016, years: 10, loan: "va", term: 30, cash: 80000 } });
  assert.equal(RunHistory.count(history.runs.length), "2 of 2 saved");
  history.select(a.id);
  assert.equal(history.current.id, a.id);
  assert.equal(history.remove(a.id), 1);
  assert.equal(history.find(a.id), null);
  assert.equal(history.current.id, b.id);
  history.remove(b.id);
  assert.equal(history.runs.length, 0);
  assert.equal(history.current, null);
});

test("the live preview reads money fields and describes the comparison", async () => {
  const { LivePreview } = await import("../js/components/LivePreview.mjs");
  assert.equal(LivePreview.number("$640,000"), 640000);
  assert.equal(LivePreview.number(""), null);
  const html = LivePreview.html({ city: "San Diego, CA", year: "2016", years: 10, cash: 80000, loan: "fha", term: 30, price: 640000, rent: 2900, rate: 3.9, budget: null });
  assert.match(html, /Buying a \$640K home with \$80K available/);
  assert.match(html, /FHA, 30-year/);
  assert.match(html, /3\.90%/);
  assert.doesNotMatch(html, /Monthly budget/);
  assert.match(LivePreview.html({ city: "", year: "", years: null, cash: null, loan: "", term: null, price: null, rent: null, rate: null, budget: 4000 }), /Fill in your details[\s\S]*Monthly budget/);
});

test("the admin preview reads its settings from the address and ignores anything else", async () => {
  const { PublicPage } = await import("../js/core/PublicPage.mjs");
  const settings = { view: "week1", layout: { beta: true, header: ["title"], sidebar: ["compare"] } };
  assert.deepEqual(PublicPage.previewSettings({ location: { search: `?preview=${encodeURIComponent(JSON.stringify(settings))}&theme=dark` } }), settings);
  assert.equal(PublicPage.previewSettings({ location: { search: "" } }), null);
  assert.equal(PublicPage.previewSettings({ location: { search: "?preview=not-json" } }), null);
  assert.equal(PublicPage.previewSettings({ location: { search: "?preview=42" } }), null);
});

test("the data-used viewer lists every month with its type, source file and plain method", async () => {
  const { DataUsed } = await import("../js/pages/DataUsedPage.mjs");
  const result = {
    scenario: { price_tier: "middle", term: 20 },
    sources: [{ key: "home", url: "https://z/home.csv", retrieved_at: "2026-12-01T00:00:00", sha256: "ab" }, { key: "rent", url: "https://z/rent.csv", retrieved_at: "2026-12-01" },
              { key: "rate30", url: "https://f/30" }, { key: "rate15", url: "https://f/15" }, { key: "fhfa", url: "https://h/f" }],
    monthly: [
      { month: "2014-12", market_provenance: { rent: { classification: "Estimated", value: 1400, method: "Mean rent-to-home-value ratio" }, rate: { classification: "Calculated", value: 4.1, as_of: "2014-12", method: "Calculated for a 20-year loan from the 15- and 30-year rates" } } },
      { month: "2015-01", market_provenance: { rent: { classification: "Historical", value: 1500 } } },
      { month: "2026-12", market_provenance: { rent: { classification: "Forecast", value: 2900, method: "lstm" } } }]
  };
  const rows = DataUsed.rows(result, "rent");
  assert.equal(rows.length, 3);
  assert.match(rows[0].how, /^Estimated from home values, using the usual ratio/);
  assert.equal(rows[1].how, "Published value from the downloaded file");
  assert.equal(rows[2].how, "Forecast (LSTM model)");
  assert.deepEqual(DataUsed.counts(rows), { Historical: 1, Estimated: 1, Forecast: 1, Calculated: 0, "User-entered": 0, other: 0 });
  assert.deepEqual(DataUsed.sources(result, "home").map((s) => s.key), ["home", "fhfa"]);
  assert.deepEqual(DataUsed.sources(result, "rate").map((s) => s.key), ["rate15", "rate30"]);
  assert.equal(DataUsed.rows(result, "rate")[0].value, 4.1);
  assert.match(DataUsed.rows(result, "rate")[0].how, /^Calculated for a 20-year loan from the 15- and 30-year rates published by Freddie Mac for December 2014\. Only the 15- and 30-year rates are published, so this rate is an estimate\./);
  const published = { scenario: { term: 15 }, sources: result.sources, monthly: [{ month: "2016-01", market_provenance: { rate: { classification: "Historical", value: 3.155, as_of: "2016-01" } } }] };
  assert.deepEqual(DataUsed.sources(published, "rate").map((s) => s.key), ["rate15"]);
  assert.equal(DataUsed.rows(published, "rate")[0].how, "Freddie Mac 15-year mortgage rate (FRED), published for January 2016.");
  const typed = (from) => ({ scenario: { term: 15 }, rate_typed_for: from, monthly: [{ month: "2016-01", market_provenance: { rate: { classification: "User-entered", value: 4, as_of: "2016-01" } } }] });
  assert.match(DataUsed.rows(typed(30), "rate")[0].how, /^Typed by you under Change assumptions for the 30-year loan, and still used for this 15-year loan\./);
  assert.match(DataUsed.rows(typed(15), "rate")[0].how, /^Typed by you under Change assumptions for this 15-year loan\. The published rate for January 2016 was not used\./);
  assert.match(ResultViews.notices(typed(30)), /typed for the 30-year loan and is also used for this 15-year loan/);
  assert.equal(ResultViews.notices(typed(15)), "");
  assert.equal(DataUsed.format("rent", 1500), "$1,500");
  assert.match(DataUsed.csv(result), /^Month,Home value,Home value type,Rent,Rent type/);
  assert.match(DataUsed.csv(result), /Source rent,https:\/\/z\/rent\.csv,downloaded 2026-12-01/);
});

test("a published rate shown rounded is never counted as typed, and a typed rate remembers its loan term", () => {
  assert.equal(ScenarioDraft.typed("rate_override", "3.16", 3.155), false);
  assert.equal(ScenarioDraft.typed("rate_override", "3.17", 3.165), false);
  assert.equal(ScenarioDraft.typed("rate_override", "3.155", 3.155), false);
  assert.equal(ScenarioDraft.typed("rate_override", "3.5", 3.155), true);
  assert.equal(ScenarioDraft.typed("rate_override", "3.15", 3.155), true);
  assert.equal(ScenarioDraft.typed("rate_override", "", 3.155), false);
  assert.equal(ScenarioDraft.typed("rate_override", "4", undefined), true);
  assert.equal(ScenarioDraft.typed("closing", "2.5", 0.025), false);
  assert.equal(ScenarioDraft.typed("closing", "3", 0.025), true);
  assert.equal(ScenarioDraft.typed("price_override", "650,000", 649999.6), false);
  assert.equal(ScenarioDraft.typed("price_override", "700,000", 649999.6), true);
  for (let k = 200; k < 1200; k++) {
    const system = k / 400;
    assert.equal(ScenarioDraft.typed("rate_override", ScenarioDraft.display("rate_override", system), system), false, String(system));
  }
  assert.deepEqual(ScenarioDraft.rateCarried({ rate_override: "4.5", rate_term: "30" }, "15"), { rate: "4.5", from: 30, to: 15 });
  assert.equal(ScenarioDraft.rateCarried({ rate_override: "4.5", rate_term: "15" }, "15"), null);
  assert.equal(ScenarioDraft.rateCarried({ rate_override: "", rate_term: "30" }, "15"), null);
  const draft = new ScenarioDraft(memorySession());
  draft.saveAssumptions({ rate_override: "4.5", rate_term: "30" });
  assert.equal(draft.payload().rate_override, 4.5);
  assert.equal("rate_term" in draft.payload(), false);
});

test("with no price level chosen every level runs and Results switches between them", () => {
  const draft = new ScenarioDraft(memorySession());
  draft.saveInputs({ year: "2012", cash: "120,000", years: "8", loan: "fha", term: "15" });
  assert.deepEqual(draft.levels(), ["middle", "lower", "upper"]);
  assert.equal(draft.payload().price_tier, "middle");
  draft.saveAssumptions({ price_override: "750,000" });
  assert.deepEqual(draft.levels(), ["middle"]);
  draft.saveAssumptions({ price_tier: "upper", price_override: "" });
  assert.deepEqual(draft.levels(), ["upper"]);
  const one = (tier, buy) => ({ scenario: { year: 2012, price_tier: tier }, summary: `${tier} summary`, final: { buy }, coverage_limited: false });
  const run = AssumptionsPage.allLevels(["middle", "lower", "upper"], [one("middle", 2), one("lower", 1), one("upper", 3)]);
  assert.equal(run.scenario.price_tier, "all");
  assert.equal(run.summary, "middle summary");
  assert.deepEqual(Object.keys(run.levels), ["middle", "lower", "upper"]);
  const saved = new RunHistory(memorySession()).add(run);
  const upper = ResultsPage.showLevel(saved, "upper");
  assert.equal(upper.final.buy, 3);
  assert.equal(upper.scenario.price_tier, "upper");
  assert.equal(upper.id, saved.id);
  assert.equal(ResultsPage.showLevel(upper, "lower").final.buy, 1);
  assert.equal(ResultsPage.showLevel({ scenario: {} }, "lower").scenario.price_tier, undefined);
  assert.match(ResultViews.levelName("all"), /all three/);
});

test("Results shows every price level until the filter narrows it, and the report and data pages follow", () => {
  const history = new RunHistory(memorySession());
  const one = (tier, buy) => ({ scenario: { year: 2012, price_tier: tier }, final: { buy, rent: 2 } });
  const run = history.add(AssumptionsPage.allLevels(["middle", "lower", "upper"], [one("middle", 2), one("lower", 1), one("upper", 3)]));
  assert.deepEqual(RunHistory.tiers(history.current), ["lower", "middle", "upper"]);
  assert.deepEqual(RunHistory.views(history.current).map((v) => [v.name, v.run.final.buy]), [["Lower", 1], ["Middle", 2], ["Upper", 3]]);
  history.setTiers(run.id, ["upper", "middle"]);
  assert.deepEqual(RunHistory.tiers(history.current), ["middle", "upper"]);
  assert.equal(RunHistory.shown(history.current).scenario.price_tier, "middle");
  history.setTiers(run.id, ["missing"]);
  assert.deepEqual(RunHistory.tiers(history.current), ["lower", "middle", "upper"]);
  assert.equal(RunHistory.shown(null), null);
  assert.deepEqual(RunHistory.views({ scenario: { price_tier: "upper" }, final: {} }).map((v) => v.name), [null]);
  const views = RunHistory.views(history.current);
  assert.match(ResultViews.levelsHeadline(views), /depends on the price level under these assumptions: buying ends ahead at the upper level; renting and investing ends ahead at the lower level; the two paths finish even at the middle level\./);
  assert.match(ResultViews.levelsHeadline(views.slice(2)), /^Buying finished ahead/);
  assert.match(ResultViews.levelMetrics(views), /Lower.*Middle.*Upper/s);
  assert.match(ResultViews.context({ scenario: { city: "San Diego, CA", cash: 1, loan: "va", term: 20 }, comparison_start: "2012-01", data_through: "2014-01" }, ["lower", "upper"]), /lower and upper price levels/);
  const series = ResultsPage.levelSeries(views, [["Buying", "b", "#2b7de9"], ["Renting", "r", "#14a77b"]], (v, key) => (key === "r" ? [1, 2] : [v.run.final.buy, 0]));
  assert.deepEqual(series.map((s) => s.name), ["Buying · Lower", "Buying · Middle", "Buying · Upper", "Renting"]);
  assert.notEqual(series[0].color, series[1].color);
  assert.equal(ResultsPage.tint("#2b7de9", "middle"), "#2b7de9");
});

test("Compare shows the saved minimum cash for the year, level and loan, and the highest level when none is chosen", () => {
  const table = { 2016: {
    lower: { home_price: 400000, price_type: "Historical", closing_costs: 12000, conventional: { down_payment: 12000, total_cash: 24000 }, fha: { down_payment: 14000, total_cash: 26000 }, va: { down_payment: 0, total_cash: 12000 } },
    middle: { home_price: 600000, price_type: "Historical", closing_costs: 18000, conventional: { down_payment: 18000, total_cash: 36000 } },
    upper: { home_price: 900000, price_type: "Forecast", closing_costs: 27000, conventional: { down_payment: 27000, total_cash: 54000 } }
  } };
  const lower = InputRules.minimumFor(table, 2016, "lower", "fha");
  assert.equal(Math.round(lower.total), 26000);
  assert.equal(Math.round(lower.down), 14000);
  const all = InputRules.minimumFor(table, 2016, "", "conventional");
  assert.equal(all.tier, "upper");
  assert.equal(Math.round(all.total), 54000);
  assert.equal(InputRules.minimumText(2016, lower, false), "Minimum cash for 2016: $26,000 ($14,000 down payment + $12,000 closing costs).");
  assert.match(InputRules.minimumText(2016, all, true), /Upper of the three levels that run.*forecast home price/);
  const typed = InputRules.minimumFor(table, 2016, "lower", "conventional", { price: 500000, closingRate: 0.02 });
  assert.equal(Math.round(typed.total), 25000);
  assert.equal(InputRules.minimumFor(table, 1990, "lower", "fha"), null);
  assert.match(InputRules.lowCashWarning(table, 2016, 30000, 10000), /\$62,000 below/);
  assert.equal(InputRules.lowCashWarning(table, 2016, 85000, 10000), "");
});

test("the Results estimates banner always says estimates and names estimated history and forecasts when used", () => {
  assert.match(ResultsPage.estimatesBanner([{ coverage_counts: { Historical: 121, Estimated: 0, Forecast: 0 } }]), /Educational estimates, not financial advice.*assumptions you selected.*not guarantees.*published data only/);
  const both = ResultsPage.estimatesBanner([{ coverage_counts: { Estimated: 3, Forecast: 0 } }, { coverage_counts: { Estimated: 1, Forecast: 14 } }]);
  assert.match(both, /3 months of estimated data/);
  assert.match(both, /14 months of forecasts/);
});

test("Side by side shows Run 1 vs. Run 2 and explains an empty second slot", () => {
  const examples = SideBySidePage.examples([]);
  const html = SideBySidePage.versus(examples);
  assert.match(html, /Run 1[\s\S]*vs\.[\s\S]*Run 2/);
  const one = SideBySidePage.versus(examples.slice(0, 1));
  assert.match(one, /run-box-empty/);
  assert.equal(SideBySidePage.pair([1, 2, 3]).length, 2);
});

test("Side by side has one view row that switches both runs together", async () => {
  const { readFileSync } = await import("node:fs");
  const page = readFileSync(new URL("../runs.html", import.meta.url), "utf8");
  const tabs = [...page.matchAll(/role="tab" id="pair-tab-(\w+)" aria-controls="(\w+)"/g)].map((m) => [m[1], m[2]]);
  assert.deepEqual(tabs, SideBySidePage.VIEWS.map((v) => [v.key, v.panel]));
  for (const view of SideBySidePage.VIEWS) assert.match(page, new RegExp(`id="${view.panel}" role="tabpanel"`));
  const run = (n, buy, rent) => ({ ...PrototypeApi.emptyResult(PrototypeApi.defaultBody()), number: n, summary: `Run ${n} summary`,
    plain_story: [{ title: "The short answer", text: `Buying ended ahead in run ${n}.` }],
    monthly: [{ month: "2020-01", buy: buy - 10, rent: rent - 10, month_data_type: "Historical" }, { month: "2020-02", buy, rent, month_data_type: "Forecast" }],
    yearly: [{ year: 1, month: "2020-02", buy, rent, label: "Forecast" }] });
  const runs = [run(1, 500000, 400000), run(2, 300000, 350000)];
  const plain = SideBySidePage.pairView("plain", runs);
  assert.match(plain, /Run 1[\s\S]*Buying ended ahead in run 1[\s\S]*Run 2[\s\S]*Buying ended ahead in run 2/);
  const graphs = SideBySidePage.pairView("graphs", runs);
  assert.equal((graphs.match(/<svg viewBox/g) || []).length >= 2, true);
  assert.match(graphs, /Run 1: value of each path/);
  assert.match(graphs, /Run 2: value of each path by year/);
  assert.match(graphs, /Forecast \(dashed/);
  const report = SideBySidePage.pairView("report", runs);
  assert.equal((report.match(/Market Mirror comparison report/g) || []).length, 2);
  const lonely = SideBySidePage.pairView("plain", runs.slice(0, 1));
  assert.match(lonely, /run-pair-empty[\s\S]*Not saved yet/);
  const old = SideBySidePage.plain({ summary: "Renting ended ahead." });
  assert.match(old, /Renting ended ahead\.[\s\S]*Run the comparison again/);
});

test("two monthly breakdowns on one page get their own heading ids", () => {
  const p = { average_owner_cost: 1, average_rent_cost: 1, first_owner_cost: 1, last_owner_cost: 1, first_rent_cost: 1, last_rent_cost: 1,
    average_owner_invested: 1, average_renter_invested: 1, buyer_start: 1, buyer_added: 1, buyer_growth: 1, renter_start: 1, renter_added: 1, renter_growth: 1 };
  assert.match(ResultViews.picture({ monthly_picture: p }), /id="pictureHeading"/);
  const second = ResultViews.picture({ monthly_picture: p }, "pairPicture2");
  assert.match(second, /aria-labelledby="pairPicture2"><h3 id="pairPicture2"/);
  assert.ok(!second.includes('id="pictureHeading"'));
});

test("Results shows one combined notice, not the site-wide educational notice as well", async () => {
  const { readFileSync } = await import("node:fs");
  const page = readFileSync(new URL("../results.html", import.meta.url), "utf8");
  assert.ok(!page.includes('id="estimatesNotice"'));
  assert.match(page, /id="resultsEstimates"[^>]*><div class="estimates-head"><p><strong>Educational estimates, not financial advice\.<\/strong>/);
});

test("the Results notice minimizes to its heading with a three-dot button and opens again; it is never dismissed", () => {
  const open = ResultsPage.estimatesBanner([{ coverage_counts: { Forecast: 5 } }], true);
  assert.match(open, /aria-expanded="true"[^>]*aria-label="Minimize this notice"/);
  assert.match(open, /<p id="estimatesDetails">These results/);
  const closed = ResultsPage.estimatesBanner([{ coverage_counts: { Forecast: 5 } }], false);
  assert.match(closed, /Educational estimates, not financial advice\./);
  assert.match(closed, /aria-expanded="false"[^>]*aria-label="Show the full notice"[^>]*>⋯</);
  assert.match(closed, /id="estimatesDetails" hidden/);
  assert.ok(!/Dismiss|banner-close/.test(open + closed));
});
