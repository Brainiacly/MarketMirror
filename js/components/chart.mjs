// /js/components/chart.mjs — line graphs for the results (FR-RES) with the data classifications from the UI design:
// historical values as solid lines, forecasts as dashed lines with a shaded low–high range,
// and estimated months as hollow diamonds. Lines are also labeled by name, so color is never the only cue.
import {esc} from '../core/html.mjs';
import {shortMonth} from '../core/format.mjs';

// Narrow screens get a narrower drawing so the text stays readable instead of shrinking.
export function makeBox(width = 720) {
  const w = Math.max(340, Math.min(720, Math.round(width)));
  const narrow = w < 520;
  return {width: w, height: narrow ? 260 : 300, left: narrow ? 52 : 70, right: narrow ? 84 : 100, top: 18, bottom: 36};
}
export const BOX = makeBox();
const plotWidth = box => box.width - box.left - box.right;
const plotHeight = box => box.height - box.top - box.bottom;

export function scale(values) {
  const finite = values.filter(Number.isFinite);
  let lo = Math.min(0, ...finite), hi = Math.max(1, ...finite);
  if (lo === hi) hi = lo + 1;
  const pad = (hi - lo) * .06;
  return {lo: lo < 0 ? lo - pad : lo, hi: hi + pad};
}

const xAtBox = (i, n, box) =>
  box.left + (n <= 1 ? plotWidth(box) / 2 : i * plotWidth(box) / (n - 1));
export const xAt = (i, n, box = BOX) => xAtBox(i, n, box);
export const indexAt = (x, n, box = BOX) => Math.max(0, Math.min(n - 1, Math.round((x - box.left) / plotWidth(box) * Math.max(1, n - 1))));

// series: [{name, values, color}]; kinds: classification per month; range: {low, high} for the first series.
export function lineChart({months, series, kinds = [], range, format = String, title, width}) {
  // format writes the axis labels; keep them short (see compactMoney).
  const BOX = makeBox(width), n = months.length;
  const xAt = (i, count) => xAtBox(i, count, BOX);
  const all = series.flatMap(s => s.values).concat(range ? [...range.low, ...range.high] : []);
  const {lo, hi} = scale(all);
  const y = v => BOX.top + (hi - v) / (hi - lo) * plotHeight(BOX);
  const pt = (i, v) => `${xAt(i, n).toFixed(1)},${y(v).toFixed(1)}`;
  const firstForecast = kinds.indexOf('Forecast');
  const parts = [];
  // Grid and axis labels.
  for (let k = 0; k <= 4; k++) {
    const v = lo + (hi - lo) * k / 4, yy = y(v).toFixed(1);
    parts.push(`<line x1="${BOX.left}" y1="${yy}" x2="${BOX.width - BOX.right}" y2="${yy}" stroke="#dfe6ee"/>`,
      `<text x="${BOX.left - 8}" y="${(+yy + 4).toFixed(1)}" text-anchor="end" font-size="12" fill="#4f6174">${esc(format(v))}</text>`);
  }
  const ticks = n > 2 ? [0, Math.floor((n - 1) / 2), n - 1] : [0, n - 1];
  for (const i of [...new Set(ticks)]) parts.push(`<text x="${xAt(i, n).toFixed(1)}" y="${BOX.height - 10}" text-anchor="${i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}" font-size="12" fill="#4f6174">${esc(shortMonth(months[i]))}</text>`);
  // Forecast range (shaded) for the first series.
  if (range && firstForecast >= 0) {
    const idx = [...Array(n).keys()].filter(i => i >= firstForecast && Number.isFinite(range.low[i]) && Number.isFinite(range.high[i]));
    if (idx.length) parts.push(`<polygon data-role="range" points="${idx.map(i => pt(i, range.high[i])).join(' ')} ${idx.reverse().map(i => pt(i, range.low[i])).join(' ')}" fill="${series[0].color}" fill-opacity=".14" stroke="none"/>`);
  }
  if (firstForecast >= 0) parts.push(`<line x1="${xAt(firstForecast, n).toFixed(1)}" y1="${BOX.top}" x2="${xAt(firstForecast, n).toFixed(1)}" y2="${BOX.height - BOX.bottom}" stroke="#9aa6b2" stroke-dasharray="3 4"/><text x="${(xAt(firstForecast, n) + 4).toFixed(1)}" y="${BOX.top + 12}" font-size="11" fill="#4f6174">Forecast</text>`);
  for (const s of series) {
    const solidEnd = firstForecast < 0 ? n - 1 : Math.max(0, firstForecast - 1);
    const solid = s.values.slice(0, solidEnd + 1).map((v, i) => pt(i, v)).join(' ');
    parts.push(`<polyline data-role="historical" points="${solid}" fill="none" stroke="${s.color}" stroke-width="3" stroke-linejoin="round"/>`);
    if (firstForecast >= 0) {
      const dashed = s.values.map((v, i) => [i, v]).filter(([i]) => i >= solidEnd).map(([i, v]) => pt(i, v)).join(' ');
      parts.push(`<polyline data-role="forecast" points="${dashed}" fill="none" stroke="${s.color}" stroke-width="3" stroke-dasharray="8 6"/>`);
    }
    kinds.forEach((kind, i) => {
      if (kind !== 'Estimated') return;
      const cx = xAt(i, n), cy = y(s.values[i]);
      parts.push(`<path data-role="estimated" d="M${cx.toFixed(1)} ${(cy - 5).toFixed(1)}l5 5-5 5-5-5z" fill="#fff" stroke="${s.color}" stroke-width="1.6"/>`);
    });
    const last = s.values[n - 1];
    parts.push(`<text x="${BOX.width - BOX.right + 6}" y="${(y(last) + 4).toFixed(1)}" font-size="12" font-weight="700" fill="${s.color}">${esc(s.name)}</text>`);
  }
  parts.push(`<line data-role="cursor" x1="0" y1="${BOX.top}" x2="0" y2="${BOX.height - BOX.bottom}" stroke="#172f49" stroke-width="1.5" visibility="hidden"/>`);
  return `<svg viewBox="0 0 ${BOX.width} ${BOX.height}" data-width="${BOX.width}" role="img" tabindex="0" aria-label="${esc(title)}. Use the left and right arrow keys to read values by month.">${parts.join('')}</svg>`;
}

// Legend that matches the line styles; shown under every graph.
export function legend(items, {forecast = false, estimated = false} = {}) {
  const line = (color, dash) => `<svg viewBox="0 0 30 14" aria-hidden="true"><line x1="1" y1="7" x2="29" y2="7" stroke="${color}" stroke-width="3"${dash ? ' stroke-dasharray="6 4"' : ''}/></svg>`;
  const out = items.map(s => `<li>${line(s.color)}${esc(s.name)}</li>`);
  if (forecast) out.push(`<li>${line('#4f6174', true)}Forecast (dashed, shaded range)</li>`);
  if (estimated) out.push('<li><svg viewBox="0 0 30 14" aria-hidden="true"><path d="M15 2l5 5-5 5-5-5z" fill="#fff" stroke="#4f6174" stroke-width="1.6"/></svg>Estimated value</li>');
  return `<ul class="legend">${out.join('')}</ul>`;
}

// Selecting a point (pointer, touch or arrow keys) shows its date and values in the readout.
export function attachReadout(svg, readout, count, describe) {
  if (!svg) return;
  let index = count - 1;
  const box = makeBox(Number(svg.getAttribute?.('data-width')) || 720);
  const cursor = svg.querySelector?.('[data-role=cursor]');
  const show = i => {
    index = Math.max(0, Math.min(count - 1, i));
    const x = xAt(index, count, box).toFixed(1);
    cursor?.setAttribute('x1', x); cursor?.setAttribute('x2', x); cursor?.setAttribute('visibility', 'visible');
    readout.textContent = describe(index);
  };
  const fromPointer = event => {
    const rect = svg.getBoundingClientRect();
    show(indexAt((event.clientX - rect.left) / rect.width * box.width, count, box));
  };
  svg.addEventListener('pointermove', fromPointer);
  svg.addEventListener('click', fromPointer);
  svg.addEventListener('keydown', event => {
    const step = {ArrowRight: 1, ArrowLeft: -1, PageUp: 12, PageDown: -12}[event.key];
    if (event.key === 'Home') show(0); else if (event.key === 'End') show(count - 1); else if (step) show(index + step); else return;
    event.preventDefault();
  });
  return show;
}
