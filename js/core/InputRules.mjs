// /js/core/InputRules.mjs — the primary comparison inputs, used on the Comparison page.
import { MoneyField } from "./MoneyField.mjs";

export class InputRules {
  static LOAN_NOTES = Object.freeze({
    conventional: "Conventional (Conv.): needs at least 3% down. Mortgage insurance is added with less than 20% down.",
    fha: "Needs at least 3.5% down. Adds an upfront fee and yearly mortgage insurance.",
    va: "For eligible service members and veterans. No down payment is required; a funding fee is added. Eligibility is not checked."
  });

  static TERMS = Object.freeze(["5", "10", "15", "20", "25", "30", "35", "40", "45", "50"]);
  static PUBLISHED = Object.freeze(["15", "30"]);

  static published(term) {
    return InputRules.PUBLISHED.includes(String(term));
  }

  static termLabel(term) {
    return `${term}-year fixed · ${InputRules.published(term) ? "published rate" : "calculated rate"}`;
  }

  static termNote(term) {
    const years = Number(term);
    const calculated = "Its rate is calculated from Freddie Mac's published 15- and 30-year rates.";
    if (years === 30) return "Lower monthly payments; more interest over the life of the loan. Uses Freddie Mac's published 30-year rate.";
    if (years === 15) return "Higher monthly payments; less interest over the life of the loan. Uses Freddie Mac's published 15-year rate.";
    if (years > 30) return `The lowest monthly payments, but far more interest, and the loan may outlast the comparison. Few lenders offer terms this long. ${calculated}`;
    const note = years > 15 ? "Lower monthly payments than 15 years; more interest." : "Higher monthly payments; the least interest.";
    return `${note} ${calculated}`;
  }

  static TIERS = Object.freeze(["lower", "middle", "upper"]);

  /** FR-CALC-05: the least cash for a start year, price level and loan type, from the amounts saved after each verified download.
      With no level chosen every level runs, so the highest minimum applies. A typed home price or closing cost changes the amounts. */
  static minimumFor(table, year, tier, loan, overrides = {}) {
    const row = table?.[String(year)];
    if (!row) return null;
    const options = (tier ? [tier] : InputRules.TIERS).filter((t) => row[t]?.[loan]).map((t) => {
      const r = row[t];
      const downRate = r[loan].down_payment / r.home_price;
      const closingRate = Number.isFinite(overrides.closingRate) ? overrides.closingRate : r.closing_costs / r.home_price;
      const price = overrides.price > 0 ? overrides.price : r.home_price;
      const down = price * downRate;
      const closing = price * closingRate;
      return { tier: t, price, down, closing, total: down + closing, kind: r.price_type, typed: overrides.price > 0 || Number.isFinite(overrides.closingRate) };
    });
    return options.length ? options.reduce((a, b) => (b.total > a.total ? b : a)) : null;
  }

  static minimumText(year, m, allLevels) {
    if (!m) return "";
    const money = (v) => `$${Math.round(v).toLocaleString("en-US")}`;
    const which = allLevels ? ` Upper of the three levels that run.`.replace("Upper", m.tier[0].toUpperCase() + m.tier.slice(1)) : "";
    const kind = m.kind && m.kind !== "Historical" ? ` Uses ${m.kind === "Forecast" ? "a forecast" : "an estimated"} home price for ${year}.` : "";
    const rounding = Math.round(m.total) !== Math.round(m.down) + Math.round(m.closing)
      ? " Displayed amounts are rounded separately; eligibility uses the underlying amounts." : "";
    return `Minimum cash for ${year}: ${money(m.total)} (${money(m.down)} down payment + ${money(m.closing)} closing costs).${rounding}${which}${kind}${m.typed ? " Uses your own home price or closing cost." : ""}`;
  }

  /** One short line for under the cash box; minimumText holds the full working. */
  static minimumShort(year, m) {
    return m ? `Minimum for ${year}: $${Math.round(m.total).toLocaleString("en-US")}` : "";
  }

  /** The separate low-cash warning: more than the margin below closing costs and 20% down on the lowest price level. It never blocks. */
  static lowCashWarning(table, year, cash, margin = 10000, closingRate) {
    const r = table?.[String(year)]?.lower;
    if (!r || !Number.isFinite(cash)) return "";
    const rate = Number.isFinite(closingRate) ? closingRate : r.closing_costs / r.home_price;
    const target = r.home_price * rate + r.home_price * 0.2;
    if (!(cash < target - margin)) return "";
    return `Your cash is $${Math.round(target - cash).toLocaleString("en-US")} below the closing costs and 20% down payment ($${Math.round(target).toLocaleString("en-US")}) `
      + "for the lowest price level. You can still run the comparison; a smaller down payment adds mortgage insurance and borrowing costs.";
  }

  static cashProblem(raw) {
    const text = String(raw ?? "").trim();
    if (text === "") return "Enter your total available cash.";
    const amount = MoneyField.number(text);
    if (!Number.isFinite(amount)) return "Enter a dollar amount, such as 80,000.";
    if (amount <= 0) return "Enter an amount more than $0.";
    return "";
  }

  // Starting years from the first to the last year the API can compare (estimates before the data, forecasts after it).
  static years(data) {
    const first = Number(data.data_start.slice(0, 4));
    const last = Number(data.data_end.slice(0, 4));
    return Array.from({ length: last - first + 1 }, (_, i) => String(first + i));
  }
}
