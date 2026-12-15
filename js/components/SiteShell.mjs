import { Dialog } from "./Dialog.mjs";
import { Session } from "../core/Session.mjs";
import { TermLibrary } from "../data/TermLibrary.mjs";

const DIALOGS = `
<dialog id="infoDialog" aria-labelledby="infoTitle"><div class="dialog-body">
<h2 id="infoTitle"></h2><p id="infoText"></p>
<div class="actions"><a class="btn btn-secondary" id="infoLink" href="learn.html">Read more in Learn</a><button class="btn btn-primary" type="button" data-close>Close</button></div>
</div></dialog>
<dialog id="confirmDialog" aria-labelledby="confirmTitle"><div class="dialog-body">
<h2 id="confirmTitle"></h2><p id="confirmText"></p>
<div class="actions"><button class="btn btn-secondary" type="button" id="confirmCancel">Cancel</button><button class="btn btn-primary" type="button" id="confirmOk">Continue</button></div>
</div></dialog>
<dialog id="sessionDialog" aria-labelledby="sessionTitle"><div class="dialog-body">
<h2 id="sessionTitle">Your session will end soon</h2>
<p>For your privacy, your inputs, results and pinned scenarios are cleared after 45 minutes without activity. Continue to keep them, or clear them now.</p>
<div class="actions"><button class="btn btn-secondary" type="button" id="sessionClear">Clear session</button><button class="btn btn-primary" type="button" id="sessionContinue">Continue session</button></div>
</div></dialog>`;

export class SiteShell {
  #document;
  #window;
  #session;
  #terms;
  #lastActivity = 0;
  #alwaysShowResults;

  constructor(document, window, { session = new Session(window), terms = TermLibrary.standard(), alwaysShowResults = false } = {}) {
    this.#document = document;
    this.#window = window;
    this.#session = session;
    this.#terms = terms;
    this.#alwaysShowResults = alwaysShowResults;
  }

  get session() {
    return this.#session;
  }

  #byId(id) {
    return this.#document.getElementById(id);
  }

  start() {
    if (!this.#byId("infoDialog")) this.#document.body.insertAdjacentHTML("beforeend", DIALOGS);
    this.#bindMenu();
    this.refreshResultsLink();
    this.#bindInformation();
    this.#watchSession();
    return this;
  }

  refreshResultsLink() {
    const hasResult = this.#alwaysShowResults || Boolean(this.#session.load().result);
    for (const link of this.#document.querySelectorAll("[data-results-link]")) link.hidden = !hasResult;
  }

  confirm({ title, message, action = "Continue", danger = false }) {
    const dialog = this.#byId("confirmDialog");
    this.#byId("confirmTitle").textContent = title;
    this.#byId("confirmText").textContent = message;
    const ok = this.#byId("confirmOk");
    const cancel = this.#byId("confirmCancel");
    ok.textContent = action;
    ok.className = `btn ${danger ? "btn-danger" : "btn-primary"}`;
    return new Promise((resolve) => {
      const done = (value) => {
        ok.onclick = cancel.onclick = dialog.oncancel = null;
        Dialog.close(dialog);
        resolve(value);
      };
      ok.onclick = () => done(true);
      cancel.onclick = () => done(false);
      dialog.oncancel = () => done(false);
      Dialog.open(dialog);
    });
  }

  showTerm(id) {
    const term = this.#terms.find(id);
    if (!term) return false;
    this.#byId("infoTitle").textContent = term.title;
    this.#byId("infoText").textContent = term.text;
    this.#byId("infoLink").setAttribute("href", `learn.html#${term.id}`);
    Dialog.open(this.#byId("infoDialog"));
    return true;
  }

  #bindMenu() {
    const menu = this.#byId("menuButton");
    const nav = this.#byId("siteNav");
    menu?.addEventListener("click", () => {
      const opened = menu.getAttribute("aria-expanded") !== "true";
      menu.setAttribute("aria-expanded", String(opened));
      nav.classList.toggle("open", opened);
    });
    this.#document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape" || menu?.getAttribute("aria-expanded") !== "true") return;
      menu.setAttribute("aria-expanded", "false");
      nav.classList.remove("open");
      menu.focus();
    });
  }

  #bindInformation() {
    this.#document.addEventListener("click", (event) => {
      const button = event.target.closest?.("[data-term]");
      if (button) {
        event.preventDefault();
        this.showTerm(button.dataset.term);
      }
      const closer = event.target.closest?.("[data-close]");
      if (closer) Dialog.close(closer.closest("dialog"));
    });
  }

  #watchSession() {
    this.#session.touch();
    const activity = () => {
      if (Date.now() - this.#lastActivity <= 15000) return;
      this.#lastActivity = Date.now();
      if (this.#byId("sessionDialog").open !== true) this.#session.touch();
    };
    for (const name of ["click", "keydown", "input", "pointerdown"]) this.#document.addEventListener(name, activity, { passive: true });
    this.#byId("sessionContinue").addEventListener("click", () => {
      this.#session.touch();
      Dialog.close(this.#byId("sessionDialog"));
    });
    this.#byId("sessionClear").addEventListener("click", () => {
      this.#session.clear();
      Dialog.close(this.#byId("sessionDialog"));
      this.#window.location.assign("index.html");
    });
    this.#window.setInterval(() => this.#checkIdle(), 30000);
  }

  #checkIdle() {
    const state = this.#session.idleState();
    const dialog = this.#byId("sessionDialog");
    if (state === "warning" && !dialog.open) Dialog.open(dialog);
    if (state === "expired") {
      Dialog.close(dialog);
      this.#window.location.assign("index.html?expired=1");
    }
  }
}
