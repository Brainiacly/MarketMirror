/* /js/components/ModelCard.mjs — "How the forecast model was made" on Status: the model's design, its training and its test results, with the same kinds of charts the administrators use. */
import { Html } from "../core/Html.mjs";
import { Format } from "../core/Format.mjs";

const fmt = (v, digits = 2) => (Number.isFinite(v) ? Number(v).toLocaleString("en-US", { maximumFractionDigits: digits }) : "—");
const sci = (v) => (Number.isFinite(v) ? (v < 0.001 ? v.toExponential(2) : String(Number(v.toPrecision(3)))) : "—");
const month = (m) => (m ? Format.monthName(m) : "—");
const nextMonth = (m) => { if (!m) return null; const [y, mo] = m.split("-").map(Number); return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, "0")}`; };

export class ModelCard {
  static facts(rows) {
    return `<dl class="model-facts">${rows.map(([k, v, hint]) => `<div><dt>${Html.escape(k)}</dt><dd>${Html.escape(String(v))}${hint ? `<small>${Html.escape(hint)}</small>` : ""}</dd></div>`).join("")}</dl>`;
  }

  /** Inputs → LSTM layers → output layer → five forecasts. */
  static architecture(a) {
    const W = 560, H = 210, box = (x, y, w, h, title, sub, cls) =>
      `<g class="arch ${cls}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10"/><text x="${x + w / 2}" y="${y + h / 2 - 4}" text-anchor="middle" class="t">${Html.escape(title)}</text>`
      + `<text x="${x + w / 2}" y="${y + h / 2 + 14}" text-anchor="middle" class="s">${Html.escape(sub)}</text></g>`;
    const arrow = (x1, x2) => `<line x1="${x1}" y1="105" x2="${x2 - 6}" y2="105" class="arrow"/><polygon points="${x2 - 8},99 ${x2},105 ${x2 - 8},111" class="arrowhead"/>`;
    return `<svg viewBox="0 0 ${W} ${H}" class="model-arch" role="img" aria-label="Model layout: ${a.input_count} inputs, ${a.lookback_months} months of history, ${a.layers} LSTM layer(s) of ${a.hidden} hidden units, ${a.outputs.length} outputs">`
      + box(6, 55, 120, 100, `${a.input_count} inputs`, `${a.lookback_months} months each`, "in")
      + arrow(126, 160)
      + box(160, 40, 150, 130, `${a.layers} LSTM layer${a.layers === 1 ? "" : "s"}`, `${a.hidden} hidden units`, "mid")
      + arrow(310, 344)
      + box(344, 70, 90, 70, "Output", a.output_activation || "linear", "out")
      + arrow(434, 468)
      + box(468, 55, 86, 100, `${a.outputs.length}`, "forecasts", "fc")
      + "</svg>";
  }

  /** Validation loss of each range of epochs (line) and alpha (dashed), with the chosen epoch marked. */
  static training(t) {
    const r = (t.ranges || []).filter((x) => Number.isFinite(x[2]));
    if (r.length < 2) return '<p class="note">No training history recorded.</p>';
    const W = 560, H = 220, L = 46, R = 46, T = 14, B = 30;
    const maxE = r[r.length - 1][1], losses = r.map((x) => x[2]);
    const lo = Math.min(...losses), hi = Math.max(...losses);
    const x = (e) => L + ((e - r[0][0]) / Math.max(1, maxE - r[0][0])) * (W - L - R);
    const y = (v) => T + (1 - (Math.log(v) - Math.log(lo)) / Math.max(1e-9, Math.log(hi) - Math.log(lo))) * (H - T - B);
    const alphas = r.map((q) => q[3]).filter(Number.isFinite);
    const aLo = Math.min(...alphas), aHi = Math.max(...alphas);
    const ya = (v) => T + (1 - (Math.log(v) - Math.log(aLo)) / Math.max(1e-9, Math.log(aHi) - Math.log(aLo) || 1)) * (H - T - B);
    const line = r.map((q, i) => `${i ? "L" : "M"}${x(q[1]).toFixed(1)},${y(q[2]).toFixed(1)}`).join("");
    const aline = r.filter((q) => Number.isFinite(q[3])).map((q, i) => `${i ? "L" : "M"}${x(q[1]).toFixed(1)},${(aHi === aLo ? H / 2 : ya(q[3])).toFixed(1)}`).join("");
    const chosen = Number.isFinite(t.chosen_epoch) ? `<line x1="${x(t.chosen_epoch)}" x2="${x(t.chosen_epoch)}" y1="${T}" y2="${H - B}" class="chosen"/><text x="${x(t.chosen_epoch) + 4}" y="${T + 12}" class="lbl">chosen epoch ${fmt(t.chosen_epoch, 0)}</text>` : "";
    return `<svg viewBox="0 0 ${W} ${H}" class="model-chart" role="img" aria-label="Validation loss fell from ${sci(losses[0])} to a best of ${sci(Math.min(...losses))} over ${fmt(maxE, 0)} epochs">`
      + `<line x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}" class="axis"/>`
      + `<text x="${L}" y="${H - 8}" class="lbl">epoch ${fmt(r[0][0], 0)}</text><text x="${W - R}" y="${H - 8}" text-anchor="end" class="lbl">epoch ${fmt(maxE, 0)}</text>`
      + `<text x="${L - 6}" y="${y(hi) + 4}" text-anchor="end" class="lbl">${sci(hi)}</text><text x="${L - 6}" y="${y(lo) + 4}" text-anchor="end" class="lbl">${sci(lo)}</text>`
      + `<text x="${W - R + 6}" y="${(aHi === aLo ? H / 2 : ya(aHi)) + 4}" class="lbl alpha-l">${sci(aHi)}</text>`
      + chosen + `<path d="${aline}" class="alpha"/><path d="${line}" class="loss"/></svg>`
      + '<p class="note chart-key"><span class="k loss"></span> Error on validation months (log scale, lower is better) <span class="k alpha"></span> Alpha, the learning rate (right scale)</p>';
  }

  /** Average miss of the LSTM and of the simple baseline for each series, with the allowed error marked. */
  static bars(rows, { limitKey = "allowance", labelA = "LSTM", labelB = "Baseline" } = {}) {
    if (!rows.length) return '<p class="note">No results recorded.</p>';
    const missing = rows.filter((r) => !Number.isFinite(r.lstm) && !Number.isFinite(r.baseline));
    rows = rows.filter((r) => Number.isFinite(r.lstm) || Number.isFinite(r.baseline));
    const gap = missing.length ? `<p class="note">Not tested: ${Html.escape(missing.map((r) => r.name).join(", "))} (no real data for that period).</p>` : "";
    const most = Math.max(...rows.flatMap((r) => [r.lstm, r.baseline, r[limitKey]]).filter(Number.isFinite), 1);
    const pct = (v) => `${Math.min(100, (v / most) * 100).toFixed(1)}%`;
    return `<div class="model-bars">${rows.map((r) => {
      const unit = r.unit === "pts" ? " pts" : "%";
      const limit = Number.isFinite(r[limitKey]) ? `<span class="limit" style="left:${pct(r[limitKey])}" title="Allowed: ${fmt(r[limitKey])}${unit}"></span>` : "";
      const used = r.method ? `<span class="used ${r.method}">${r.method === "lstm" ? "LSTM qualified" : r.method === "statistical" ? "Baseline used" : "Not used"}</span>` : "";
      return `<div class="mb-row"><div class="mb-name">${Html.escape(r.name)} ${used}</div><div class="mb-track">`
        + `<span class="bar a" style="width:${pct(r.lstm || 0)}"></span><span class="bar b" style="width:${pct(r.baseline || 0)}"></span>${limit}</div>`
        + `<div class="mb-val">${labelA} ${fmt(r.lstm)}${unit} · ${labelB} ${fmt(r.baseline)}${unit}${Number.isFinite(r[limitKey]) ? ` · allowed ${fmt(r[limitKey])}${unit}` : ""}</div></div>`;
    }).join("")}</div>${gap}<p class="note chart-key"><span class="k a"></span> ${labelA} <span class="k b"></span> ${labelB}${rows.some((r) => Number.isFinite(r[limitKey])) ? ' <span class="k limit"></span> Allowed error' : ""}</p>`;
  }

  /** For each forecast: the test periods passed, how far ahead it was tested, and how often real values landed inside its likely range. */
  static checks(series) {
    const rows = (series || []).filter((s) => s.method && s.method !== "none");
    if (!rows.length) return "";
    const share = (s) => (Number.isFinite(s.range_inside) ? `${Math.round(s.range_inside * 100)}% of ${fmt(s.range_checked, 0)} held-out months inside the likely range (about 90% expected)` : "range not checked");
    const periods = (s) => (Number.isFinite(s.periods_tested) ? `passed ${fmt(s.periods_passed, 0)} of ${fmt(s.periods_tested, 0)} other test periods` : "other test periods not recorded");
    const ahead = (s) => (Number.isFinite(s.tested_months) && s.tested_months > 0 ? `tested ${fmt(s.tested_months, 0)} months ahead; later months are a predictive estimate` : "no horizon passed; every forecast month is a predictive estimate");
    return `<ul class="model-checks">${rows.map((s) => `<li><strong>${Html.escape(s.name)}</strong>: ${Html.escape(periods(s))}; ${Html.escape(ahead(s))}; ${Html.escape(share(s))}.</li>`).join("")}</ul>`;
  }

  static render(model) {
    const d = model?.details;
    if (!d) return '<p>No forecast model is approved yet. Until one is, forecasts use the simple baseline.</p>';
    const a = d.architecture, t = d.training, x = d.testing, data = d.data, rules = x.rules || {};
    const real = Object.entries(data.real_months || {}).map(([k, v]) => `${k} ${fmt(v, 0)}`).join(", ");
    return `<p class="note">Version ${Html.escape(d.version)}, trained ${Html.escape(Format.displayDates(String(d.trained_at || "").slice(0, 10)))} and tested ${Html.escape(Format.displayDates(String(d.tested_at || "").slice(0, 10)))}. `
      + "Everything here is recorded when the model is trained and tested; the weights themselves are not published.</p>"
      + '<div class="model-grid">'
      + `<article class="board-panel"><h3>Design</h3>${ModelCard.architecture(a)}${ModelCard.facts([
        ["Type", a.kind], ["Inputs", `${a.input_count}: ${a.inputs.join(", ")}`], ["History per forecast", `${a.lookback_months} months`],
        ["LSTM layers", a.layers], ["Hidden units per layer", a.hidden], ["Outputs", `${a.outputs.length} forecasts, one per input`],
        ["Output activation", a.output_activation], ["Optimizer", String(a.optimizer || "adam").toUpperCase()],
        ["Learned values", `${fmt(a.weights, 0)} weights and ${fmt(a.biases, 0)} biases`], ["Starting values", a.initialization || "random"]])}</article>`
      + `<article class="board-panel"><h3>Training</h3>${ModelCard.training(t)}${ModelCard.facts([
        ["Data", `${month(data.first_month)} to ${month(data.last_month)}`], ["Learned from", `months through ${month(data.train_through)}`],
        ["Checked against (validation)", `${month(nextMonth(data.train_through))} to ${month(data.validation_through)}, never learned from`],
        ["Real months per series", real], ["Estimated months used to train", data.estimates_used_for_training ? "Yes" : "None: only real data"],
        ["Epochs", `${fmt(t.epochs, 0)} (at least ${fmt(t.minimum_epochs, 0)}, at most ${fmt(t.maximum_epochs, 0)})`],
        ["Chosen epoch", `${fmt(t.chosen_epoch, 0)}: the middle of its best run of ${fmt(t.range_size, 0)} epochs`],
        ["Alpha (learning rate)", `started ${sci(t.alpha_start)}, ended ${sci(t.alpha_end)} (range ${sci(t.alpha_low)} to ${sci(t.alpha_high)})${t.smart_alpha ? "; adjusted automatically" : ""}`],
        ["Why it stopped", t.stop_reason || "—"], ["Training time", t.seconds ? `${fmt(t.seconds / 60, 1)} minutes` : "—"]])}</article>`
      + `<article class="board-panel"><h3>Test on months it never saw</h3><p class="note">${month(x.first)} to ${month(x.last)} (${fmt(x.months, 0)} months). Average miss of each forecast; the baseline keeps home values and rents at their last value and uses the long-run average for stock returns. A series uses the LSTM only if it is within the allowed error and better than the baseline, and the method in use must also pass every earlier test period and, for home values, the housing downturn.</p>`
      + `${ModelCard.bars(x.series)}${ModelCard.checks(x.series)}</article>`
      + `<article class="board-panel"><h3>Housing downturn test</h3><p class="note">${month(x.downturn.first)} to ${month(x.downturn.last)}: a real fall in prices that a copy of the model, retrained from the same start, never saw. The LSTM must not miss by more than the baseline, and the forecast in use must stay within the allowed error here too.</p>`
      + `${ModelCard.bars(x.downturn.series)}</article>`
      + '</div>'
      + ModelCard.facts([["Test rules", `Allowed error ${fmt(rules.limit_home)}% for home values, ${fmt(rules.limit_rent)}% for rent and ${fmt(rules.limit_stock)} points for stock returns, ${fmt(rules.horizon_home || 12, 0)} months ahead, with no tolerance`],
        ["Saved forecasts reproduced", x.forecasts_reproduced ? "Yes" : "No"], ["Checked against current data", x.current_data_check ? "Passed" : "Not passed"],
        ["Result", x.summary || (x.passed ? "Passed" : "Not passed")]]);
  }
}
