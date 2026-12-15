import { PublicPage } from "../core/PublicPage.mjs";
import { Html } from "../core/Html.mjs";
import { Format } from "../core/Format.mjs";
import { MoneyField } from "../core/MoneyField.mjs";
import { ScenarioDraft } from "../core/ScenarioDraft.mjs";
import { MessageBox } from "../components/MessageBox.mjs";

const NAMES = Object.freeze(["city", "year", "cash", "years", "loan", "term"]);
const CASH_MIN = 1000;
const CASH_MAX = 10000000;
const CASH_NOTE = "Include money for closing costs.";

export class InputsPage extends PublicPage {
  static CASH_MIN = CASH_MIN;
  static CASH_MAX = CASH_MAX;

  static LOAN_NOTES = Object.freeze({
    conventional: "Needs at least 3% down. Mortgage insurance is added with less than 20% down.",
    fha: "Needs at least 3.5% down. Adds an upfront fee and yearly mortgage insurance.",
    va: "For eligible service members and veterans. No down payment is required; a funding fee is added. Eligibility is not checked."
  });

  static TERM_NOTES = Object.freeze({
    "30": "Lower monthly payments; more interest over the life of the loan.",
    "15": "Higher monthly payments; less interest over the life of the loan."
  });

  #draft = null;

  get #form() {
    return this.byId("inputs");
  }

  get #fields() {
    return this.#form.elements;
  }

  static cashProblem(raw) {
    const text = String(raw ?? "").trim();
    if (text === "") return "Enter your total available cash.";
    const amount = MoneyField.number(text);
    if (!Number.isFinite(amount)) return "Enter a dollar amount, such as 80,000.";
    if (amount < CASH_MIN || amount > CASH_MAX) return `Enter an amount from ${Format.money(CASH_MIN)} to ${Format.money(CASH_MAX)}.`;
    return "";
  }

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
      const first = Number(data.data_start.slice(0, 4));
      const last = Number(data.data_end.slice(0, 4));
      this.#fill(this.#fields.year, Array.from({ length: last - first + 1 }, (_, i) => String(first + i)), String);
      this.#fill(this.#fields.years, Array.from({ length: ScenarioDraft.LONGEST_PERIOD }, (_, i) => String(i + 1)), (v) => Format.plural(Number(v), "year"));
      this.byId("dataRange").textContent = `Market data runs from ${Format.monthName(data.data_start)} to ${Format.monthName(data.data_end)}.`;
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
    this.byId("msg-term").textContent = InputsPage.TERM_NOTES[this.#fields.term.value] || "";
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
