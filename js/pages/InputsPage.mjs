import { PublicPage } from "../core/PublicPage.mjs";
import { Html } from "../core/Html.mjs";
import { Format } from "../core/Format.mjs";
import { MoneyField } from "../core/MoneyField.mjs";
import { ScenarioDraft } from "../core/ScenarioDraft.mjs";
import { MessageBox } from "../components/MessageBox.mjs";
import { InputRules } from "../core/InputRules.mjs";

const NAMES = Object.freeze(["city", "year", "cash", "years", "loan", "term"]);
const CASH_NOTE = "Include money for closing costs.";

export class InputsPage extends PublicPage {
  static LOAN_NOTES = InputRules.LOAN_NOTES;
  static TERMS = InputRules.TERMS;
  static termNote = InputRules.termNote;

  #draft = null;

  get #form() {
    return this.byId("inputs");
  }

  get #fields() {
    return this.#form.elements;
  }

  static cashProblem = InputRules.cashProblem;

  async start() {
    this.#draft = new ScenarioDraft(this.session);
    MoneyField.attach(this.#fields.cash);
    await this.#loadDates();
    this.#restore();
    this.#form.addEventListener("submit", (event) => this.#continue(event));
    this.#form.addEventListener("change", () => this.#changed());
    this.#form.addEventListener("input", (event) => {
      if (event.target?.name === "cash" && this.#fields.cash.hasAttribute("aria-invalid")) this.#mark([]);
      this.#save();
    });
  }

  #fill(select, values, label) {
    select.innerHTML = values.map((value) => `<option value="${Html.escape(value)}">${Html.escape(label(value))}</option>`).join("");
    select.disabled = values.length === 0;
  }

  async #loadDates() {
    try {
      const data = await this.api.request("/api/data");
      this.#fill(this.#fields.year, InputRules.years(data), String);
      this.#fill(this.#fields.years, Array.from({ length: ScenarioDraft.LONGEST_PERIOD }, (_, i) => String(i + 1)), (v) => Format.plural(Number(v), "year"));
      const from = data.verified_start || data.data_start, to = data.verified_end || data.data_end;
      this.byId("dataRange").textContent = `Market data runs from ${Format.monthName(from)} to ${Format.monthName(to)}. `
        + "Earlier months are estimated from the trend of the data and later months are forecast. The further a month is from the data, the less reliable it is.";
    } catch (error) {
      this.byId("dataRange").textContent = "Dates could not be loaded. Refresh the page to try again.";
      this.say("status", error.message, "error");
    }
  }

  #restore() {
    const inputs = this.#draft.inputs;
    for (const name of NAMES) {
      const field = this.#fields[name];
      if ([...(field.options || [{ value: inputs[name] }])].some((option) => option.value === String(inputs[name]))) field.value = inputs[name];
    }
    MoneyField.refresh(this.#fields.cash);
    this.#notes();
  }

  #values() {
    return Object.fromEntries(NAMES.map((name) => [name, this.#fields[name].value]));
  }

  #save() {
    this.#draft.saveInputs(this.#values());
  }

  #changed() {
    this.#notes();
    this.#save();
  }

  #notes() {
    this.byId("msg-loan").textContent = InputsPage.LOAN_NOTES[this.#fields.loan.value] || "";
    this.byId("msg-term").textContent = InputsPage.termNote(this.#fields.term.value);
  }

  #problems() {
    const problems = [];
    const cash = InputsPage.cashProblem(this.#fields.cash.value);
    if (cash) problems.push({ name: "cash", label: "Total available cash", text: cash });
    if (this.#fields.year.disabled || !this.#fields.year.value) problems.push({ name: "year", label: "Starting year", text: "Choose a starting year." });
    if (this.#fields.years.disabled || !this.#fields.years.value) problems.push({ name: "years", label: "Investment period", text: "Choose an investment period." });
    return problems;
  }

  #mark(problems) {
    for (const name of ["cash", "year", "years"]) {
      const problem = problems.find((item) => item.name === name);
      const note = this.byId(`msg-${name}`);
      if (problem) {
        this.#fields[name].setAttribute("aria-invalid", "true");
        note.textContent = problem.text;
        note.className = "field-msg error";
      } else {
        this.#fields[name].removeAttribute("aria-invalid");
        note.textContent = name === "cash" ? CASH_NOTE : "";
        note.className = "field-msg";
      }
    }
  }

  async #continue(event) {
    event.preventDefault();
    this.#save();
    const problems = this.#problems();
    this.#mark(problems);
    if (problems.length) {
      this.byId("inputErrorList").innerHTML = problems.map((p) => `<li><strong>${Html.escape(p.label)}:</strong> ${Html.escape(p.text)}</li>`).join("");
      await MessageBox.show(this.byId("inputError"));
      this.#fields[problems[0].name].focus?.();
      return;
    }
    this.go("assumptions.html");
  }
}

InputsPage.boot();
