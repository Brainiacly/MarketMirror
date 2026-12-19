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

  static scale(values) {
    const finite = values.filter(Number.isFinite);
    const lo = Math.min(0, ...finite);
    let hi = Math.max(1, ...finite);
    if (lo === hi) hi = lo + 1;
    const pad = (hi - lo) * 0.06;
    return { lo: lo < 0 ? lo - pad : lo, hi: hi + pad };
  }

  static xAt(index, count, box) {
    const plot = box.width - box.left - box.right;
    return box.left + (count <= 1 ? plot / 2 : (index * plot) / (count - 1));
  }

  static indexAt(x, count, box) {
    const plot = box.width - box.left - box.right;
    return Math.max(0, Math.min(count - 1, Math.round(((x - box.left) / plot) * Math.max(1, count - 1))));
  }

  static render({ months, series, kinds = [], range, format = String, title, width, style = "line" }) {
    const box = LineChart.box(width);
    const count = months.length;
    const all = series.flatMap((item) => item.values).concat(range ? [...range.low, ...range.high] : []);
    const empty = !all.some(Number.isFinite);
    const { lo, hi } = LineChart.scale(all);
    const plotHeight = box.height - box.top - box.bottom;
    const y = (value) => box.top + ((hi - value) / (hi - lo)) * plotHeight;
    const x = (index) => LineChart.xAt(index, count, box);
    const point = (index, value) => `${x(index).toFixed(1)},${y(value).toFixed(1)}`;
    const parts = [];

    for (let step = 0; step <= 4; step += 1) {
      const value = lo + ((hi - lo) * step) / 4;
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
      if (style === "bars") LineChart.#drawBars(parts, { series, count, x, y, lo, hi, box });
      else LineChart.#drawSeries(parts, { series, kinds, range, count, x, y, point, box, area: style === "area", lo, hi });
    }

    if (empty) return `<svg viewBox="0 0 ${box.width} ${box.height}" data-width="${box.width}" data-empty="true" role="img" aria-label="${Html.escape(title)}. No values yet.">${parts.join("")}</svg>`;
    parts.push(`<line data-role="cursor" x1="0" y1="${box.top}" x2="0" y2="${box.height - box.bottom}" style="stroke:var(--text)" stroke-width="1.5" visibility="hidden"/>`);
    return `<svg viewBox="0 0 ${box.width} ${box.height}" data-width="${box.width}" role="img" tabindex="0" aria-label="${Html.escape(title)}. Use the left and right arrow keys to read values by month.">${parts.join("")}</svg>`;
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
      parts.push(`<line x1="${fx}" y1="${box.top}" x2="${fx}" y2="${box.height - box.bottom}" stroke="#9aa6b2" stroke-dasharray="3 4"/><text x="${(Number(fx) + 4).toFixed(1)}" y="${box.top + 12}" font-size="11" style="fill:${AXIS}">Forecast</text>`);
    }
    for (const item of series) {
      const solidEnd = firstForecast < 0 ? count - 1 : Math.max(0, firstForecast - 1);
      parts.push(`<polyline data-role="historical" points="${item.values.slice(0, solidEnd + 1).map((value, i) => point(i, value)).join(" ")}" fill="none" stroke="${item.color}" stroke-width="3" stroke-linejoin="round"/>`);
      if (firstForecast >= 0) {
        const dashed = item.values.map((value, i) => [i, value]).filter(([i]) => i >= solidEnd).map(([i, value]) => point(i, value)).join(" ");
        parts.push(`<polyline data-role="forecast" points="${dashed}" fill="none" stroke="${item.color}" stroke-width="3" stroke-dasharray="8 6"/>`);
      }
      kinds.forEach((kind, i) => {
        if (kind !== "Estimated") return;
        const cx = x(i);
        const cy = y(item.values[i]);
        parts.push(`<path data-role="estimated" d="M${cx.toFixed(1)} ${(cy - 5).toFixed(1)}l5 5-5 5-5-5z" style="fill:var(--surface)" stroke="${item.color}" stroke-width="1.6"/>`);
      });
      parts.push(`<text x="${box.width - box.right + 6}" y="${(y(item.values[count - 1]) + 4).toFixed(1)}" font-size="12" font-weight="700" fill="${item.color}">${Html.escape(item.name)}</text>`);
    }
  }

  /** Grouped bars, one group per year (every 12th month and the last month). */
  static #drawBars(parts, { series, count, x, y, lo, hi, box }) {
    const picks = [...new Set([...Array(count).keys()].filter((i) => i % 12 === 11 || i === count - 1))];
    const slot = (box.width - box.left - box.right) / Math.max(1, picks.length);
    const width = Math.max(2, Math.min(28, (slot * 0.8) / series.length));
    const zero = y(Math.max(lo, Math.min(hi, 0)));
    for (const i of picks) {
      series.forEach((item, n) => {
        const v = item.values[i];
        if (!Number.isFinite(v)) return;
        const top = Math.min(y(v), zero), h = Math.max(1, Math.abs(y(v) - zero));
        const left = x(i) - (width * series.length) / 2 + n * width;
        parts.push(`<rect data-role="bar" x="${left.toFixed(1)}" y="${top.toFixed(1)}" width="${(width - 1).toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="${item.color}"/>`);
      });
    }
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

  static legend(items, { forecast = false, estimated = false } = {}) {
    const line = (color, dash) => `<svg viewBox="0 0 30 14" aria-hidden="true"><line x1="1" y1="7" x2="29" y2="7" stroke="${color}" stroke-width="3"${dash ? ' stroke-dasharray="6 4"' : ""}/></svg>`;
    const out = items.map((item) => `<li>${line(item.color)}${Html.escape(item.name)}</li>`);
    if (forecast) out.push(`<li>${line(AXIS, true)}Forecast (dashed, shaded range)</li>`);
    if (estimated) out.push(`<li><svg viewBox="0 0 30 14" aria-hidden="true"><path d="M15 2l5 5-5 5-5-5z" style="fill:var(--surface);stroke:${AXIS}" stroke-width="1.6"/></svg>Estimated value</li>`);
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
