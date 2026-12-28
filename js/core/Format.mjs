const MONTHS = Object.freeze(["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]);
const ISO_DATE = /(?<![\w-])(\d{4})-(0[1-9]|1[0-2])(?:-(0[1-9]|[12]\d|3[01])(?:[T ]([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d)(?:\.\d+)?)?(Z|[+-]\d{2}:\d{2})?)?)?(?![\w-])/g;

export class Format {
  static get MONTHS() {
    return MONTHS;
  }

  static isMonth(value) {
    return /^\d{4}-\d{2}/.test(String(value));
  }

  static monthName(value) {
    if (!Format.isMonth(value)) return String(value ?? "");
    return `${MONTHS[Number(String(value).slice(5, 7)) - 1]} ${String(value).slice(0, 4)}`;
  }

  static shortMonth(value) {
    if (!Format.isMonth(value)) return String(value ?? "");
    return `${MONTHS[Number(String(value).slice(5, 7)) - 1].slice(0, 3)} ${String(value).slice(0, 4)}`;
  }

  static money(amount) {
    if (!Number.isFinite(amount)) return "—";
    return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(amount);
  }

  /** Dollars and cents, for a payment someone would write a check for (200,000 at 6% for 30 years is $1,199.10). */
  static cents(amount) {
    if (!Number.isFinite(amount)) return "—";
    return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount);
  }

  static compactMoney(amount) {
    if (!Number.isFinite(amount)) return "—";
    const sign = amount < 0 ? "−" : "", a = Math.abs(amount);
    const trim = (v) => String(Number(v.toFixed(1)));
    if (a >= 1e6) return `${sign}$${a >= 1e7 ? Math.round(a / 1e6) : trim(a / 1e6)}M`;
    if (a >= 1e3) return `${sign}$${a >= 1e4 ? Math.round(a / 1e3) : trim(a / 1e3)}K`;
    return `${sign}$${Math.round(a)}`;
  }

  static percent(value, digits = 2) {
    return Number.isFinite(value) ? `${(value * 100).toFixed(digits)}%` : "—";
  }

  static plural(count, word) {
    return `${count} ${word}${count === 1 ? "" : "s"}`;
  }

  /** A stored time in the visitor's own time zone, labeled, with the UTC time after it: "December 27, 2026 at 12:00 AM PST (8:00 AM UTC)". */
  static localTime(value, zone) {
    const when = new Date(String(value ?? ""));
    if (Number.isNaN(when.getTime())) return Format.displayDates(value);
    const local = when.toLocaleString("en-US", { year: "numeric", month: "long", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short", ...(zone ? { timeZone: zone } : {}) });
    const utc = when.toLocaleString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "UTC" });
    return `${local.replace(/, (\d{1,2}:\d{2})/, " at $1")} (${utc} UTC)`;
  }

  static displayDates(value) {
    return String(value ?? "Not recorded").replace(ISO_DATE, (_, year, month, day, hour, minute, second, zone) => {
      const date = MONTHS[Number(month) - 1] + (day ? ` ${Number(day)},` : "") + ` ${year}`;
      if (!hour) return date;
      const h = Number(hour);
      return `${date} at ${h % 12 || 12}:${minute}${second ? `:${second}` : ""}${h < 12 ? " AM" : " PM"}${zone ? ` ${zone === "Z" ? "UTC" : zone}` : ""}`;
    });
  }
}
