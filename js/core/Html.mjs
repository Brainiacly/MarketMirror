// /js/core/html.mjs — build escaped HTML strings for the page views.
const ENTITIES = {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'};
export const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ENTITIES[c]);

// A table with a caption, column headers and row headers. Numeric cells are right-aligned.
// columns: [{title, num?}]; rows: arrays of cell HTML (already escaped) or plain values.
export function table(caption, columns, rows, {raw = false} = {}) {
  const cell = v => raw ? v : esc(v);
  const head = columns.map(c => `<th scope="col"${c.num ? ' class="num"' : ''}>${esc(c.title)}</th>`).join('');
  const body = rows.map(r => '<tr>' + r.map((v, i) => i === 0
    ? `<th scope="row">${cell(v)}</th>`
    : `<td${columns[i]?.num ? ' class="num"' : ''}>${cell(v)}</td>`).join('') + '</tr>').join('');
  return `<table><caption class="visually-hidden">${esc(caption)}</caption><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}

export const tag = label => `<span class="tag ${esc(String(label).replace(/\s+/g, '-'))}">${esc(label)}</span>`;
