/* /js/pages/ChecksPage.mjs — Data and checks: where every series comes from, and every forecast behind the model's scores, worked out again on the server. */
import { PublicPage } from "../core/PublicPage.mjs";
import { Html } from "../core/Html.mjs";

const esc = (v) => Html.escape(String(v ?? ""));
// Report rounding (Table 10): dollars to the nearest dollar, percentages to one decimal place.
export const fmt = {
  money: (v) => (v === null || v === undefined ? "—" : `$${Math.round(v).toLocaleString("en-US")}`),
  pct: (v) => (v === null || v === undefined ? "—" : `${v.toFixed(1)}%`),
  miss: (v, unit) => (v === null || v === undefined ? "—" : unit === "points" ? `${v.toFixed(1)} pts` : `${v.toFixed(1)}%`),
  month: (m) => {
    if (!m) return "—";
    const [y, mo] = String(m).split("-").map(Number);
    return new Date(Date.UTC(y, mo - 1, 1)).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
  },
};

export function versus(f) {
  if (f.better_by === null || f.better_by === undefined) return "—";
  if (Math.abs(f.better_by) < 0.05) return '<span class="tag">About the same</span>';
  return f.better_by > 0 ? `<span class="tag good">${f.better_by.toFixed(1)}% smaller miss</span>` : `<span class="tag warn">${(-f.better_by).toFixed(1)}% larger miss</span>`;
}

const used = { lstm: "Model", statistical: "Baseline (no change)", none: "Not forecast" };

export function sourcesTable(sources) {
  const rows = sources.map((s) => `<tr><td>${esc(s.name)}<br><span class="note">${esc(s.kind)}</span></td><td>${esc(s.area)}</td>`
    + `<td>${s.url ? `<a href="${esc(s.url)}" rel="noopener">${esc(s.provider)}</a>` : esc(s.provider)}</td>`
    + `<td>${s.months ? `${esc(fmt.month(s.first))} to ${esc(fmt.month(s.latest))}` : "—"}</td><td class="num">${s.months ? Number(s.months).toLocaleString("en-US") : "—"}</td></tr>`).join("");
  return `<div class="table-wrap" role="region" aria-label="Data sources" tabindex="0"><table><caption class="visually-hidden">Data sources</caption>`
    + '<thead><tr><th scope="col">Data</th><th scope="col">Area</th><th scope="col">From</th><th scope="col">Months</th><th scope="col">How many</th></tr></thead>'
    + `<tbody>${rows}</tbody></table></div>`;
}

export function summaryTable(forecasts) {
  const rows = forecasts.map((f) => `<tr><td>${esc(f.name)}</td><td class="num">${f.forecasts}</td><td class="num">${fmt.miss(f.lstm, f.unit)}</td><td class="num">${fmt.miss(f.baseline, f.unit)}</td>`
    + `<td class="num">${fmt.miss(f.limit, f.unit)}</td><td>${versus(f)}</td><td>${f.periods_tested ? `${f.periods_won} of ${f.periods_tested}` : "—"}</td>`
    + `<td>${f.downturn_passed === null || f.downturn_passed === undefined ? "—" : f.downturn_passed ? '<span class="tag good">Passed</span>' : '<span class="tag warn">Missed more</span>'}</td>`
    + `<td>${esc(used[f.method] || f.method)}</td><td>${f.matches ? '<span class="tag good">Matches</span>' : '<span class="tag warn">Different</span>'}</td></tr>`).join("");
  return '<div class="table-wrap" role="region" aria-label="How the forecasts did" tabindex="0"><table><caption class="visually-hidden">How the forecasts did</caption>'
    + '<thead><tr><th scope="col">Forecast</th><th scope="col">Forecasts</th><th scope="col">Model miss</th><th scope="col">Baseline miss</th><th scope="col">Allowed</th>'
    + '<th scope="col">Model vs baseline</th><th scope="col">Earlier periods won</th><th scope="col">Downturn</th><th scope="col">Used</th><th scope="col">Rechecked</th></tr></thead>'
    + `<tbody>${rows}</tbody></table></div>`;
}

export function rowsTable(f) {
  const stock = f.unit === "points";
  const rows = f.rows.map((r) => `<tr><td>${esc(fmt.month(r.forecast_made_after))}</td><td>${esc(fmt.month(r.target_month))}</td>`
    + (stock ? `<td class="num">${fmt.pct(r.actual_value * 100)}</td><td class="num">${fmt.pct(r.lstm_value * 100)}</td><td class="num">${fmt.pct(r.baseline_value * 100)}</td>`
      : `<td class="num">${fmt.money(r.start_value)}</td><td class="num">${fmt.money(r.actual_value)}</td><td class="num">${fmt.money(r.lstm_value)}</td><td class="num">${fmt.money(r.baseline_value)}</td>`)
    + `<td class="num">${fmt.miss(r.lstm_miss, f.unit)}</td><td class="num">${fmt.miss(r.baseline_miss, f.unit)}</td></tr>`).join("");
  const head = stock ? ["Made after", "For", "Real return", "Model guess", "Baseline guess", "Model miss", "Baseline miss"]
    : ["Made after", "For", "Start value", "Real value", "Model guess", "Baseline guess", "Model miss", "Baseline miss"];
  return `<div class="table-wrap" role="region" aria-label="${esc(f.name)}: each forecast" tabindex="0"><table><caption class="visually-hidden">${esc(f.name)}: each forecast</caption>`
    + `<thead><tr>${head.map((h) => `<th scope="col">${h}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table></div>`;
}

export function example(forecasts) {
  const home = forecasts.find((f) => f.key === "home");
  const r = home && home.rows[0];
  if (!r) return "";
  return `<p><strong>One forecast worked out.</strong> After ${esc(fmt.month(r.forecast_made_after))} a middle-priced San Diego home was worth ${fmt.money(r.start_value)}. `
    + `Twelve months later (${esc(fmt.month(r.target_month))}) it was really worth ${fmt.money(r.actual_value)}. The model guessed ${fmt.money(r.lstm_value)}, `
    + `a miss of ${fmt.pct(r.lstm_miss)} of the real value. The baseline guessed no change (${fmt.money(r.baseline_value)}), a miss of ${fmt.pct(r.baseline_miss)}. `
    + `Each score is the average of ${home.rows.length} forecasts like this one.</p>`;
}

export class ChecksPage extends PublicPage {
  async start() {
    const status = this.byId("checksStatus");
    let data;
    try {
      data = await this.api.request("/api/public/status?part=checks");
    } catch (error) {
      status.textContent = `The checks could not be loaded: ${error.message}`;
      status.className = "message warn";
      return;
    }
    this.byId("sourcesTable").innerHTML = sourcesTable(data.sources || []);
    const m = data.model;
    if (!m) {
      status.textContent = "No forecast model is in use yet, so there are no forecasts to check.";
      return;
    }
    const s = m.split || {};
    status.innerHTML = (m.all_match && m.files_unchanged
      ? '<span class="tag good">Rechecked</span> Every score below was worked out again from the model\'s saved files and matches the score saved when it was tested.'
      : '<span class="tag warn">Check</span> Some recomputed numbers differ from the saved scores; the rows marked Different show where.')
      + ` Test months: ${esc(fmt.month((s.holdout || [])[0]))} to ${esc(fmt.month((s.holdout || [])[1]))}. The model never saw these months while it learned.`;
    this.byId("checksSummary").innerHTML = summaryTable(m.forecasts) + example(m.forecasts);
    this.byId("checksDetails").innerHTML = m.forecasts.filter((f) => f.rows.length).map((f) => `<details class="term"><summary>${esc(f.name)}: all ${f.rows.length} forecasts</summary>`
      + `<div class="term-body">${rowsTable(f)}</div></details>`).join("")
      + (m.downturn && m.downturn.first ? `<p class="note">Downturn test: ${esc(fmt.month(m.downturn.first))} to ${esc(fmt.month(m.downturn.last))}, a period when home prices fell. A copy of the model was trained only on earlier months, then judged on whether it missed less than the baseline.</p>` : "");
  }
}

ChecksPage.boot();
