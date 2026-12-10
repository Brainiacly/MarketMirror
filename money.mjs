// /money.mjs
export const moneyNames = new Set([
  'cash', 'price_override', 'down_payment_override',
  'rent_override', 'insurance', 'renter_insurance'
]);

// Remove display separators before validation and calculations.
export function rawMoney(value) {
  return String(value ?? '').replace(/,/g, '').trim();
}

export function moneyNumber(value) {
  const raw = rawMoney(value);
  return /^\d+(?:\.\d{1,2})?$/.test(raw) ? Number(raw) : NaN;
}

// Add thousands separators without rounding the user's decimal amount.
export function formatMoney(value) {
  const raw = rawMoney(value);
  if (raw === '') return '';
  if (!Number.isFinite(moneyNumber(raw))) return String(value);
  const [whole, fraction] = raw.split('.');
  const formattedWhole = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return formattedWhole + (fraction === undefined ? '' : '.' + fraction);
}

// Match the permitted dollar ranges to the backend's input limits.
export function validateMoney(input) {
  const value = rawMoney(input.value);
  const maximum = Number(input.dataset.moneyMax || 100000000);
  const minimum = Number(input.dataset.moneyMin || 0);
  const amount = moneyNumber(value);
  const invalid = !Number.isFinite(amount) || amount < minimum || amount > maximum;
  const message = `Enter an amount from ${minimum.toLocaleString('en-US')} to ${maximum.toLocaleString('en-US')} with up to two decimal places.`;
  input.setCustomValidity(value !== '' && invalid ? message : '');
}

// Show raw numbers while editing and formatted amounts when focus leaves the field.
export function attachMoney(input) {
  if (!input || typeof input.setCustomValidity !== 'function') return;
  input.type = 'text';
  input.inputMode = 'decimal';
  input.classList.add('money-field');
  const smallerAmounts = ['insurance', 'renter_insurance', 'rent_override'];
  const positiveAmounts = ['price_override', 'rent_override'];
  input.dataset.moneyMax = smallerAmounts.includes(input.name) ? '100000' : '100000000';
  input.dataset.moneyMin = positiveAmounts.includes(input.name) ? '0.01' : '0';
  input.addEventListener('focus', () => { input.value = rawMoney(input.value); });
  input.addEventListener('input', () => validateMoney(input));
  input.addEventListener('blur', () => {
    validateMoney(input);
    input.value = formatMoney(input.value);
  });
  refreshMoney(input);
}

export function refreshMoney(input) {
  if (input?.classList?.contains('money-field')) {
    validateMoney(input);
    input.value = formatMoney(input.value);
  }
}
