import { AdminSidebar } from "../../components/AdminSidebar.mjs";
import { Dialog } from "../../components/Dialog.mjs";
import { MessageBox } from "../../components/MessageBox.mjs";
import { Roadmap } from "../../data/Roadmap.mjs";
import { SignInGuard } from "./SignInGuard.mjs";

const CODE = /^\d{6}$/;
const RECOVERY = /^[A-Za-z0-9]{4,6}-?[A-Za-z0-9]{4,6}(-?[A-Za-z0-9]{1,4})?$/;
const PASSWORD_MIN = 15;

export class AdminPage {
  #document;
  #window;
  #guard;

  constructor(document, window) {
    this.#document = document;
    this.#window = window;
    this.#guard = new SignInGuard(AdminPage.#storage(window));
  }

  static #storage(window) {
    try {
      return window.sessionStorage;
    } catch {
      return null;
    }
  }

  static boot() {
    if (typeof document === "undefined") return null;
    return new AdminPage(document, window).start();
  }

  static validCode(value) {
    const text = String(value ?? "").trim();
    return CODE.test(text) || RECOVERY.test(text);
  }

  start() {
    new AdminSidebar(this.#document, this.#window.localStorage).start();
    this.#byId("signinForm")?.addEventListener("submit", (event) => this.#signIn(event));
    this.#byId("codeForm")?.addEventListener("submit", (event) => this.#verify(event));
    this.#byId("setupForm")?.addEventListener("submit", (event) => this.#setup(event));
    this.#document.addEventListener("submit", (event) => this.#action(event, event.target.closest("form[data-week]")));
    this.#document.addEventListener("click", (event) => this.#copy(event, event.target.closest("[data-copy]")));
    return this;
  }

  #byId(id) {
    return this.#document.getElementById(id);
  }

  #go(href) {
    this.#window.location.assign(href);
  }

  #error(id, text) {
    const box = this.#byId(id);
    box.textContent = text;
    box.hidden = !text;
  }

  async #showLocked() {
    this.#byId("lockedText").textContent = `Too many failed attempts. Sign-in is locked for ${this.#guard.minutesLeft()} more ${this.#guard.minutesLeft() === 1 ? "minute" : "minutes"}. Try again after that.`;
    await MessageBox.show(this.#byId("lockedDialog"));
  }

  async #signIn(event) {
    event.preventDefault();
    const form = event.target;
    this.#error("signinError", "");
    if (this.#guard.locked()) {
      await this.#showLocked();
      return;
    }
    const username = form.elements.username.value.trim();
    const password = form.elements.password.value;
    if (!username || !password) {
      this.#error("signinError", "Enter your username and password.");
      return;
    }
    if (password.length < PASSWORD_MIN) {
      const locked = this.#guard.fail();
      form.elements.password.value = "";
      if (locked) {
        await this.#showLocked();
        return;
      }
      this.#error("signinError", `The username or password is incorrect. ${this.#guard.attemptsLeft()} ${this.#guard.attemptsLeft() === 1 ? "attempt" : "attempts"} left before sign-in locks.`);
      return;
    }
    this.#guard.reset();
    this.#go("two-factor.html");
  }

  #verify(event) {
    event.preventDefault();
    const code = event.target.elements.code.value;
    if (!AdminPage.validCode(code)) {
      this.#error("codeError", "Enter the 6-digit code from your authenticator app, or a recovery code.");
      return;
    }
    this.#go("index.html");
  }

  #setup(event) {
    event.preventDefault();
    const form = event.target;
    const problems = [];
    if (form.elements.new.value.length < PASSWORD_MIN) problems.push(`Choose a password of at least ${PASSWORD_MIN} characters.`);
    else if (form.elements.new.value !== form.elements.confirm.value) problems.push("The two passwords do not match.");
    if (!CODE.test(form.elements.code.value.trim())) problems.push("Enter the 6-digit code from your authenticator app.");
    this.#error("setupError", problems.join(" "));
    if (!problems.length) this.#go("index.html");
  }

  async #confirm(source) {
    const dialog = this.#byId("confirmDialog");
    this.#byId("confirmTitle").textContent = source.dataset.confirmTitle || "Confirm action";
    this.#byId("confirmText").textContent = source.dataset.confirm;
    const ok = this.#byId("confirmOk");
    const cancel = this.#byId("confirmCancel");
    ok.textContent = source.dataset.confirmAction || "Continue";
    ok.className = `btn ${source.hasAttribute("data-danger") ? "btn-danger" : "btn-primary"}`;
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

  async #action(event, form) {
    if (!form) return;
    event.preventDefault();
    if (form.dataset.action === "logout") {
      this.#go("signin.html");
      return;
    }
    const submitter = event.submitter?.tagName === "BUTTON" ? event.submitter : form.querySelector("button:not([type=reset])");
    const label = (submitter?.textContent || "This action").trim();
    const asks = submitter?.dataset.confirm ? submitter : form.dataset.confirm ? form : null;
    if (asks && !(await this.#confirm(asks))) {
      this.#show(`“${label}” was cancelled. Nothing changed.`);
      return;
    }
    this.#show(Roadmap.notReady(`“${label}”`, 4));
  }

  #copy(event, button) {
    if (!button) return;
    event.preventDefault();
    this.#show(Roadmap.notReady("“Copy output”", 4));
  }

  #show(text) {
    const content = this.#document.querySelector(".content");
    let status = this.#byId("prototypeStatus");
    if (!status) {
      status = this.#document.createElement("p");
      status.id = "prototypeStatus";
      status.className = "message warn";
      status.setAttribute("role", "status");
      const head = content.querySelector(".page-head, .card.narrow .card-head");
      head ? head.after(status) : content.prepend(status);
    }
    status.textContent = text;
    status.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
  }
}

AdminPage.boot();
