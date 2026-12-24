const SMALLER_AMOUNTS = Object.freeze(["insurance", "renter_insurance", "rent_override"]);
const POSITIVE_AMOUNTS = Object.freeze(["price_override", "rent_override"]);

export class MoneyField {
  static raw(value) {
    const text = String(value ?? "").trim();
    return /^\$?(?:[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+)(?:\.[0-9]{1,2})?$/.test(text)
      ? text.replace(/^\$/, "").replace(/,/g, "") : text;
  }

  static number(value) {
    const raw = MoneyField.raw(value);
    return /^\d+(?:\.\d{1,2})?$/.test(raw) ? Number(raw) : NaN;
  }

  static format(value) {
    const raw = MoneyField.raw(value);
    if (raw === "") return "";
    if (!Number.isFinite(MoneyField.number(raw))) return String(value);
    const [whole, fraction] = raw.split(".");
    return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (fraction === undefined ? "" : `.${fraction}`);
  }

  static validate(input) {
    const value = MoneyField.raw(input.value);
    const maximum = Number(input.dataset.moneyMax || 100000000);
    const minimum = Number(input.dataset.moneyMin || 0);
    const amount = MoneyField.number(input.value);
    const invalid = !Number.isFinite(amount) || amount < minimum || amount > maximum;
    const message = `Enter an amount from ${minimum.toLocaleString("en-US")} to ${maximum.toLocaleString("en-US")} with up to two decimal places.`;
    input.setCustomValidity(value !== "" && invalid ? message : "");
  }

  static attach(input) {
    if (!input || typeof input.setCustomValidity !== "function") return;
    input.type = "text";
    input.inputMode = "decimal";
    input.classList.add("money-field");
    input.dataset.moneyMax = SMALLER_AMOUNTS.includes(input.name) ? "100000" : "100000000";
    input.dataset.moneyMin = POSITIVE_AMOUNTS.includes(input.name) ? "0.01" : "0";
    input.addEventListener("input", () => MoneyField.validate(input));
    input.addEventListener("blur", () => {
      MoneyField.validate(input);
      input.value = MoneyField.format(input.value);
    });
    MoneyField.refresh(input);
  }

  static refresh(input) {
    if (!input?.classList?.contains("money-field")) return;
    MoneyField.validate(input);
    input.value = MoneyField.format(input.value);
  }
}
