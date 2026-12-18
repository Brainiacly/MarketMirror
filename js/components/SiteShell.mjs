import { Dialog } from "./Dialog.mjs";
import { Session } from "../core/Session.mjs";
import { TermLibrary } from "../data/TermLibrary.mjs";

const DIALOGS = `
<dialog id="infoDialog" aria-labelledby="infoTitle"><div class="dialog-body">
<h2 id="infoTitle"></h2><p id="infoText"></p>
<div class="actions"><a class="btn btn-secondary" id="infoLink" href="learn.html">Read more in Learning resources</a><button class="btn btn-primary" type="button" data-close>Close</button></div>
</div></dialog>
<dialog id="aboutDialog" aria-labelledby="aboutTitle"><div class="dialog-body about">
<div class="about-head"><img src="assets/brand.png" alt="" width="56" height="56"><div><h2 id="aboutTitle">About Market Mirror</h2><p class="about-sub">Buy Home vs. Invest Simulator</p></div></div>
<p>Market Mirror compares buying a home with renting and investing the difference, using real market data for home values, rents, mortgage rates and stock returns. Months before the data are estimated and months after it are forecast, and both are labeled. Results are educational estimates, not financial advice.</p>
<h3>Developers</h3>
<ul class="about-team"><li>Jeremy Sherman</li><li>Clint Woods</li><li>Brian Phillips</li></ul>
<p class="about-sub">Created for CSC 687.</p>
<div class="actions"><button class="btn btn-primary" type="button" data-close>Close</button></div>
</div></dialog>
<dialog id="sessionDialog" aria-labelledby="sessionTitle"><div class="dialog-body">
<h2 id="sessionTitle">Your session will end soon</h2>
<p>For your privacy, your inputs and runs are cleared after 45 minutes without activity. Continue to keep them, or clear them now.</p>
<div class="actions"><button class="btn btn-secondary" type="button" id="sessionClear">Clear session</button><button class="btn btn-primary" type="button" id="sessionContinue">Continue session</button></div>
</div></dialog>`;

export class SiteShell {
  #document;
  #window;
  #session;
  #terms;
  #lastActivity = 0;

  constructor(document, window, { session = new Session(window), terms = TermLibrary.standard() } = {}) {
    this.#document = document;
    this.#window = window;
    this.#session = session;
    this.#terms = terms;
  }

  get session() {
    return this.#session;
  }

  #byId(id) {
    return this.#document.getElementById(id);
  }

  start() {
    if (!this.#byId("infoDialog")) this.#document.body.insertAdjacentHTML("beforeend", DIALOGS);
    this.#bindInformation();
    this.#watchSession();
    return this;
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

  #bindInformation() {
    this.#document.addEventListener("click", (event) => {
      const button = event.target.closest?.("[data-term]");
      if (button) {
        event.preventDefault();
        this.showTerm(button.dataset.term);
      }
      const about = event.target.closest?.("[data-about]");
      if (about) {
        event.preventDefault();
        Dialog.open(this.#byId("aboutDialog"));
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
