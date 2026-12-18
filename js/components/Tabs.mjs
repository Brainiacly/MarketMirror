export class Tabs {
  #document;
  #buttons;
  #onShow;

  constructor(document, list, { onShow = () => {} } = {}) {
    this.#document = document;
    this.#buttons = [...list.querySelectorAll("[role=tab]")];
    this.#onShow = onShow;
  }

  start(hash = "") {
    if (!this.#buttons.length) return this;
    this.#buttons.forEach((button, index) => {
      button.addEventListener("click", () => this.#show(button));
      button.addEventListener("keydown", (event) => {
        const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
        if (!step) return;
        event.preventDefault();
        this.#show(this.#buttons[(index + step + this.#buttons.length) % this.#buttons.length], true);
      });
    });
    const wanted = this.#buttons.find((button) => `#${button.getAttribute("aria-controls")}` === hash) || this.#buttons[0];
    this.#show(wanted);
    return this;
  }

  select(panelId) {
    const button = this.#buttons.find((item) => item.getAttribute("aria-controls") === panelId);
    if (button) this.#show(button);
  }

  #show(button, focus = false) {
    for (const item of this.#buttons) {
      const on = item === button;
      item.setAttribute("aria-selected", String(on));
      item.tabIndex = on ? 0 : -1;
      this.#document.getElementById(item.getAttribute("aria-controls")).hidden = !on;
    }
    if (focus) button.focus?.();
    this.#onShow(button.getAttribute("aria-controls"));
  }
}
