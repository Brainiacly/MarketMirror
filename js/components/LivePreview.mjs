/* /js/components/LivePreview.mjs — beta layout only: a card beside the Compare form that shows, as the fields change,
   what the comparison will test (home price, rent, rate, loan and cash). It reads the form; it never changes it. */
import { Format } from "../core/Format.mjs";
import { Html } from "../core/Html.mjs";

const LOANS = { conventional: "Conventional", fha: "FHA", va: "VA" };

export class LivePreview {
  #doc;
  #box;
  #timer = null;

  constructor(doc) {
    this.#doc = doc;
    this.#box = doc.getElementById("livePreview");
  }

  static number(text) {
    const n = Number(String(text ?? "").replace(/[^0-9.\-]/g, ""));
    return String(text ?? "").trim() === "" || !Number.isFinite(n) ? null : n;
  }

  /** The values the comparison will use, read from the form (system values or the visitor's own). */
  static read(doc) {
    const v = (id) => doc.getElementById(id)?.value ?? "";
    const budgetOn = doc.getElementById("f-use_budget")?.checked;
    return {
      city: v("f-p_city"), year: v("f-p_year"), years: LivePreview.number(v("f-p_years")),
      cash: LivePreview.number(v("f-p_cash")), loan: v("f-p_loan"), term: LivePreview.number(v("f-p_term")),
      price: LivePreview.number(v("f-price_override")), rent: LivePreview.number(v("f-rent_override")),
      rate: LivePreview.number(v("f-rate_override")), budget: budgetOn ? LivePreview.number(v("f-monthly_budget")) : null
    };
  }

  static html(d) {
    const money = (n) => (n === null ? "—" : Format.money(n));
    const row = (label, value) => `<div class="lp-row"><span>${Html.escape(label)}</span><strong>${Html.escape(value)}</strong></div>`;
    const sentence = d.price && d.rent && d.cash
      ? `Buying a ${Format.compactMoney(d.price)} home with ${Format.compactMoney(d.cash)} available, versus renting at ${Format.money(d.rent)} a month and investing what is left.`
      : "Fill in your details to see what will be compared.";
    return `<h2 class="lp-title">What you are testing</h2><p class="lp-lead">${Html.escape(sentence)}</p>`
      + row("Where and when", `${d.city ? d.city.replace(", CA", "") : "—"}, ${d.year || "—"}${d.years ? ` · ${Format.plural(d.years, "year")}` : ""}`)
      + row("Cash available", money(d.cash))
      + row("Home price", money(d.price))
      + row("Monthly rent", money(d.rent))
      + row("Mortgage rate", d.rate === null ? "—" : `${d.rate.toFixed(2)}%`)
      + row("Loan", `${LOANS[d.loan] ?? "—"}${d.term ? `, ${d.term}-year` : ""}`)
      + (d.budget ? row("Monthly budget", money(d.budget)) : "")
      + '<p class="lp-note">These come from market data for your details unless you changed them under Change assumptions.</p>'
      + '<button type="button" class="btn btn-primary lp-run" data-run>Run comparison</button>';
  }

  start() {
    if (!this.#box) return;
    const on = () => this.#doc.documentElement.dataset.layout === "beta" && this.#doc.documentElement.dataset.view !== "classic";
    const draw = () => {
      this.#box.hidden = !on();
      if (this.#box.hidden) return;
      const html = LivePreview.html(LivePreview.read(this.#doc));
      if (this.#box.dataset.last !== html) { this.#box.innerHTML = html; this.#box.dataset.last = html; }
    };
    this.#box.addEventListener("click", (e) => { if (e.target.closest("[data-run]")) this.#doc.getElementById("runComparison")?.click(); });
    this.#doc.addEventListener("input", draw);
    this.#doc.addEventListener("change", draw);
    this.#doc.addEventListener("layoutchange", draw);
    this.#doc.addEventListener("viewchange", draw);
    // System values are filled in by the page after loading, without input events, so check again now and then.
    this.#timer = setInterval(draw, 800);
    draw();
  }
}
