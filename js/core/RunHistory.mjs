import { Format } from "./Format.mjs";
import { ResultViews } from "../components/ResultViews.mjs";

const MAX_RUNS = 2;  // at most two saved results: Run 1 and Run 2 side by side. A third run replaces the oldest; the same inputs again replace that run

export class RunHistory {
  static MAX_RUNS = MAX_RUNS;

  #session;

  constructor(session) {
    this.#session = session;
  }

  get runs() {
    return this.#session.load().runs || [];
  }

  get current() {
    const { runs = [], current } = this.#session.load();
    return runs.find((run) => run.id === current) || runs.at(-1) || null;
  }

  find(id) {
    return this.runs.find((run) => run.id === id) || null;
  }

  static key(run) {
    return JSON.stringify(run?.scenario ?? {});
  }

  add(result, now = Date.now()) {
    const runs = this.runs;
    const same = runs.find((run) => RunHistory.key(run) === RunHistory.key(result));
    const number = same ? same.number : (runs.at(-1)?.number || 0) + 1;
    const run = { ...result, id: `run-${number}-${now}`, number };
    const kept = runs.filter((r) => r !== same);
    this.#session.store({ runs: [...kept, run].slice(-MAX_RUNS), current: run.id });
    return run;
  }

  static TIERS = Object.freeze(["lower", "middle", "upper"]);
  static TIER_NAMES = Object.freeze({ lower: "Lower", middle: "Middle", upper: "Upper" });

  /** The price levels Results shows for a run made for every level: all of them until the visitor narrows the filter. Other runs give an empty list. */
  static tiers(run) {
    if (!run?.levels) return [];
    const have = RunHistory.TIERS.filter((tier) => run.levels[tier]);
    const kept = Array.isArray(run.tiers) ? have.filter((tier) => run.tiers.includes(tier)) : [];
    return kept.length ? kept : have;
  }

  /** One price level of a run, seen as an ordinary run (the first level in the filter unless one is named). Other runs are returned as they are. */
  static shown(run, tier) {
    if (!run?.levels) return run;
    const pick = tier && run.levels[tier] ? tier : RunHistory.tiers(run)[0] || "middle";
    const chosen = run.levels[pick];
    if (!chosen) return run;
    return { ...chosen, id: run.id, number: run.number, levels: run.levels, tiers: run.tiers, level: pick, scenario: { ...chosen.scenario, price_tier: pick } };
  }

  /** Every level the filter shows, each seen as an ordinary run with its tier name. */
  static views(run) {
    const tiers = RunHistory.tiers(run);
    return tiers.length ? tiers.map((tier) => ({ tier, name: RunHistory.TIER_NAMES[tier], run: RunHistory.shown(run, tier) })) : run ? [{ tier: run.scenario?.price_tier || "middle", name: null, run }] : [];
  }

  /** Remember which price levels Results shows, so the report and the data pages show the same ones. */
  setTiers(id, tiers) {
    const runs = this.runs.map((run) => (run.id === id && run.levels ? { ...run, tiers: RunHistory.TIERS.filter((t) => tiers.includes(t) && run.levels[t]) } : run));
    this.#session.store({ runs });
  }

  /** Show a saved run on Results. */
  select(id) {
    if (this.find(id)) this.#session.store({ current: id });
  }

  /* Delete a saved run so it no longer appears in Results or side by side. If it was the one shown, the newest remaining run is shown instead. */
  remove(id) {
    const { current } = this.#session.load();
    const runs = this.runs.filter((run) => run.id !== id);
    this.#session.store({ runs, current: current === id ? runs.at(-1)?.id ?? null : current });
    return runs.length;
  }

  static count(n) {
    return `${n} of ${MAX_RUNS} saved`;
  }

  static label(run) {
    const s = run.scenario;
    return `Run ${run.number}: ${s.year}, ${Format.plural(s.years, "year")}, ${ResultViews.LOANS[s.loan] ?? s.loan} ${s.term}-year, ${Format.money(s.cash)}`;
  }
}
