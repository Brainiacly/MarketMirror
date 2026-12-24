const ENTITIES = Object.freeze({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" });

export class Html {
  static escape(value) {
    return String(value ?? "").replace(/[&<>"']/g, (character) => ENTITIES[character]);
  }

  static table(caption, columns, rows, { raw = false } = {}) {
    const cell = (value) => (raw ? value : Html.escape(value));
    const head = columns.map((column) => `<th scope="col"${column.num ? ' class="num"' : ""}>${Html.escape(column.title)}</th>`).join("");
    const body = rows.map((row) => "<tr>" + row.map((value, index) => index === 0
      ? `<th scope="row">${cell(value)}</th>`
      : `<td${columns[index]?.num ? ' class="num"' : ""}>${cell(value)}</td>`).join("") + "</tr>").join("");
    return `<table><caption class="visually-hidden">${Html.escape(caption)}</caption><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
  }

  static tag(label) {
    return `<span class="tag ${Html.escape(String(label).replace(/\s+/g, "-"))}">${Html.escape(label)}</span>`;
  }

  /** A month's data type with the plain word visitors see everywhere: Published, Estimated or Forecast. */
  static kind(kind) {
    const word = Html.KIND_WORDS[kind] || kind;
    return `<span class="tag ${Html.escape(String(kind).replace(/\s+/g, "-"))}">${Html.escape(word)}</span>`;
  }

  static KIND_WORDS = Object.freeze({ Historical: "Published", "User-entered": "You entered it" });
}
