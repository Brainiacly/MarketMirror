import { AdminSidebar } from "../../components/AdminSidebar.mjs";
import { Roadmap } from "../../data/Roadmap.mjs";

export class AdminPage {
  #document;
  #window;

  constructor(document, window) {
    this.#document = document;
    this.#window = window;
  }

  static boot() {
    if (typeof document === "undefined") return null;
    return new AdminPage(document, window).start();
  }

  start() {
    new AdminSidebar(this.#document, this.#window.localStorage).start();
    this.#document.addEventListener("submit", (event) => this.#pending(event, event.target.closest("form[data-week]")), true);
    this.#document.addEventListener("click", (event) => this.#pending(event, event.target.closest("[data-copy]")));
    return this;
  }

  #pending(event, source) {
    if (!source) return;
    event.preventDefault();
    event.stopPropagation();
    const button = source.matches("button") ? source : source.querySelector("button");
    const action = (button?.textContent || "This action").trim();
    this.#show(Roadmap.notReady(`“${action}”`, 4));
  }

  #show(text) {
    const content = this.#document.querySelector(".content");
    let status = this.#document.getElementById("prototypeStatus");
    if (!status) {
      status = this.#document.createElement("p");
      status.id = "prototypeStatus";
      status.className = "message warn";
      status.setAttribute("role", "status");
      const head = content.querySelector(".page-head, .card.narrow .card-head");
      head ? head.after(status) : content.prepend(status);
    }
    status.textContent = text;
    status.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
}

AdminPage.boot();
