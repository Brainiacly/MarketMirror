import { Format } from "./Format.mjs";
import { ResultViews } from "../components/ResultViews.mjs";

const MAX_RUNS = 10;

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

  add(result, now = Date.now()) {
    const runs = this.runs;
    const number = (runs.at(-1)?.number || 0) + 1;
    const run = { ...result, id: `run-${number}-${now}`, number };
    this.#session.store({ runs: [...runs, run].slice(-MAX_RUNS), current: run.id });
    return run;
  }

  static label(run) {
    const s = run.scenario;
    return `Run ${run.number}: ${s.year}, ${Format.plural(s.years, "year")}, ${ResultViews.LOANS[s.loan] ?? s.loan} ${s.term}-year, ${Format.money(s.cash)}`;
  }
}
