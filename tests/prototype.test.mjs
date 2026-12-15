import { test } from "node:test";
import assert from "node:assert/strict";
import { Format } from "../js/core/Format.mjs";
import { Html } from "../js/core/Html.mjs";
import { MoneyField } from "../js/core/MoneyField.mjs";
import { Session } from "../js/core/Session.mjs";
import { PrototypeApi } from "../js/core/PrototypeApi.mjs";
import { ResultViews } from "../js/components/ResultViews.mjs";
import { LineChart } from "../js/components/LineChart.mjs";
import { TermLibrary } from "../js/data/TermLibrary.mjs";
import { ResultsPage } from "../js/pages/ResultsPage.mjs";

function memoryWindow() {
  const data = new Map();
  return { sessionStorage: { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)), removeItem: (k) => data.delete(k) } };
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
  const session = new Session(memoryWindow());
  session.store({ result: { id: "1" } });
  assert.equal(session.load().result.id, "1");
  session.clear();
  assert.deepEqual(session.load(), {});
});

test("prototype api offers every starting year and an empty comparison", async () => {
  const api = new PrototypeApi({ request: async () => ({ status: "ok" }) });
  const data = await api.request("/api/data");
  assert.equal(data.comparison_month_options["San Diego, CA"].middle["30"]["2016-01"], 120);
  const result = await api.request("/api/compare", PrototypeApi.defaultBody());
  assert.equal(result.monthly.length, 120);
  assert.equal(result.yearly.length, 10);
  assert.equal(result.data_through, "2025-12");
  await assert.rejects(api.download(), /Week 3/);
  await assert.rejects(api.request("/api/feedback", { answer: "yes" }), /Week 3/);
});

test("empty results show dashes, never NaN or $0", () => {
  const result = PrototypeApi.emptyResult();
  const html = ResultViews.metrics(result) + ResultViews.sideBySide(result, result) + ResultViews.reportPreview(result);
  assert.doesNotMatch(html, /NaN|\$0\b/);
  assert.match(ResultViews.metrics(result), /Which path ended ahead/);
});

test("an empty chart draws a grid with no lines", () => {
  const result = PrototypeApi.emptyResult();
  const svg = LineChart.render({ months: result.monthly.map((m) => m.month), series: [{ name: "Buying", color: "#000", values: result.monthly.map((m) => m.buy) }], title: "t" });
  assert.doesNotMatch(svg, /polyline|NaN/);
  assert.match(svg, /Values appear here/);
});

test("results page in prototype mode always has two scenarios", () => {
  const data = ResultsPage.prototypeData({});
  assert.notEqual(data.pinned.id, data.result.id);
  assert.equal(data.result.scenario.loan, "fha");
  assert.deepEqual(ResultsPage.withTotals([{ owner_cost: null, rent_cost: null }])[0].owner_total, null);
});

test("every information button on the pages has a term", () => {
  const library = TermLibrary.standard();
  for (const id of ["how-it-works", "period", "cash", "home-price", "loan-types", "loan-terms", "down-payment", "property-tax", "insurance-upkeep", "rent", "selling", "investing"]) {
    assert.ok(library.find(id), id);
  }
});
