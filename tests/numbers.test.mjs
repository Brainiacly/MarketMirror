import test from "node:test";
import assert from "node:assert/strict";
import { Format } from "../js/core/Format.mjs";
import { ResultsPage } from "../js/pages/ResultsPage.mjs";

test("the mortgage payment shows to the cent and the totals to the dollar, like the PDF", () => {
  assert.equal(Format.cents(1199.1010503055047), "$1,199.10");
  assert.equal(Format.money(1199.1010503055047), "$1,199");
  assert.equal(Format.cents(Number.NaN), "—");
});

test("the spreadsheet keeps the server's numbers to four decimal places", () => {
  const row = { year: 1, month: "2027-01", label: "", buy: 1234567.123456, rent: 1199.10105, home: 800000, loan: 0, home_equity: 0, buyer_investment: 0,
    owner_cost: 0, rent_cost: 0, owner_contribution: 0, renter_contribution: 0, shared_spending: 0 };
  const line = ResultsPage.exportCsv({ yearly: [row] }).split("\n")[1].split(",");
  assert.equal(line[3], "1234567.1235");
  assert.equal(line[4], "1199.1011");
  assert.ok(Math.abs(Number(line[3]) - row.buy) < 0.0001);
});

test("Compare says which years the comparison covers", async () => {
  const { AssumptionsPage } = await import("../js/pages/AssumptionsPage.mjs");
  assert.equal(AssumptionsPage.periodText("2016", "10"), "Runs from January 2016 to January 2026.");
  assert.equal(AssumptionsPage.periodText("2016", ""), "How long the comparison runs.");
});
