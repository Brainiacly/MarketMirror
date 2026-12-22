import { Format } from "./Format.mjs";
import { ResultViews } from "../components/ResultViews.mjs";

const MAX_RUNS = 5;  // the newest five runs of this session; running the same inputs again replaces that run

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

  /** A run made for every price level, seen as the level chosen on Results (the middle level until one is chosen). Other runs are returned as they are. */
  static shown(run) {
    if (!run?.levels) return run;
    const tier = run.levels[run.level] ? run.level : "middle";
    const chosen = run.levels[tier];
    if (!chosen) return run;
    return { ...chosen, id: run.id, number: run.number, levels: run.levels, level: tier, scenario: { ...chosen.scenario, price_tier: tier } };
  }

  /** Remember which price level Results shows, so the report and the data pages use the same one. */
  setLevel(id, tier) {
    const runs = this.runs.map((run) => (run.id === id && run.levels?.[tier] ? { ...run, level: tier } : run));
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
