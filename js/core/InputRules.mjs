// /js/core/InputRules.mjs — the primary comparison inputs, used on the Comparison page.
import { MoneyField } from "./MoneyField.mjs";

export class InputRules {
  static LOAN_NOTES = Object.freeze({
    conventional: "Conventional (Conv.): needs at least 3% down. Mortgage insurance is added with less than 20% down.",
    fha: "Needs at least 3.5% down. Adds an upfront fee and yearly mortgage insurance.",
    va: "For eligible service members and veterans. No down payment is required; a funding fee is added. Eligibility is not checked."
  });

  static TERMS = Object.freeze(["5", "10", "15", "20", "25", "30", "35", "40", "45", "50"]);

  static termNote(term) {
    const years = Number(term);
    if (years === 30) return "Lowest monthly payments; the most interest over the life of the loan.";
    if (years === 15) return "Higher monthly payments; less interest over the life of the loan.";
    if (years > 30) return "The lowest monthly payments, but far more interest, and the loan may outlast the comparison. The rate is estimated from the 15- and 30-year rates; few lenders offer terms this long.";
    const note = years > 15 ? "Lower monthly payments than 15 years; more interest." : "Higher monthly payments; the least interest.";
    return `${note} The rate is estimated from the 15- and 30-year rates.`;
  }

  static cashProblem(raw) {
    const text = String(raw ?? "").trim();
    if (text === "") return "Enter your total available cash.";
    const amount = MoneyField.number(text);
    if (!Number.isFinite(amount)) return "Enter a dollar amount, such as 80,000.";
    if (amount <= 0) return "Enter an amount more than $0.";
    return "";
  }

  // Starting years from the first to the last year the API can compare (estimates before the data, forecasts after it).
  static years(data) {
    const first = Number(data.data_start.slice(0, 4));
    const last = Number(data.data_end.slice(0, 4));
    return Array.from({ length: last - first + 1 }, (_, i) => String(first + i));
  }
}
