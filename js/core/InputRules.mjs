// /js/core/InputRules.mjs — the primary comparison inputs, used on the Comparison page.
import { MoneyField } from "./MoneyField.mjs";

export class InputRules {
  static LOAN_NOTES = Object.freeze({
    conventional: "Conventional (Conv.): needs at least 3% down. Mortgage insurance is added with less than 20% down.",
    fha: "Needs at least 3.5% down. Adds an upfront fee and yearly mortgage insurance.",
    va: "For eligible service members and veterans. No down payment is required; a funding fee is added. Eligibility is not checked."
  });

  static TERMS = Object.freeze(["5", "10", "15", "20", "25", "30", "35", "40", "45", "50"]);
  static PUBLISHED = Object.freeze(["15", "30"]);

  static published(term) {
    return InputRules.PUBLISHED.includes(String(term));
  }

  static termLabel(term) {
    return `${term}-year fixed · ${InputRules.published(term) ? "published rate" : "calculated rate"}`;
  }

  static termNote(term) {
    const years = Number(term);
    const calculated = "Its rate is calculated from Freddie Mac's published 15- and 30-year rates.";
    if (years === 30) return "Lower monthly payments; more interest over the life of the loan. Uses Freddie Mac's published 30-year rate.";
    if (years === 15) return "Higher monthly payments; less interest over the life of the loan. Uses Freddie Mac's published 15-year rate.";
    if (years > 30) return `The lowest monthly payments, but far more interest, and the loan may outlast the comparison. Few lenders offer terms this long. ${calculated}`;
    const note = years > 15 ? "Lower monthly payments than 15 years; more interest." : "Higher monthly payments; the least interest.";
    return `${note} ${calculated}`;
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
