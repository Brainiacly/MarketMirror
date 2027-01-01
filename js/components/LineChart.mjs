import { Html } from "../core/Html.mjs";
import { Format } from "../core/Format.mjs";

const AXIS = "var(--muted)";
const GRID = "var(--line)";

export class LineChart {
  static box(width = 720) {
    const w = Math.max(340, Math.min(720, Math.round(width)));
    const narrow = w < 520;
    return { width: w, height: narrow ? 260 : 300, left: narrow ? 52 : 70, right: narrow ? 84 : 100, top: 18, bottom: 36 };
  }

  /** Round axis limits and a round step (1, 2, 2.5 or 5 times a power of ten), so the labels read cleanly. */
  static scale(values) {
    const finite = values.filter(Number.isFinite);
    const min = Math.min(0, ...finite);
    let max = Math.max(...finite, min + 1e-9);
    if (max <= min) max = min + 1;
    // Try round steps that give four to seven ticks and keep the one that wastes the least space.
    const power = 10 ** Math.floor(Math.log10((max - min) / 4));
    let best = null;
    for (const p of [power / 10, power, power * 10]) for (const m of [1, 2, 2.5, 5]) {
      const step = Number((m * p).toPrecision(6)), lo = Number((Math.floor(min / step) * step).toPrecision(12)), hi = Number((Math.ceil(max / step) * step).toPrecision(12));
      const ticks = Math.round((hi - lo) / step);
      if (ticks < 4 || ticks > 8) continue;
      const waste = (hi - lo) - (max - min);
      if (!best || waste < best.waste - 1e-9) best = { lo, hi, step, waste };
    }
    if (!best) { const step = (max - min) / 4; best = { lo: min, hi: max, step }; }
    return { lo: best.lo, hi: best.hi, step: best.step };
  }

  static xAt(index, count, box) {
    const plot = box.width - box.left - box.right;
    return box.left + (count <= 1 ? plot / 2 : (index * plot) / (count - 1));
  }

  static indexAt(x, count, box) {
    const plot = box.width - box.left - box.right;
    return Math.max(0, Math.min(count - 1, Math.round(((x - box.left) / plot) * Math.max(1, count - 1))));
  }

  /* gap: { a, b, describe(difference), lowerLeads } shades the space between series a and b in the color of the one that is ahead (the higher one, or the lower one for costs), instead of drawing the difference as its own line. */
  /* A theme color such as "var(--chart-buy)" turned into its current value, because SVG attributes cannot read CSS variables. */
  static color(value) {
    const m = /^var\((--[\w-]+)\)$/.exec(String(value ?? "").trim());
    if (!m) return value;
    try {
      const v = globalThis.getComputedStyle?.(globalThis.document.documentElement).getPropertyValue(m[1]).trim();
      if (v) return v;
    } catch { /* no page */ }
    return LineChart.DAY[m[1]] || "#888";
  }

  /** True when the visitor turned on color-blind charts (the eye switch): lines then carry shape markers and bars and slices a pattern. */
  static safe() {
    try { return globalThis.document?.documentElement?.dataset?.vision === "safe"; } catch { return false; }
  }

  /* One shape per series for color-blind charts: circle, square, triangle, diamond, then around again. */
  static marker(n, cx, cy, color) {
    const x = cx.toFixed(1), y = cy.toFixed(1), shape = n % 4;
    const look = `fill="${color}" stroke="${LineChart.color("var(--surface)") || "#fff"}" stroke-width="1.5"`;
    if (shape === 0) return `<circle data-role="marker" cx="${x}" cy="${y}" r="4.5" ${look}/>`;
    if (shape === 1) return `<rect data-role="marker" x="${(cx - 4.5).toFixed(1)}" y="${(cy - 4.5).toFixed(1)}" width="9" height="9" ${look}/>`;
    if (shape === 2) return `<path data-role="marker" d="M${x} ${(cy - 5.5).toFixed(1)}l5.5 9.5h-11z" ${look}/>`;
    return `<path data-role="marker" d="M${x} ${(cy - 6).toFixed(1)}l6 6-6 6-6-6z" ${look}/>`;
  }

  /* Hatching laid over a bar or slice for color-blind charts: none for the first series, then stripes, dots and crosses. */
  static patterns() {
    const ink = "rgba(255,255,255,.75)";
    return `<defs><pattern id="cvd-1" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="7" stroke="${ink}" stroke-width="2.5"/></pattern>`
      + `<pattern id="cvd-2" width="7" height="7" patternUnits="userSpaceOnUse"><circle cx="3.5" cy="3.5" r="1.6" fill="${ink}"/></pattern>`
      + `<pattern id="cvd-3" width="8" height="8" patternUnits="userSpaceOnUse"><path d="M0 0L8 8M8 0L0 8" stroke="${ink}" stroke-width="1.6"/></pattern>`
      + `<pattern id="cvd-4" width="7" height="7" patternUnits="userSpaceOnUse"><line x1="0" y1="3.5" x2="7" y2="3.5" stroke="${ink}" stroke-width="2.5"/></pattern></defs>`;
  }

  static DAY = Object.freeze({ "--chart-buy": "#1d6fd8", "--chart-buy-light": "#8ab8f3", "--chart-buy-dark": "#1f5fae", "--chart-buy-mid": "#7fb2f0",
    "--chart-buy-pale": "#b9d5f7", "--chart-rent": "#0b7a5a", "--chart-rent-light": "#7fd8b6", "--chart-gold": "#b45309", "--chart-red": "#c0392b",
    "--chart-purple": "#7c3aed", "--chart-axis": "#9aa6b2" });

  static render({ months, series, kinds = [], range, format = String, title, width, style = "line", gap = null }) {
    series = series.map((s) => ({ ...s, color: LineChart.color(s.color) }));
    const box = LineChart.box(width);
    const count = months.length;
    const all = series.flatMap((item) => item.values).concat(range ? [...range.low, ...range.high] : []);
    const empty = !all.some(Number.isFinite);
    const { lo, hi, step: tickStep } = LineChart.scale(all.some(Number.isFinite) ? all : [0, 1]);
    const plotHeight = box.height - box.top - box.bottom;
    const y = (value) => box.top + ((hi - value) / (hi - lo)) * plotHeight;
    const x = (index) => LineChart.xAt(index, count, box);
    const point = (index, value) => `${x(index).toFixed(1)},${y(value).toFixed(1)}`;
    const parts = [];

    for (let n = 0; lo + n * tickStep <= hi + tickStep / 1000; n += 1) {
      const value = Number((lo + n * tickStep).toPrecision(12));
      const yy = y(value).toFixed(1);
      parts.push(`<line x1="${box.left}" y1="${yy}" x2="${box.width - box.right}" y2="${yy}" style="stroke:${GRID}"/>`);
      parts.push(`<text x="${box.left - 8}" y="${(Number(yy) + 4).toFixed(1)}" text-anchor="end" font-size="12" style="fill:${AXIS}">${Html.escape(empty ? "—" : format(value))}</text>`);
    }

    const ticks = [...new Set(count > 2 ? [0, Math.floor((count - 1) / 2), count - 1] : [0, count - 1])];
    for (const index of ticks) {
      const anchor = index === 0 ? "start" : index === count - 1 ? "end" : "middle";
      parts.push(`<text x="${x(index).toFixed(1)}" y="${box.height - 10}" text-anchor="${anchor}" font-size="12" style="fill:${AXIS}">${Html.escape(Format.shortMonth(months[index]))}</text>`);
    }

    if (empty) {
      parts.push(`<text x="${((box.left + box.width - box.right) / 2).toFixed(1)}" y="${(box.top + plotHeight / 2).toFixed(1)}" text-anchor="middle" font-size="14" font-weight="600" style="fill:${AXIS}">Values appear here when the comparison is calculated.</text>`);
      series.forEach((item, index) => {
        parts.push(`<text x="${box.width - box.right + 6}" y="${box.top + 14 + index * 18}" font-size="12" font-weight="700" fill="${item.color}">${Html.escape(item.name)}</text>`);
      });
    } else {
      if (style === "bars") LineChart.#drawBars(parts, { series, kinds, count, x, y, lo, hi, box });
      else {
        if (gap) LineChart.#drawGap(parts, { series, gap, count, x, y });
        LineChart.#drawSeries(parts, { series, kinds, range, count, x, y, point, box, area: style === "area", lo, hi });
        if (gap) LineChart.#gapLabel(parts, { series, gap, count, x, y, box });
      }
    }

    if (empty) return `<svg viewBox="0 0 ${box.width} ${box.height}" data-width="${box.width}" data-empty="true" role="img" aria-label="${Html.escape(title)}. No values yet.">${parts.join("")}</svg>`;
    parts.push(`<line data-role="cursor" x1="0" y1="${box.top}" x2="0" y2="${box.height - box.bottom}" style="stroke:var(--muted)" stroke-opacity=".7" stroke-width="1" stroke-dasharray="3 3" visibility="hidden"/>`);
    const summary = LineChart.summary(months, series, format);
    return `<svg viewBox="0 0 ${box.width} ${box.height}" data-width="${box.width}" role="img" tabindex="0" aria-label="${Html.escape(title)}. ${Html.escape(summary)} Use the left and right arrow keys to read values by month."><title>${Html.escape(summary)}</title>${parts.join("")}</svg>`;
  }

  /** A text summary of the chart (NFR-PLT-04): each line's first and last value, with their months. */
  static summary(months, series, format = String) {
    const lines = series.map((item) => {
      const at = item.values.map((v, i) => [v, i]).filter(([v]) => Number.isFinite(v));
      if (!at.length) return "";
      const [first, last] = [at[0], at.at(-1)];
      return first[1] === last[1] ? `${item.name}: ${format(first[0])} in ${Format.shortMonth(months[first[1]])}.`
        : `${item.name}: ${format(first[0])} in ${Format.shortMonth(months[first[1]])}, ${format(last[0])} in ${Format.shortMonth(months[last[1]])}.`;
    }).filter(Boolean);
    return lines.join(" ");
  }

  /** The space between two lines, filled month by month in the color of the one that is higher. */
  static #drawGap(parts, { series, gap, count, x, y }) {
    const A = series[gap.a], B = series[gap.b];
    for (let i = 0; i + 1 < count; i += 1) {
      const a0 = A.values[i], a1 = A.values[i + 1], b0 = B.values[i], b1 = B.values[i + 1];
      if (![a0, a1, b0, b1].every(Number.isFinite)) continue;
      const aHigher = (a0 + a1) / 2 >= (b0 + b1) / 2;
      const color = aHigher !== Boolean(gap.lowerLeads) ? A.color : B.color;
      parts.push(`<polygon data-role="gap" points="${x(i).toFixed(1)},${y(a0).toFixed(1)} ${x(i + 1).toFixed(1)},${y(a1).toFixed(1)} ${x(i + 1).toFixed(1)},${y(b1).toFixed(1)} ${x(i).toFixed(1)},${y(b0).toFixed(1)}" fill="${color}" fill-opacity=".13" stroke="none"/>`);
    }
  }

  /** A bracket at the last month between the two lines; the gap in words is stated above the legend. */
  static #gapLabel(parts, { series, gap, count, x, y, box }) {
    const i = count - 1, a = series[gap.a].values[i], b = series[gap.b].values[i];
    if (!Number.isFinite(a) || !Number.isFinite(b)) return;
    const xx = x(i) - 10, ya = y(a), yb = y(b), mid = (ya + yb) / 2;
    const color = (a >= b) !== Boolean(gap.lowerLeads) ? series[gap.a].color : series[gap.b].color;
    if (Math.abs(ya - yb) > 14) parts.push(`<path data-role="gap-bracket" d="M${(xx + 5).toFixed(1)} ${ya.toFixed(1)}H${xx.toFixed(1)}V${yb.toFixed(1)}H${(xx + 5).toFixed(1)}" fill="none" stroke="${color}" stroke-width="1.5"/>`);
    parts.push(`<title>${Html.escape(gap.describe(a - b))}</title>`);
  }

  static #drawSeries(parts, { series, kinds, range, count, x, y, point, box, area = false, lo = 0, hi = 1 }) {
    if (area) {
      const base = y(Math.max(lo, Math.min(hi, 0)));
      series.forEach((item, n) => {
        const id = `fill${n}${Math.random().toString(36).slice(2, 7)}`;
        parts.push(`<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${item.color}" stop-opacity=".45"/><stop offset="1" stop-color="${item.color}" stop-opacity=".03"/></linearGradient></defs>`);
        const pts = item.values.map((v, i) => [i, v]).filter(([, v]) => Number.isFinite(v));
        if (pts.length) parts.push(`<polygon data-role="area" points="${x(pts[0][0]).toFixed(1)},${base.toFixed(1)} ${pts.map(([i, v]) => point(i, v)).join(" ")} ${x(pts[pts.length - 1][0]).toFixed(1)},${base.toFixed(1)}" fill="url(#${id})" stroke="none"/>`);
      });
    }
    const firstForecast = kinds.indexOf("Forecast");
    if (range && firstForecast >= 0) {
      const shown = [...Array(count).keys()].filter((i) => i >= firstForecast && Number.isFinite(range.low[i]) && Number.isFinite(range.high[i]));
      if (shown.length) {
        parts.push(`<polygon data-role="range" points="${shown.map((i) => point(i, range.high[i])).join(" ")} ${shown.reverse().map((i) => point(i, range.low[i])).join(" ")}" fill="${series[0].color}" fill-opacity=".14" stroke="none"/>`);
      }
    }
    if (firstForecast >= 0) {
      const fx = x(firstForecast).toFixed(1);
      parts.push(`<line x1="${fx}" y1="${box.top}" x2="${fx}" y2="${box.height - box.bottom}" stroke="${LineChart.color("var(--chart-axis)")}" stroke-dasharray="3 4"/><text x="${(Number(fx) - 4).toFixed(1)}" y="${box.top + 12}" text-anchor="end" font-size="11" style="fill:${AXIS}">Forecast →</text>`);
    }
    // Estimated months are shaded and labeled, with the line dotted over them, the same way on every chart style.
    const runs = [];
    kinds.forEach((kind, i) => {
      if (kind !== "Estimated") return;
      if (runs.length && runs[runs.length - 1][1] === i - 1) runs[runs.length - 1][1] = i; else runs.push([i, i]);
    });
    const longRun = new Set();
    for (const [a, b] of runs) {
      for (let i = a; i <= b; i += 1) longRun.add(i);
      const left = x(a), right = x(Math.min(count - 1, b + 1));
      parts.push(`<rect data-role="estimated-range" x="${left.toFixed(1)}" y="${box.top}" width="${Math.max(6, right - left).toFixed(1)}" height="${box.height - box.top - box.bottom}" fill="url(#est-hatch)"/>`);
      // Label only stretches wide enough to hold the word, and never on top of the Forecast label.
      const fx = firstForecast >= 0 ? x(firstForecast) : Infinity;
      if (right - left >= 70 && (left + 70 < fx - 4 || left > fx + 80)) parts.push(`<text x="${(left + 6).toFixed(1)}" y="${box.top + 12}" font-size="11" style="fill:${AXIS}">Estimated</text>`);
    }
    if (longRun.size) parts.unshift(`<defs><pattern id="est-hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" fill="${LineChart.color("var(--chart-axis)")}" fill-opacity=".08"/><line x1="0" y1="0" x2="0" y2="8" stroke="${LineChart.color("var(--chart-axis)")}" stroke-opacity=".28" stroke-width="2"/></pattern></defs>`);
    for (const item of series) {
      const solidEnd = firstForecast < 0 ? count - 1 : Math.max(0, firstForecast - 1);
      // Solid for real-data months; over a long estimated stretch the line is drawn dotted instead.
      let segment = [];
      const flush = (estimated) => {
        if (segment.length > 1) parts.push(`<polyline data-role="${estimated ? "estimated" : "historical"}" points="${segment.join(" ")}" fill="none" stroke="${item.color}" stroke-width="3" stroke-linejoin="round"${estimated ? ' stroke-dasharray="1 5" stroke-linecap="round"' : ""}/>`);
      };
      let mode = longRun.has(0);
      for (let i = 0; i <= solidEnd; i += 1) {
        const now = longRun.has(i);
        if (now !== mode) { segment.push(point(i, item.values[i])); flush(mode); segment = []; mode = now; }
        if (Number.isFinite(item.values[i])) segment.push(point(i, item.values[i]));
      }
      flush(mode);
      if (firstForecast >= 0) {
        const dashed = item.values.map((value, i) => [i, value]).filter(([i]) => i >= solidEnd).map(([i, value]) => point(i, value)).join(" ");
        parts.push(`<polyline data-role="forecast" points="${dashed}" fill="none" stroke="${item.color}" stroke-width="3" stroke-dasharray="8 6"/>`);
      }
      if (LineChart.safe()) {
        const n = series.indexOf(item), every = Math.max(1, Math.round(count / 9)), offset = Math.round((every * n) / Math.max(1, series.length));
        for (let i = offset; i < count; i += every) if (Number.isFinite(item.values[i])) parts.push(LineChart.marker(n, x(i), y(item.values[i]), item.color));
      }
      kinds.forEach((kind, i) => {
        if (kind !== "Estimated" || longRun.has(i)) return;
        const cx = x(i);
        const cy = y(item.values[i]);
        parts.push(`<path data-role="estimated" d="M${cx.toFixed(1)} ${(cy - 5).toFixed(1)}l5 5-5 5-5-5z" style="fill:var(--surface)" stroke="${item.color}" stroke-width="1.6"/>`);
      });
    }
    // Names at the end of each line, nudged apart so they never overlap.
    const labels = series.map((item) => ({ item, y: y(item.values[count - 1]) + 4 })).filter((l) => Number.isFinite(l.y)).sort((a, b) => a.y - b.y);
    for (let i = 1; i < labels.length; i += 1) labels[i].y = Math.max(labels[i].y, labels[i - 1].y + 16);
    for (const l of labels) parts.push(`<text x="${box.width - box.right + 6}" y="${l.y.toFixed(1)}" font-size="12" font-weight="700" fill="${l.item.color}">${Html.escape(l.item.name)}</text>`);
  }

  /* Grouped bars, one group per year (the last month of each year). */
  static #drawBars(parts, { series, kinds = [], count, x, y, lo, hi, box }) {
    // One group per year end; the final month replaces the last year end when they are under six months apart.
    const picks = [...Array(count).keys()].filter((i) => i % 12 === 11);
    if (count && picks[picks.length - 1] !== count - 1) {
      if (picks.length && count - 1 - picks[picks.length - 1] < 6) picks[picks.length - 1] = count - 1; else picks.push(count - 1);
    }
    const plot = box.width - box.left - box.right;
    const slot = plot / Math.max(1, picks.length);
    const width = Math.max(3, Math.min(26, (slot * 0.78) / series.length));
    const group = width * series.length;
    const zero = y(Math.max(lo, Math.min(hi, 0)));
    const firstForecast = kinds.indexOf("Forecast");
    if (lo < 0) parts.push(`<line x1="${box.left}" y1="${zero.toFixed(1)}" x2="${box.width - box.right}" y2="${zero.toFixed(1)}" style="stroke:var(--text)" stroke-opacity=".5"/>`);
    // Groups sit in equal slots across the plot so they never overlap, even for a short final year.
    const slotOf = new Map(picks.map((i, k) => [i, k]));
    const center = (i) => box.left + slot * (slotOf.get(i) + 0.5);
    // Estimated years get the same shaded, labeled band as the line chart, behind their bars.
    const estRuns = [];
    picks.forEach((i, k) => {
      if (kinds[i] !== "Estimated" || (firstForecast >= 0 && i >= firstForecast)) return;
      if (estRuns.length && estRuns[estRuns.length - 1][1] === k - 1) estRuns[estRuns.length - 1][1] = k; else estRuns.push([k, k]);
    });
    if (estRuns.length) parts.push(`<defs><pattern id="est-hatch-bars" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" fill="${LineChart.color("var(--chart-axis)")}" fill-opacity=".08"/><line x1="0" y1="0" x2="0" y2="8" stroke="${LineChart.color("var(--chart-axis)")}" stroke-opacity=".28" stroke-width="2"/></pattern></defs>`);
    for (const [a, b] of estRuns) {
      const left = box.left + slot * a, w = slot * (b - a + 1);
      parts.push(`<rect data-role="estimated-range" x="${left.toFixed(1)}" y="${box.top}" width="${w.toFixed(1)}" height="${box.height - box.top - box.bottom}" fill="url(#est-hatch-bars)"/>`);
      if (w >= 70) parts.push(`<text x="${(left + 6).toFixed(1)}" y="${box.top + 12}" font-size="11" style="fill:${AXIS}">Estimated</text>`);
    }
    if (firstForecast >= 0) {
      const at = picks.find((i) => i >= firstForecast);
      if (at !== undefined) {
        const fx = (box.left + slot * slotOf.get(at)).toFixed(1);
        parts.push(`<line x1="${fx}" y1="${box.top}" x2="${fx}" y2="${box.height - box.bottom}" stroke="${LineChart.color("var(--chart-axis)")}" stroke-dasharray="3 4"/><text x="${(Number(fx) - 4).toFixed(1)}" y="${box.top + 12}" text-anchor="end" font-size="11" style="fill:${AXIS}">Forecast →</text>`);
      }
    }
    for (const i of picks) {
      const forecast = firstForecast >= 0 && i >= firstForecast;
      const estimated = kinds[i] === "Estimated";
      series.forEach((item, n) => {
        const v = item.values[i];
        if (!Number.isFinite(v)) return;
        const top = Math.min(y(v), zero), h = Math.max(1, Math.abs(y(v) - zero));
        const left = center(i) - group / 2 + n * width;
        const look = forecast ? ` fill-opacity=".45" stroke="${item.color}" stroke-width="1.5" stroke-dasharray="4 3"` : "";
        parts.push(`<rect data-role="bar" x="${left.toFixed(1)}" y="${top.toFixed(1)}" width="${(width - 2).toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="${item.color}"${look}><title>${Html.escape(item.name)}</title></rect>`);
        if (LineChart.safe() && n % 5) parts.push(`<rect data-role="hatch" x="${left.toFixed(1)}" y="${top.toFixed(1)}" width="${(width - 2).toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="url(#cvd-${n % 5})" pointer-events="none"/>`);
      });
    }
    if (LineChart.safe()) parts.unshift(LineChart.patterns());
    // Names at the right, like the line chart, so each color is labeled.
    series.forEach((item, n) => {
      parts.push(`<text x="${box.width - box.right + 6}" y="${(box.top + 14 + n * 18).toFixed(1)}" font-size="12" font-weight="700" fill="${item.color}">${Html.escape(item.name)}</text>`);
    });
  }

  /* One pie (donut) of the whole, split into its parts. */
  static pie({ title, center, total, slices, format = String, note = "" }) {
    slices = slices.map((s) => ({ ...s, color: LineChart.color(s.color) }));
    const size = 300, r = 108, stroke = 46;
    const shown = slices.filter((s) => Number.isFinite(s.value) && s.value > 0);
    const sum = shown.reduce((t, s) => t + s.value, 0);
    let angle = -Math.PI / 2;
    const arcs = shown.map((s) => {
      const part = s.value / (sum || 1), end = angle + part * Math.PI * 2;
      const p = (a) => `${(size / 2 + r * Math.cos(a)).toFixed(2)},${(size / 2 + r * Math.sin(a)).toFixed(2)}`;
      const d = part >= 0.9999 ? `M${size / 2},${size / 2 - r}a${r},${r} 0 1 1 -0.01 0` : `M${p(angle)}A${r},${r} 0 ${part > 0.5 ? 1 : 0} 1 ${p(end)}`;
      angle = end;
      const n = shown.indexOf(s) % 5;
      const hatch = LineChart.safe() && n ? `<path data-role="hatch" d="${d}" fill="none" stroke="url(#cvd-${n})" stroke-width="${stroke}" pointer-events="none"/>` : "";
      return `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="${stroke}"><title>${Html.escape(s.name)}: ${Html.escape(format(s.value))} (${(part * 100).toFixed(1)}%)</title></path>${hatch}`;
    }).join("");
    const groups = [];
    for (const s of slices) {
      const g = s.group || "";
      if (!groups.length || groups[groups.length - 1].name !== g) groups.push({ name: g, items: [] });
      groups[groups.length - 1].items.push(s);
    }
    const keys = groups.map((g) => `${g.name ? `<li class="pie-group">${Html.escape(g.name)}</li>` : ""}${g.items.map((s) => {
      const drawn = Number.isFinite(s.value) && s.value > 0;
      const n = shown.indexOf(s) % 5;
      return `<li><span class="swatch${LineChart.safe() && n > 0 ? ` cvd-${n}` : ""}" style="background-color:${s.color}"></span><span class="pie-name">${Html.escape(s.name)}</span><strong>${Html.escape(format(s.value))}</strong>`
        + `<span class="pct">${drawn ? `${((s.value / (sum || 1)) * 100).toFixed(1)}%` : "not shown"}</span></li>`;
    }).join("")}`).join("");
    return `<div class="pie-view" data-empty="true"><figure class="donut big"><svg viewBox="0 0 ${size} ${size}" role="img" aria-label="${Html.escape(title)}">${LineChart.safe() ? LineChart.patterns() : ""}${sum ? arcs : `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" style="stroke:var(--line)" stroke-width="${stroke}"/>`}`
      + `<text x="${size / 2}" y="${size / 2 - 8}" text-anchor="middle" font-size="13" style="fill:var(--muted)">${Html.escape(center)}</text>`
      + `<text x="${size / 2}" y="${size / 2 + 18}" text-anchor="middle" font-size="22" font-weight="800" style="fill:var(--text)">${Html.escape(format(total))}</text></svg></figure>`
      + `<div class="pie-key"><h4>${Html.escape(title)}</h4><ul>${keys}</ul>${note ? `<p class="note">${Html.escape(note)}</p>` : ""}</div></div>`;
  }

  /** Donuts: each ring is a list of slices; negative values (money owed) are drawn as their size and named as owed. */
  static donuts(rings, { format = String, title = "Breakdown" } = {}) {
    const size = 260, r = 92, stroke = 34;
    const svgs = rings.map((ring) => {
      const total = ring.slices.reduce((t, s) => t + Math.abs(s.value || 0), 0);
      let angle = -Math.PI / 2;
      const arcs = ring.slices.filter((s) => Math.abs(s.value || 0) > 0).map((s) => {
        const part = Math.abs(s.value) / (total || 1), end = angle + part * Math.PI * 2;
        const large = part > 0.5 ? 1 : 0;
        const p = (a) => `${(size / 2 + r * Math.cos(a)).toFixed(2)},${(size / 2 + r * Math.sin(a)).toFixed(2)}`;
        const d = part >= 0.9999 ? `M${size / 2},${size / 2 - r}a${r},${r} 0 1 1 -0.01 0` : `M${p(angle)}A${r},${r} 0 ${large} 1 ${p(end)}`;
        angle = end;
        return `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="${stroke}"${s.value < 0 ? ' stroke-dasharray="6 3"' : ""}><title>${Html.escape(s.name)}: ${Html.escape(format(s.value))} (${Math.round(part * 100)}%)</title></path>`;
      }).join("");
      const net = ring.slices.reduce((t, s) => t + (s.value || 0), 0);
      const keys = ring.slices.map((s) => `<li><span class="swatch" style="background:${s.color}"></span>${Html.escape(s.name)} <strong>${Html.escape(format(s.value))}</strong> <span class="pct">${total ? Math.round((Math.abs(s.value || 0) / total) * 100) : 0}%</span></li>`).join("");
      return `<figure class="donut"><svg viewBox="0 0 ${size} ${size}" role="img" aria-label="${Html.escape(ring.name)}">${total ? arcs : `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" style="stroke:var(--line)" stroke-width="${stroke}"/>`}`
        + `<text x="${size / 2}" y="${size / 2 - 6}" text-anchor="middle" font-size="13" style="fill:var(--muted)">${Html.escape(ring.center || "Total")}</text>`
        + `<text x="${size / 2}" y="${size / 2 + 18}" text-anchor="middle" font-size="20" font-weight="800" style="fill:var(--text)">${Html.escape(format(ring.total ?? net))}</text></svg>`
        + `<figcaption><strong>${Html.escape(ring.name)}</strong><ul>${keys}</ul></figcaption></figure>`;
    }).join("");
    return `<div class="donuts" data-empty="true" role="group" aria-label="${Html.escape(title)}">${svgs}</div>`;
  }

  static legend(items, { forecast = false, estimated = false, style = "line" } = {}) {
    items = items.map((s) => ({ ...s, color: LineChart.color(s.color) }));
    const line = (color, dash) => `<svg viewBox="0 0 30 14" aria-hidden="true"><line x1="1" y1="7" x2="29" y2="7" stroke="${color}" stroke-width="3"${dash ? ' stroke-dasharray="6 4"' : ""}/></svg>`;
    const bar = (color, look = "") => `<svg viewBox="0 0 30 14" aria-hidden="true"><rect x="8" y="1" width="14" height="12" rx="2" fill="${color}"${look}/></svg>`;
    const bars = style === "bars";
    const out = items.map((item) => `<li>${bars ? bar(item.color) : line(item.color)}${Html.escape(item.name)}</li>`);
    if (forecast) out.push(bars ? `<li>${bar(AXIS, ` fill-opacity=".35" stroke="${AXIS}" stroke-dasharray="3 2"`)}Forecast (pale, dashed outline)</li>` : `<li>${line(AXIS, true)}Forecast (dashed, shaded range)</li>`);
    const hatch = `<svg viewBox="0 0 30 14" aria-hidden="true"><defs><pattern id="lg-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="5" stroke="${LineChart.color("var(--chart-axis)")}" stroke-width="2"/></pattern></defs><rect x="1" y="1" width="28" height="12" fill="url(#lg-hatch)" stroke="${LineChart.color("var(--chart-axis)")}" stroke-opacity=".5"/></svg>`;
    if (estimated) out.push(`<li>${hatch}Estimated: shaded where the source has no published value</li>`);
    return `<ul class="legend">${out.join("")}</ul>`;
  }

  static attachReadout(svg, readout, count, describe) {
    if (!svg || svg.getAttribute?.("data-empty") === "true") return null;
    let index = count - 1;
    const box = LineChart.box(Number(svg.getAttribute?.("data-width")) || 720);
    const cursor = svg.querySelector?.("[data-role=cursor]");
    const show = (next) => {
      index = Math.max(0, Math.min(count - 1, next));
      const x = LineChart.xAt(index, count, box).toFixed(1);
      cursor?.setAttribute("x1", x);
      cursor?.setAttribute("x2", x);
      cursor?.setAttribute("visibility", "visible");
      readout.textContent = describe(index);
    };
    const fromPointer = (event) => {
      const rect = svg.getBoundingClientRect();
      show(LineChart.indexAt(((event.clientX - rect.left) / rect.width) * box.width, count, box));
    };
    svg.addEventListener("pointermove", fromPointer);
    svg.addEventListener("click", fromPointer);
    svg.addEventListener("keydown", (event) => {
      const step = { ArrowRight: 1, ArrowLeft: -1, PageUp: 12, PageDown: -12 }[event.key];
      if (event.key === "Home") show(0);
      else if (event.key === "End") show(count - 1);
      else if (step) show(index + step);
      else return;
      event.preventDefault();
    });
    return show;
  }
}
