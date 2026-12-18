// /tests/fake-dom.mjs — a tiny stand-in for the browser DOM: enough for elements found by id,
// text, HTML, attributes, classes and event listeners. Real pages are tested in a browser by the backend suite.
export class FakeElement {
  constructor(id, tag = 'div') {
    this.id = id; this.tagName = tag.toUpperCase(); this.attributes = {}; this.listeners = {}; this.dataset = {};
    this.textContent = ''; this.innerHTML = ''; this.hidden = false; this.disabled = false; this.value = ''; this.className = '';
    const classes = new Set();
    this.classList = {add: c => classes.add(c), remove: c => classes.delete(c), contains: c => classes.has(c), toggle: (c, on) => (on ? classes.add(c) : classes.delete(c))};
    this.elements = {};
  }
  setAttribute(k, v) { this.attributes[k] = String(v); }
  getAttribute(k) { return this.attributes[k] ?? null; }
  removeAttribute(k) { delete this.attributes[k]; }
  addEventListener(name, fn) { (this.listeners[name] ||= []).push(fn); }
  async fire(name, extra = {}) {
    let prevented = false;
    for (const fn of this.listeners[name] || []) await fn({target: this, key: extra.key, preventDefault: () => { prevented = true; }, ...extra});
    return prevented;
  }
  focus() { this.focused = true; }
  scrollIntoView() { this.scrolled = true; }
  querySelectorAll() { return this.children || []; }
  querySelector() { return null; }
  reset() { for (const e of Object.values(this.elements)) e.value = ''; this.wasReset = true; }
}

export function fakeDocument(ids) {
  const els = Object.fromEntries(ids.map(id => [id, new FakeElement(id)]));
  const doc = {
    els, listeners: {},
    getElementById: id => els[id] || null,
    createElement: tag => new FakeElement(undefined, tag),
    querySelectorAll: () => [],
    addEventListener(name, fn) { (this.listeners[name] ||= []).push(fn); },
    body: {insertAdjacentHTML() {}},
  };
  return doc;
}
