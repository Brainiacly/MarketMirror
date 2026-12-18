// /tests/fixtures.mjs — a comparison result shaped like the API's /api/compare response.
export function month(i, extra = {}) {
  const m = `2020-${String((i % 12) + 1).padStart(2, '0')}`.replace(/^2020/, String(2020 + Math.floor(i / 12)));
  return {month: m, buy: 1000 + i * 10, rent: 1000 + i * 12, owner_cost: 3000, rent_cost: 2500 + i, home: 500000 + i * 1000, loan: 400000 - i * 500,
    home_equity: 100000 + i * 1500, equity: 70000 + i * 1500, buyer_investment: i * 5, owner_contribution: 0, renter_contribution: 500, buyer_gain: 1,
    renter_gain: 2, stock_return: .01, month_data_type: i > 20 ? 'Forecast' : i === 3 ? 'Estimated' : 'Historical',
    market_provenance: {home: {value: 500000 + i, classification: i > 20 ? 'Forecast' : i === 3 ? 'Estimated' : 'Historical', ...(i === 3 ? {method: 'Linear interpolation', source: 'home'} : {})},
      rent: {value: 2500, classification: 'Historical'}, stock: {value: .01, classification: 'Historical'}, cpi: {value: 300, classification: 'Historical'}}, ...extra};
}

export function result(overrides = {}) {
  const monthly = Array.from({length: 25}, (_, i) => month(i));
  return {id: 'r1', scenario: {city: 'San Diego, CA', cash: 80000, loan: 'fha', term: 30, price_tier: 'middle', tax: .015},
    comparison_start: '2020-01', data_through: '2022-01', summary: 'Renting and investing finished ahead by $50 under these assumptions.',
    final: {buy: 1240, rent: 1288, home: 524000, loan: 388000}, mortgage_payment: 2500, closing_cost: 15000, down_payment: 65000, interest: 40000, upfront_fee: 1000,
    warnings: ['Your starting cash is low.'], coverage_counts: {Historical: 20, Estimated: 1, Forecast: 4}, defaults: {home: 500000, rate: 6.5, rent: 2500, closing: .03, selling: .06, tax: .0111, maintenance: .01, insurance: 1500, renter_insurance: 180},
    monthly, yearly: [monthly[12], monthly[24]].map((m, i) => ({...m, year: i + 1, label: i ? 'Forecast' : 'Calculated'})),
    forecast_ranges: [{month: monthly[22].month, series: 'home', value: 1, low: .5, high: 2}],
    sources: [{key: 'rent', retrieved_at: '2026-12-01T00:00:00'}, {key: 'home', retrieved_at: '2026-12-01T00:00:00'}],
    notice: 'Market data used.', ...overrides};
}

export function memoryWindow() {
  const data = new Map();
  return {sessionStorage: {getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)), removeItem: k => data.delete(k)}, data};
}
