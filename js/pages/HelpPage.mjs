import { PublicPage } from "../core/PublicPage.mjs";
import { Tabs } from "../components/Tabs.mjs";

export class HelpPage extends PublicPage {
  #tabs = null;

  start() {
    this.#tabs = new Tabs(this.document, this.byId("helpTabs")).start(this.window.location.hash);
    this.window.addEventListener("hashchange", () => this.#tabs.select(this.window.location.hash.slice(1)));
    this.byId("problem").addEventListener("submit", (event) => this.#submit(event));
    this.byId("cancelProblem").addEventListener("click", () => {
      this.byId("problem").reset();
      this.#say("");
      this.#tabs.select("howto");
    });
  }

  #say(text, kind) {
    const out = this.byId("problemStatus");
    out.textContent = text;
    out.className = kind ? `message ${kind}` : "status";
  }

  async #submit(event) {
    event.preventDefault();
    const form = this.byId("problem");
    const message = form.elements.message.value.trim();
    if (!message) {
      this.#say("Describe the problem before you submit.", "error");
      form.elements.message.setAttribute("aria-invalid", "true");
      form.elements.message.focus?.();
      return;
    }
    form.elements.message.removeAttribute("aria-invalid");
    this.byId("submitProblem").disabled = true;
    this.#say("Sending your report…");
    try {
      await this.api.request("/api/problem", { category: form.elements.category.value, message });
      form.reset();
      this.#say("Thank you. Your report was received and will be reviewed by the administrator.", "success");
    } catch (error) {
      this.#say(`${error.message} Your description is still here.`, "error");
    } finally {
      this.byId("submitProblem").disabled = false;
    }
  }
}

HelpPage.boot();
