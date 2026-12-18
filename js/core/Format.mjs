// /js/core/format.mjs — how dates, dollars and percentages are written everywhere on the site.
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const monthName = ym => /^\d{4}-\d{2}/.test(String(ym)) ? `${MONTHS[Number(String(ym).slice(5, 7)) - 1]} ${String(ym).slice(0, 4)}` : String(ym ?? '');
export const shortMonth = ym => /^\d{4}-\d{2}/.test(String(ym)) ? `${MONTHS[Number(String(ym).slice(5, 7)) - 1].slice(0, 3)} ${String(ym).slice(0, 4)}` : String(ym ?? '');
export const money = n => Number.isFinite(n) ? new Intl.NumberFormat('en-US', {style: 'currency', currency: 'USD', maximumFractionDigits: 0}).format(n) : '—';
// Short dollar amounts for graph axes: $750K, $1.2M.
export const compactMoney = n => !Number.isFinite(n) ? '—' : Math.abs(n) >= 1e6 ? `$${(n / 1e6).toFixed(Math.abs(n) >= 1e7 ? 0 : 1)}M` : Math.abs(n) >= 1e3 ? `$${Math.round(n / 1e3)}K` : `$${Math.round(n)}`;
export const percent = (n, digits = 2) => Number.isFinite(n) ? `${(n * 100).toFixed(digits)}%` : '—';

// Write ISO dates (2026-12-14, 2026-12-14T03:00:00Z) in words without browser time-zone changes.
export function displayDates(value) {
  return String(value ?? 'Not recorded').replace(/(?<![\w-])(\d{4})-(0[1-9]|1[0-2])(?:-(0[1-9]|[12]\d|3[01])(?:[T ]([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d)(?:\.\d+)?)?(Z|[+-]\d{2}:\d{2})?)?)?(?![\w-])/g,
    (_, year, month, day, hour, minute, second, zone) => {
      const date = MONTHS[Number(month)-1] + (day ? ' '+Number(day)+',' : '') + ' '+year;
      if (!hour) return date;
      const h=Number(hour);
      return date+' at '+(h%12||12)+':'+minute+(second ? ':'+second : '')+(h<12?' AM':' PM')+(zone ? ' '+(zone==='Z'?'UTC':zone) : '');
    });
}



