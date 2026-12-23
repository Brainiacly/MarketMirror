import { MoneyField } from "./MoneyField.mjs";

const CITY = "San Diego, CA";
const LONGEST_PERIOD = 30;
const INPUTS = Object.freeze({ city: CITY, year: "2016", cash: "80,000", years: "10", loan: "conventional", term: "30" });
const ASSUMPTIONS = Object.freeze({
  price_tier: "", years_in_home: "", price_override: "", rate_override: "", rate_term: "", closing: "", tax: "",
  insurance: "", maintenance: "", rent_override: "", renter_insurance: "", selling: "",
  use_budget: "", monthly_budget: "", budget_inflation: "on", budget_growth: ""
});
const PERCENT = Object.freeze(["closing", "selling", "tax", "maintenance"]);
const MONEY = Object.freeze(["price_override", "rent_override", "insurance", "renter_insurance"]);
const FILLED = Object.freeze({
  price_override: "home", rate_override: "rate", rent_override: "rent", closing: "closing", selling: "selling",
  tax: "tax", maintenance: "maintenance", insurance: "insurance", renter_insurance: "renter_insurance"
});
const OVERRIDES = Object.freeze(Object.keys(FILLED));

export class ScenarioDraft {
  static CITY = CITY;
  static LONGEST_PERIOD = LONGEST_PERIOD;
  static INPUTS = INPUTS;
  static ASSUMPTIONS = ASSUMPTIONS;
  static PERCENT = PERCENT;
  static MONEY = MONEY;
  static FILLED = FILLED;
  static OVERRIDES = OVERRIDES;

  #session;

  constructor(session) {
    this.#session = session;
  }

  get started() {
    return Boolean(this.#session.load().inputs);
  }

  get inputs() {
    return { ...INPUTS, ...(this.#session.load().inputs || {}) };
  }

  get assumptions() {
    return { ...ASSUMPTIONS, ...(this.#session.load().assumptions || {}) };
  }

  get filled() {
    return this.#session.load().filled || {};
  }

  saveInputs(values) {
    this.#session.store({ inputs: { ...this.inputs, ...values } });
  }

  saveAssumptions(values) {
    this.#session.store({ assumptions: { ...this.assumptions, ...values } });
  }

  saveFilled(values) {
    this.#session.store({ filled: values });
  }

  static round(value, digits = 2) {
    return Math.round(value * 10 ** digits) / 10 ** digits;
  }

  /** True only when the box holds a value the visitor typed: a system value shown rounded (3.155% shown as 3.16) is still the system value. */
  static typed(name, raw, system) {
    const text = String(raw ?? "").trim();
    if (text === "") return false;
    if (system === undefined || system === null || system === "") return true;
    const value = ScenarioDraft.numberOf(name, text);
    if (!Number.isFinite(value)) return true;
    const same = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
    const exact = PERCENT.includes(name) ? value / 100 : value;
    if (same(exact, Number(system))) return false;
    const shown = ScenarioDraft.numberOf(name, ScenarioDraft.display(name, Number(system)));
    return !same(MONEY.includes(name) ? Math.round(value) : value, shown);
  }

  /** A typed mortgage rate keeps the loan term it was typed for, so a later change of term can say the rate came along. */
  static rateCarried(assumptions, term) {
    const rate = String(assumptions?.rate_override ?? "").trim();
    const from = String(assumptions?.rate_term ?? "").trim();
    return rate && from && from !== String(term) ? { rate, from: Number(from), to: Number(term) } : null;
  }

  static numberOf(name, raw) {
    return MONEY.includes(name) ? MoneyField.number(raw) : Number(String(raw).trim());
  }

  static display(name, value) {
    if (value === undefined || value === null || value === "") return "";
    if (PERCENT.includes(name)) return String(ScenarioDraft.round(value * 100, 4));
    if (MONEY.includes(name)) return String(Math.round(value));
    return String(ScenarioDraft.round(value, 2));
  }

  payload() {
    const inputs = this.inputs;
    const assumptions = this.assumptions;
    const years = Number(inputs.years);
    const body = {
      city: inputs.city,
      year: Number(inputs.year),
      start_month: 1,
      duration_months: years * 12,
      years,
      cash: MoneyField.number(inputs.cash),
      loan: inputs.loan,
      term: Number(inputs.term),
      price_tier: assumptions.price_tier || "middle"
    };
    if (assumptions.years_in_home) body.years_in_home = Number(assumptions.years_in_home);
    // Optional monthly budget: used only while its box is checked (and not in the Classic view).
    const classic = globalThis.document?.documentElement?.dataset?.view === "classic";
    if (assumptions.use_budget === "on" && !classic) {
      const budget = MoneyField.number(String(assumptions.monthly_budget ?? ""));
      if (Number.isFinite(budget) && budget > 0) {
        body.monthly_budget = budget;
        // Default: rises with actual inflation (no budget_growth sent). Otherwise a set percent a year, or 0 to stay the same.
        if (assumptions.budget_inflation !== "on") {
          // Not with inflation: the visitor's own yearly increase, or the same budget every year when left empty.
          const raw = String(assumptions.budget_growth ?? "").trim();
          const growth = raw === "" ? 0 : Number(raw);
          body.budget_growth = Number.isFinite(growth) ? growth : 0;
        }
      }
    }
    for (const name of OVERRIDES) {
      const raw = String(assumptions[name] ?? "").trim();
      if (raw === "") continue;
      const value = ScenarioDraft.numberOf(name, raw);
      if (!Number.isFinite(value)) continue;
      body[name] = PERCENT.includes(name) ? ScenarioDraft.round(value / 100, 6) : value;
    }
    return body;
  }

  /** Every price level runs when none is chosen and the price is not set by hand; otherwise only the chosen level runs. */
  levels() {
    const tier = this.assumptions.price_tier || "";
    if (tier) return [tier];
    return String(this.assumptions.price_override ?? "").trim() ? ["middle"] : ["middle", "lower", "upper"];
  }
}
