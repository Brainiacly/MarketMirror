const TOPICS = Object.freeze(['How the comparison works', 'Buying a home', 'Renting and investing', 'Reading your results']);

const STAGES = Object.freeze(['Before you start', 'Entering your details', 'Reading your results']);

const TERMS = Object.freeze([
      {id: 'how-it-works', topic: 0, stage: 0, title: 'Same money, two paths',
        text: 'You start with the same cash on both paths. On the buying path, the cash pays closing costs and the down payment. On the renting path, all of it is invested. Each month, both paths spend the same amount. Whichever path costs less that month invests the difference. At the end, Market Mirror compares what each path is worth.'},
      {id: 'steps', topic: 0, stage: 0, title: 'How to use the comparison',
        text: 'From the home page, select Start comparison. Enter a city, a starting year, your total available cash and an investment period, and choose a loan type and term. Select Continue to review the assumptions Market Mirror fills in, change any value you know, then select Run comparison. Results show both paths year by year, and you can compare runs, export the yearly values or download a report.'},
      {id: 'cash', topic: 0, stage: 1, title: 'Total available cash',
        text: 'All the money you have at the start, including what you would spend on closing costs and the down payment. On the renting path, all of it is invested.'},
      {id: 'period', topic: 0, stage: 1, title: 'Starting year and investment period',
        text: 'The starting year is when the comparison begins, in January of that year. The investment period is how many years both paths are followed. Any starting year from 1950 can be used. Months before the market data are estimated from the trend of the first ten years of data, and months after it are forecast. The further a month is from the data, the less reliable it is.'},
      {id: 'mortgage', topic: 1, stage: 1, title: 'Mortgage and monthly payment',
        text: 'A mortgage is a loan to buy a home. Each monthly payment covers interest and pays down part of the loan. Market Mirror uses a fixed rate, so the payment stays the same for the whole loan.'},
      {id: 'loan-terms', topic: 1, stage: 1, title: 'Mortgage rate and loan term',
        text: "The mortgage rate is the yearly interest charged on the loan. The term is how long you take to repay it. Terms run from 5 to 30 years in 5-year steps. A shorter loan has higher payments but usually costs less interest in total. Market Mirror starts with Freddie Mac's average 15- or 30-year rate at the start of your comparison; for other terms it estimates the rate from those two."},
      {id: 'loan-types', topic: 1, stage: 1, title: 'Loan types: conventional, FHA and VA',
        text: 'A conventional loan is not backed by the government. It needs at least 3% down and adds private mortgage insurance with less than 20% down. An FHA loan is insured by the government, needs at least 3.5% down and adds an upfront fee and a yearly insurance premium. A VA loan is for eligible service members and veterans. It can need no down payment and adds a one-time funding fee. Market Mirror does not check whether you qualify.'},
      {id: 'down-payment', topic: 1, stage: 1, title: 'Down payment and closing costs',
        text: 'Closing costs are fees paid when you buy, such as lender and title fees. Market Mirror takes them out of your cash first. The rest becomes the down payment, unless you enter a smaller one. Any cash left over is invested.'},
      {id: 'home-price', topic: 1, stage: 1, title: 'Home price and price level',
        text: 'Zillow publishes typical home values for lower-priced, middle-priced and higher-priced homes in an area. Choose the level that fits the kind of home you would buy, or enter your own price.'},
      {id: 'property-tax', topic: 1, stage: 1, title: 'Property tax',
        text: 'In San Diego, Proposition 13 sets the tax at about 1% of the purchase price plus local charges. The taxed value can rise by no more than 2% a year.'},
      {id: 'insurance-upkeep', topic: 1, stage: 1, title: 'Home insurance and upkeep',
        text: "Owners pay for insurance and for repairs. Market Mirror estimates upkeep as a share of the home's price. Both costs rise each year with inflation."},
      {id: 'selling', topic: 1, stage: 1, title: 'Selling costs and years in the home',
        text: "When a home is sold, the seller usually pays agent fees and other costs. Market Mirror subtracts them from the home's value at the end. If you choose fewer years in the home, the home is sold then and the money is invested for the rest of the period."},
      {id: 'equity', topic: 1, stage: 2, title: 'Home equity',
        text: "Equity is the home's value minus what you still owe on the loan. It grows as you pay down the loan and as the home gains value."},
      {id: 'rent', topic: 2, stage: 1, title: 'Rent and renters insurance',
        text: 'Market Mirror starts with the typical rent for a similar home, from Zillow. Rent follows market rents over time. Renters insurance is added and rises with inflation.'},
      {id: 'investing', topic: 2, stage: 2, title: 'Investing and total return',
        text: 'Money that is not spent on housing is invested in the broad stock market. Total return includes price changes and dividends, with dividends reinvested. Investments can go down as well as up.'},
      {id: 'inflation', topic: 2, stage: 2, title: 'Inflation and nominal dollars',
        text: 'Inflation is the general rise in prices, measured by the Consumer Price Index. Market Mirror uses it to raise insurance and upkeep costs. Results are in nominal dollars: a dollar in a later year buys less than a dollar today.'},
      {id: 'ending-wealth', topic: 3, stage: 2, title: 'Ending wealth',
        text: "For buying, it is the home's value minus the loan still owed and the cost of selling, plus any money invested along the way. For renting, it is the value of the investments. The path with more ending wealth came out ahead under these assumptions."},
      {id: 'housing-costs', topic: 3, stage: 2, title: 'Housing costs',
        text: 'Owning costs include the mortgage payment, property tax, insurance, upkeep and any mortgage insurance. Renting costs include rent and renters insurance. The cheaper path each month invests the difference.'},
      {id: 'labels', topic: 3, stage: 2, title: 'Historical, forecast, estimated, user-entered and calculated',
        text: 'Historical figures come from published data. Forecasts are projections for months after the data ends. Estimated figures fill short gaps or earlier years from related data. User-entered figures are values you typed. Calculated figures, like ending wealth, are worked out from the others. Graphs show historical values as solid lines, forecasts as dashed lines with a shaded range, and estimates as hollow diamonds.'},
      {id: 'forecasts', topic: 3, stage: 2, title: 'Forecasts and ranges',
        text: 'For months after the latest data, Market Mirror uses its LSTM forecasting model where it passed accuracy tests, and a simple baseline otherwise. Past the end of the published forecast, values continue the trend of the forecast. Each forecast has a low and high range. The further ahead, the less certain it is.'},
      {id: 'scenarios', topic: 3, stage: 2, title: 'Comparing two runs',
        text: 'Each time you select Run comparison, the result is saved as a run for this browser session. On Results, select Edit assumptions, change a value and run again. Then select Compare runs to place any two runs side by side.'},
      {id: 'not-included', topic: 3, stage: 2, title: 'What is not included',
        text: 'Income and investment taxes, investment account fees, homeowners association (HOA) fees, moving costs and rental deposits are not included. Results are estimates for learning, not financial advice.'},
]);

export class TermLibrary {
  #terms;
  #topics;
  #stages;

  constructor(terms, topics, stages) {
    this.#terms = terms;
    this.#topics = topics;
    this.#stages = stages;
  }

  static standard() {
    return new TermLibrary(TERMS, TOPICS, STAGES);
  }

  get all() {
    return this.#terms;
  }

  topicName(index) {
    return this.#topics[index];
  }

  stageName(index) {
    return this.#stages[index];
  }

  find(id) {
    return this.#terms.find((term) => term.id === id) ?? null;
  }

  search(query, terms = this.#terms) {
    const words = String(query ?? "").toLowerCase().split(/\s+/).filter(Boolean);
    return terms.filter((term) => words.every((word) => `${term.title} ${term.text}`.toLowerCase().includes(word)));
  }

  organize(terms, by = "topic") {
    const names = by === "stage" ? this.#stages : this.#topics;
    const key = by === "stage" ? "stage" : "topic";
    return names
      .map((name, index) => ({ name, terms: terms.filter((term) => term[key] === index) }))
      .filter((group) => group.terms.length);
  }
}
