/* /js/components/Controls.mjs — easier controls built on top of the plain form fields.
   The original <select> or number box stays the single source of truth (the page logic reads and writes it as before);
   these controls only mirror it. Choices with a few options become a row of buttons; percentages get a slider beside
   the number box, so a value can be dragged or typed exactly. Typed values outside the slider's range are still allowed. */
// Read lazily so the module also loads where there is no DOM (the Node tests).
const native = (name) => { const proto = globalThis[name]?.prototype; return proto ? Object.getOwnPropertyDescriptor(proto, "value") : { get() { return this._v ?? ""; }, set(v) { this._v = String(v); } }; };
const SELECT_VALUE = native("HTMLSelectElement");
const INPUT_VALUE = native("HTMLInputElement");

function watchValue(element, descriptor, onSet) {
  // Page code sets .value directly (restoring a draft, filling defaults); keep the mirror in step with it.
  Object.defineProperty(element, "value", {
    configurable: true,
    get() { return descriptor.get.call(this); },
    set(v) { descriptor.set.call(this, v); onSet(); }
  });
}

export const Controls = Object.freeze({
  /** A row of buttons for a short <select> (loan term, loan type, price level). */
  choices(select, format = (option) => option.textContent) {
    if (!select || !select.ownerDocument || select.dataset.enhanced || typeof MutationObserver === "undefined") return null;
    const doc = select.ownerDocument;
    const row = doc.createElement("div");
    row.className = "choice-row";
    row.setAttribute("role", "radiogroup");
    const label = select.id && doc.querySelector(`label[for="${select.id}"]`);
    if (label) { label.id ||= `${select.id}-label`; row.setAttribute("aria-labelledby", label.id); }
    const sync = () => {
      for (const button of row.children) {
        const on = button.dataset.value === SELECT_VALUE.get.call(select);
        button.setAttribute("aria-checked", String(on));
        button.tabIndex = on ? 0 : -1;
      }
    };
    const build = () => {
      row.replaceChildren(...[...select.options].map((option) => {
        const button = doc.createElement("button");
        button.type = "button";
        button.setAttribute("role", "radio");
        button.dataset.value = option.value;
        button.textContent = format(option);
        // Short labels keep every button the same size; the full name is still read out and shown on hover.
        if (button.textContent !== option.textContent) { button.title = option.textContent; button.setAttribute("aria-label", option.textContent); }
        button.disabled = option.disabled || select.disabled;
        return button;
      }));
      sync();
    };
    row.addEventListener("click", (event) => {
      const button = event.target.closest("button[data-value]");
      if (!button || button.disabled) return;
      SELECT_VALUE.set.call(select, button.dataset.value);
      sync();
      select.dispatchEvent(new Event("input", { bubbles: true }));
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    row.addEventListener("keydown", (event) => {
      const keys = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
      if (!(event.key in keys)) return;
      event.preventDefault();
      const buttons = [...row.children].filter((b) => !b.disabled);
      const at = buttons.findIndex((b) => b.getAttribute("aria-checked") === "true");
      const next = buttons[(at + keys[event.key] + buttons.length) % buttons.length];
      next?.click(); next?.focus();
    });
    watchValue(select, SELECT_VALUE, sync);
    select.addEventListener("change", sync);
    new MutationObserver(build).observe(select, { childList: true, subtree: true, attributes: true, attributeFilter: ["disabled"] });
    select.classList.add("enhanced-source");
    select.tabIndex = -1;
    select.setAttribute("aria-hidden", "true");
    select.dataset.enhanced = "choices";
    select.after(row);
    build();
    return row;
  },

  /** A slider beside a number box; dragging types the value, typing moves the slider. */
  slider(input, { min, max, step, unit = "%" }) {
    if (!input || !input.ownerDocument || input.dataset.enhanced || typeof MutationObserver === "undefined") return null;
    const doc = input.ownerDocument;
    const wrap = doc.createElement("div");
    wrap.className = "slider-row";
    const range = doc.createElement("input");
    range.type = "range";
    range.min = String(min); range.max = String(max); range.step = String(step);
    range.setAttribute("aria-label", `${doc.querySelector(`label[for="${input.id}"]`)?.textContent || input.name} slider`);
    const ends = doc.createElement("div");
    ends.className = "slider-ends";
    ends.innerHTML = `<span>${min}${unit}</span><span>${max}${unit}</span>`;
    const sync = () => {
      const v = Number(INPUT_VALUE.get.call(input));
      const shown = INPUT_VALUE.get.call(input) === "" || !Number.isFinite(v) ? (Number(input.placeholder) || min) : v;
      range.value = String(Math.min(max, Math.max(min, shown)));
      range.style.setProperty("--fill", `${((Number(range.value) - min) / (max - min)) * 100}%`);
      wrap.classList.toggle("is-system", INPUT_VALUE.get.call(input) === "");
    };
    range.addEventListener("input", () => {
      INPUT_VALUE.set.call(input, range.value);
      sync();
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    range.addEventListener("change", () => input.dispatchEvent(new Event("change", { bubbles: true })));
    input.addEventListener("input", sync);
    watchValue(input, INPUT_VALUE, sync);
    new MutationObserver(sync).observe(input, { attributes: true, attributeFilter: ["placeholder"] });
    wrap.append(range, ends);
    input.dataset.enhanced = "slider";
    input.after(wrap);
    sync();
    return range;
  }
});
