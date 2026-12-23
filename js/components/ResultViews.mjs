import { Html } from "../core/Html.mjs";
import { Format } from "../core/Format.mjs";

const LOANS = Object.freeze({ conventional: "Conventional", fha: "FHA", va: "VA" });
const ASSUMPTION_ROWS = Object.freeze([
  ["Home price", "home", (v) => Format.money(v)],
  ["Mortgage rate", "rate", (v) => `${(v * (v < 1 ? 100 : 1)).toFixed(2)}%`],
  ["Monthly rent", "rent", (v) => Format.money(v)],
  ["Closing costs", "closing", (v) => Format.percent(v)],
  ["Selling costs", "selling", (v) => Format.percent(v)],
  ["Property tax (yearly)", "tax", (v) => Format.percent(v)],
  ["Upkeep (yearly)", "maintenance", (v) => Format.percent(v)],
  ["Home insurance (yearly)", "insurance", (v) => Format.money(v)],
  ["Renters insurance (yearly)", "renter_insurance", (v) => Format.money(v)]
]);
const OVERRIDES = Object.freeze({ home: "price_override", rent: "rent_override", rate: "rate_override" });

export class ResultViews {
  static LOANS = LOANS;

  static levelName(tier) {
    return tier === "all" ? "all three price levels (middle shown)" : `${tier || "middle"} price level`;
  }

  static SOURCES = Object.freeze({
    home: "Zillow Home Value Index (middle price level)",
    home_lower: "Zillow Home Value Index (lower price level)",
    home_upper: "Zillow Home Value Index (upper price level)",
    rent: "Zillow Observed Rent Index",
    rate30: "Freddie Mac 30-year mortgage rate (FRED)",
    rate15: "Freddie Mac 15-year mortgage rate (FRED)",
    treasury_long: "Long-term Treasury rate (Shiller data)",
    cpi: "Consumer Price Index, U.S. Bureau of Labor Statistics (FRED)",
    stock: "Stock market total returns, Robert Shiller (Yale)",
    fhfa: "FHFA House Price Index (earlier home values)"
  });

  static EXPLANATION = "Both paths start with the same cash and spend the same amount each month. Whichever path costs less invests the difference. "
    + "This is a hypothetical outcome under the assumptions shown, not a recommendation. Dollar amounts are nominal.";

  static #difference(a, b) {
    return Number.isFinite(a) && Number.isFinite(b) ? a - b : NaN;
  }

  static #last(result) {
    return (result.monthly?.length ? result.monthly : result.yearly).at(-1);
  }

  static context(result) {
    const s = result.scenario;
    return `${s.city} · ${Format.monthName(result.comparison_start)} to ${Format.monthName(result.data_through)} · ${Format.money(s.cash)} available cash · `
      + `${LOANS[s.loan] ?? s.loan} ${s.term}-year loan · ${ResultViews.levelName(s.price_tier)}`;
  }

  static outcome(result) {
    const { buy, rent } = result.final;
    if (!Number.isFinite(buy) || !Number.isFinite(rent)) return "Which path ended ahead";
    if (buy === rent) return "Both paths ended even";
    return `${buy > rent ? "Buying" : "Renting and investing"} ended ahead`;
  }

  static metrics(result) {
    const end = ResultViews.#last(result);
    const equity = end.equity ?? ResultViews.#difference(result.final.home, result.final.loan);
    const invested = end.buyer_investment ?? Math.max(0, ResultViews.#difference(result.final.buy, equity));
    const gap = Math.abs(ResultViews.#difference(result.final.buy, result.final.rent));
    return `<div class="metric buy"><span class="label">Buying: ending wealth</span><span class="value">${Format.money(result.final.buy)}</span>`
      + `<span class="detail">Home equity after selling costs ${Format.money(equity)} + investments ${Format.money(invested)}</span></div>`
      + `<div class="metric rent"><span class="label">Renting and investing: ending wealth</span><span class="value">${Format.money(result.final.rent)}</span>`
      + '<span class="detail">Investment portfolio</span></div>'
      + `<div class="metric"><span class="label">Difference</span><span class="value">${Format.money(gap)}</span>`
      + `<span class="detail">${ResultViews.outcome(result)}</span></div>`;
  }

  /** The monthly picture: what each path cost per month, what was invested, and money put in versus growth. */
  static picture(result) {
    const p = result.monthly_picture;
    if (!p) return "";
    const m = Format.money;
    const yearly = p.budget_growth === null || p.budget_growth === undefined ? "increasing with inflation" : p.budget_growth === 0 ? "fixed" : `increasing ${p.budget_growth}% a year`;
    const lead = p.budget
      ? `Monthly budget: ${m(p.budget)}, ${yearly}${p.budget_growth !== 0 && p.last_budget ? ` (${m(p.last_budget)} in the final month)` : ""}. Housing is paid first; the remainder is invested.`
      : "Both paths spend the same amount each month; the less expensive path invests the difference. Most of the ending wealth comes from these monthly amounts.";
    const short = p.budget && (p.short_months_buyer || p.short_months_renter)
      ? ` Housing exceeded the budget in ${p.short_months_buyer} months when buying and ${p.short_months_renter} months when renting.` : "";
    const split = (start, added, growth) => {
      const total = Math.abs(start) + Math.abs(added) + Math.abs(growth) || 1;
      const pct = (v) => `${Math.max(0, (Math.abs(v) / total) * 100).toFixed(1)}%`;
      return `<div class="money-split" role="img" aria-label="Starting money ${m(start)}, money added ${m(added)}, market growth ${m(growth)}">`
        + `<span class="ms-start" style="width:${pct(start)}"></span><span class="ms-added" style="width:${pct(added)}"></span><span class="ms-growth" style="width:${pct(growth)}"></span></div>`
        + `<p class="note">Starting ${m(start)} · Added ${m(added)} · Growth ${m(growth)}</p>`;
    };
    return `<section class="picture" aria-labelledby="pictureHeading"><h3 id="pictureHeading">Monthly breakdown <button type="button" class="icon-btn" data-term="monthly-breakdown" aria-label="About the monthly breakdown">i</button></h3><p class="note">${Html.escape(lead + short)}</p>`
      + '<div class="picture-grid">'
      + `<div class="pic buy"><span class="label">Buying</span><span class="row"><span>Average housing cost</span><strong>${m(p.average_owner_cost)}/mo</strong></span>`
      + `<span class="row"><span>First → final month</span><strong>${m(p.first_owner_cost)} → ${m(p.last_owner_cost)}</strong></span>`
      + `<span class="row"><span>Average invested</span><strong>${m(p.average_owner_invested)}/mo</strong></span>${split(p.buyer_start, p.buyer_added, p.buyer_growth)}</div>`
      + `<div class="pic rent"><span class="label">Renting and investing</span><span class="row"><span>Average housing cost</span><strong>${m(p.average_rent_cost)}/mo</strong></span>`
      + `<span class="row"><span>First → final month</span><strong>${m(p.first_rent_cost)} → ${m(p.last_rent_cost)}</strong></span>`
      + `<span class="row"><span>Average invested</span><strong>${m(p.average_renter_invested)}/mo</strong></span>${split(p.renter_start, p.renter_added, p.renter_growth)}</div>`
      + '</div><p class="note picture-key"><span class="ms-key ms-start"></span> Starting amount <span class="ms-key ms-added"></span> Added monthly <span class="ms-key ms-growth"></span> Market growth</p></section>';
  }

  static notices(result) {
    const counts = result.coverage_counts || {};
    const out = (result.warnings || []).map((warning) => `<div class="message warn" role="note">${Html.escape(warning)}</div>`);
    if (counts.Estimated || counts.Forecast) {
      const parts = [];
      if (counts.Estimated) parts.push(`${counts.Estimated} month${counts.Estimated === 1 ? "" : "s"} use estimated historical values`);
      if (counts.Forecast) parts.push(`${counts.Forecast} month${counts.Forecast === 1 ? "" : "s"} use forecasts`);
      out.push(`<div class="message warn" role="note">This comparison includes estimates or forecasts: ${Html.escape(parts.join(" and "))}. They are labeled in the graphs and tables, and the further a month is from the market data, the less reliable it is. <a href="learn.html#labels">What do the labels mean?</a></div>`);
    }
    return out.join("");
  }

  static sideBySide(first, second, names = ["First run", "Second run"]) {
    const row = (label, get) => [label, get(first), get(second)];
    return Html.table("Two runs side by side", [{ title: "Item" }, { title: names[0] }, { title: names[1] }], [
      row("Period", (r) => `${Format.monthName(r.comparison_start)} to ${Format.monthName(r.data_through)}`),
      row("Available cash", (r) => Format.money(r.scenario.cash)),
      row("Loan", (r) => `${LOANS[r.scenario.loan] ?? r.scenario.loan} ${r.scenario.term}-year`),
      row("Home price level", (r) => (r.scenario.price_tier === "all" ? "All three (middle shown)" : r.scenario.price_tier || "middle")),
      row("Years in the home", (r) => (r.scenario.years_in_home ? Format.plural(r.scenario.years_in_home, "year") : "Whole period")),
      row("Monthly budget", (r) => (r.scenario.monthly_budget ? `${Format.money(r.scenario.monthly_budget)} a month, ${r.scenario.budget_growth === undefined || r.scenario.budget_growth === null ? "rising with inflation" : r.scenario.budget_growth === 0 ? "same every year" : `${r.scenario.budget_growth}% a year`}` : "Same spending on both paths")),
      row("Monthly mortgage payment", (r) => Format.money(r.mortgage_payment)),
      row("Average monthly housing cost: buying", (r) => (r.monthly_picture ? Format.money(r.monthly_picture.average_owner_cost) : "—")),
      row("Average monthly rent", (r) => (r.monthly_picture ? Format.money(r.monthly_picture.average_rent_cost) : "—")),
      row("Average invested each month: buying", (r) => (r.monthly_picture ? Format.money(r.monthly_picture.average_owner_invested) : "—")),
      row("Average invested each month: renting", (r) => (r.monthly_picture ? Format.money(r.monthly_picture.average_renter_invested) : "—")),
      row("Renting: money added vs. market growth", (r) => (r.monthly_picture ? `${Format.money(r.monthly_picture.renter_start + r.monthly_picture.renter_added)} put in, ${Format.money(r.monthly_picture.renter_growth)} growth` : "—")),
      row("Buying: ending wealth", (r) => Format.money(r.final.buy)),
      row("Renting and investing: ending wealth", (r) => Format.money(r.final.rent)),
      row("Result", (r) => r.summary)
    ]);
  }

  static costFacts(result) {
    const facts = [
      ["Monthly mortgage payment (principal and interest)", Format.money(result.mortgage_payment)],
      ["Closing costs", Format.money(result.closing_cost)],
      ["Down payment", Format.money(result.down_payment)],
      ["Total mortgage interest", Format.money(result.interest)],
      ["Home value at the end", Format.money(result.final.home)],
      ["Mortgage still owed at the end", Format.money(result.final.loan)]
    ];
    if (result.upfront_fee) facts.splice(3, 0, ["Loan fee added to the loan", Format.money(result.upfront_fee)]);
    return `<dl class="facts">${facts.map(([key, value]) => `<dt>${Html.escape(key)}</dt><dd>${Html.escape(value)}</dd>`).join("")}</dl>`;
  }

  static sourceList(result) {
    const order = Object.keys(ResultViews.SOURCES);
    const items = [...(result.sources || [])]
      .sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key))
      .map((source) => `<li>${Html.escape(ResultViews.SOURCES[source.key] ?? source.key)}, downloaded ${Html.escape(Format.monthName(String(source.retrieved_at).slice(0, 7)))}</li>`);
    return items.length ? `<ul class="plain">${items.join("")}</ul>` : '<p class="note">Data sources are listed once market data is connected.</p>';
  }

  static assumptions(result) {
    const defaults = result.defaults || {};
    const scenario = result.scenario || {};
    return Html.table("Assumptions used", [{ title: "Assumption" }, { title: "Value", num: true }, { title: "Type" }], ASSUMPTION_ROWS.map(([label, key, format]) => {
      const user = scenario[OVERRIDES[key] ?? key];
      const value = user ?? defaults[key];
      return [Html.escape(label), Html.escape(Number.isFinite(value) ? format(value) : "—"), Html.tag(user != null ? "User-entered" : "System value")];
    }), { raw: true });
  }

  static yearlyTable(result) {
    const ahead = (y) => (!Number.isFinite(y.buy) || !Number.isFinite(y.rent) ? "—" : y.buy > y.rent ? "Buying" : y.buy < y.rent ? "Renting" : "Even");
    return Html.table("Value of each path by year", [{ title: "Year" }, { title: "Month ending" }, { title: "Buying", num: true }, { title: "Renting and investing", num: true }, { title: "Ahead" }, { title: "Figures" }],
      result.yearly.map((y) => [Html.escape(y.year), Html.escape(Format.monthName(y.month)), Format.money(y.buy), Format.money(y.rent), ahead(y), Html.tag(y.label)]), { raw: true });
  }

  static reportPreview(result) {
    return `<h3>Market Mirror comparison report</h3><p>${Html.escape(ResultViews.context(result))}</p>`
      + `<p class="headline">${Html.escape(result.summary)}</p><div class="metrics">${ResultViews.metrics(result)}</div>${ResultViews.notices(result)}`
      + `<h3>Inputs and assumptions</h3><div class="table-wrap" tabindex="0" role="region" aria-label="Inputs and assumptions">${ResultViews.assumptions(result)}</div>`
      + `<h3>Upfront costs and financing</h3>${ResultViews.costFacts(result)}`
      + `<h3>Value of each path by year</h3><div class="table-wrap" tabindex="0" role="region" aria-label="Value of each path by year">${ResultViews.yearlyTable(result)}</div>`
      + `<h3>Data sources</h3>${ResultViews.sourceList(result)}`
      + `<h3>How to read this report</h3><p>${Html.escape(ResultViews.EXPLANATION)}</p><p class="note">${Html.escape(result.notice)}</p>`
      + '<p class="note">Market Mirror is an educational simulator. It does not provide financial advice and cannot guarantee future results.</p>';
  }
}
