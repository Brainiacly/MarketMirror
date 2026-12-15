import { HttpApi } from "./HttpApi.mjs";
import { Roadmap } from "../data/Roadmap.mjs";
import { MarketSources } from "../data/MarketSources.mjs";

const CITY = "San Diego, CA";
const DATA_START = "2000-01";
const DATA_END = "2025-12";
const MARKET_SERIES = Object.freeze(["home", "rent", "stock", "cpi"]);
const NOT_LOADED = "Not loaded";
const RESULT_FIELDS = Object.freeze([
  "buy", "rent", "owner_cost", "rent_cost", "home", "loan", "home_equity", "equity", "buyer_investment",
  "owner_contribution", "renter_contribution", "buyer_gain", "renter_gain", "stock_return"
]);

export class PrototypeApi {
  static DATA_START = DATA_START;
  static DATA_END = DATA_END;

  #live;

  constructor(live = new HttpApi()) {
    this.#live = live;
  }

  get isPrototype() {
    return true;
  }

  async request(path, body) {
    switch (path) {
      case "/api/health": return this.#live.request(path);
      case "/api/data": return { cities: [CITY], data_start: DATA_START, data_end: DATA_END, maintenance: [] };
      case "/api/defaults": return {};
      case "/api/compare": return PrototypeApi.compare(body);
      case "/api/public/overview": return PrototypeApi.#overview();
      case "/api/problem": return { received: true, prototype: true };
      case "/api/feedback": return { recorded: false, prototype: true };
      default: throw new Error(Roadmap.notReady(`The ${path} service`, 2));
    }
  }

  async download() {
    throw new Error(Roadmap.notReady("Saving the report as a PDF", 3));
  }

  static months(start, count) {
    const [year, month] = start.split("-").map(Number);
    return Array.from({ length: count }, (_, index) => {
      const total = (month - 1) + index;
      return `${year + Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
    });
  }

  static startOf(body) {
    return `${body.year}-${String(body.start_month || 1).padStart(2, "0")}`;
  }

  static coverage(body) {
    const start = PrototypeApi.startOf(body);
    const end = PrototypeApi.months(start, body.duration_months || body.years * 12).at(-1);
    if (start >= DATA_START && end <= DATA_END) return null;
    return { coverage_limited: true, data_start: DATA_START, data_end: DATA_END, needed_from: start, needed_through: end };
  }

  static compare(body) {
    return PrototypeApi.coverage(body) || PrototypeApi.emptyResult(body);
  }

  static #emptyRow(month) {
    const row = Object.fromEntries(RESULT_FIELDS.map((field) => [field, null]));
    const provenance = Object.fromEntries(MARKET_SERIES.map((series) => [series, { value: null, classification: NOT_LOADED }]));
    return { month, ...row, month_data_type: NOT_LOADED, market_provenance: provenance };
  }

  static defaultBody(overrides = {}) {
    return { city: CITY, year: 2016, start_month: 1, duration_months: 120, years: 10, cash: 80000, loan: "conventional", term: 30, price_tier: "middle", ...overrides };
  }

  static emptyResult(body = PrototypeApi.defaultBody()) {
    const start = PrototypeApi.startOf(body);
    const months = PrototypeApi.months(start, body.duration_months || body.years * 12);
    const monthly = months.map((month) => PrototypeApi.#emptyRow(month));
    const yearly = monthly.filter((_, index) => (index + 1) % 12 === 0).map((row, index) => ({ ...row, year: index + 1, label: NOT_LOADED }));
    return {
      prototype: true,
      scenario: { ...body },
      comparison_start: start,
      data_through: months.at(-1),
      summary: "Which path ends ahead, and by how much, will appear here.",
      final: { buy: null, rent: null, home: null, loan: null },
      mortgage_payment: null,
      closing_cost: null,
      down_payment: null,
      interest: null,
      warnings: [],
      coverage_counts: {},
      defaults: {},
      monthly,
      yearly,
      forecast_ranges: [],
      sources: [],
      notice: "Market data and calculated values are connected in Week 2."
    };
  }

  static preview() {
    return { ...PrototypeApi.emptyResult(PrototypeApi.defaultBody()), id: "preview", number: 1 };
  }

  static #overview() {
    return {
      updated: null,
      maintenance: [],
      model: null,
      sources: MarketSources.SERIES.map((series) => ({ ...series, latest: null, downloaded: null }))
    };
  }
}
