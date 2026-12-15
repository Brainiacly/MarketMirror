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
import { InputsPage } from "../js/pages/InputsPage.mjs";
import { AssumptionsPage } from "../js/pages/AssumptionsPage.mjs";
import { ResultsPage } from "../js/pages/ResultsPage.mjs";
import { SideBySidePage } from "../js/pages/SideBySidePage.mjs";
import { AdminPage } from "../js/pages/admin/AdminPage.mjs";
import { SignInGuard } from "../js/pages/admin/SignInGuard.mjs";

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
  assert.match(InputsPage.cashProblem(""), /Enter your total available cash/);
  assert.match(InputsPage.cashProblem("abc"), /dollar amount/);
  assert.match(InputsPage.cashProblem("500"), /from \$1,000 to \$10,000,000/);
  assert.equal(InputsPage.cashProblem("80,000"), "");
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

test("administrator sign-in locks after repeated failures", () => {
  let now = 0;
  const guard = new SignInGuard(memoryStorage(), () => now);
  for (let i = 1; i < SignInGuard.MAX_ATTEMPTS; i += 1) assert.equal(guard.fail(), false);
  assert.equal(guard.fail(), true);
  assert.equal(guard.locked(), true);
  assert.equal(guard.minutesLeft(), SignInGuard.LOCK_MINUTES);
  now += SignInGuard.LOCK_MINUTES * 60000 + 1;
  assert.equal(guard.locked(), false);
  assert.equal(guard.attemptsLeft(), SignInGuard.MAX_ATTEMPTS);
});

test("two-factor accepts a 6-digit code or a recovery code", () => {
  assert.equal(AdminPage.validCode("123456"), true);
  assert.equal(AdminPage.validCode("abcd-efgh"), true);
  assert.equal(AdminPage.validCode("12345"), false);
  assert.equal(AdminPage.validCode(""), false);
});

test("every information button on the pages has a term", () => {
  const library = TermLibrary.standard();
  for (const id of ["how-it-works", "period", "cash", "home-price", "loan-types", "loan-terms", "down-payment", "property-tax", "insurance-upkeep", "rent", "selling", "investing"]) {
    assert.ok(library.find(id), id);
  }
});
