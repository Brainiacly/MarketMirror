import { PublicPage } from "../core/PublicPage.mjs";
import { Roadmap } from "../data/Roadmap.mjs";
import { MessageBox } from "../components/MessageBox.mjs";

export class ProblemPage extends PublicPage {
  start() {
    // From Results: the problem is most likely about a calculation.
    if (new URLSearchParams(this.window?.location?.search || "").get("about") === "results") this.byId("problemCategory").value = "calculation";
    this.byId("problem").addEventListener("submit", (event) => this.#submit(event));
  }

  async #submit(event) {
    event.preventDefault();
    const form = this.byId("problem");
    const message = form.elements.message.value.trim();
    if (!message) {
      this.say("problemStatus", "Describe the problem before you submit.", "error");
      form.elements.message.setAttribute("aria-invalid", "true");
      form.elements.message.focus?.();
      return;
    }
    form.elements.message.removeAttribute("aria-invalid");
    this.byId("submitProblem").disabled = true;
    this.say("problemStatus", "Sending your report…", "busy");
    try {
      const reply = await this.api.request("/api/problem", { category: form.elements.category.value, message });
      form.reset();
      this.say("problemStatus", "");
      const note = this.byId("receivedNote");
      note.hidden = !reply.prototype;
      note.textContent = reply.prototype ? Roadmap.notReady("Sending reports to the administrators", 3) : "";
      await MessageBox.show(this.byId("reportReceived"));
      form.elements.message.focus?.();
    } catch (error) {
      this.say("problemStatus", `${error.message} Your description is still here.`, "error");
    } finally {
      this.byId("submitProblem").disabled = false;
    }
  }
}

ProblemPage.boot();
