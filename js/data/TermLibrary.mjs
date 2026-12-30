const TOPICS = Object.freeze(['How the comparison works', 'Buying a home', 'Renting and investing', 'Reading your results', 'Reading the charts and Status']);

const STAGES = Object.freeze(['Before you start', 'Entering your details', 'Reading your results']);

const TERMS = Object.freeze([
      {id: 'how-it-works', topic: 0, stage: 0, title: 'Same money, two paths',
        text: 'You start with the same cash on both paths. On the buying path, the cash pays closing costs and the down payment. On the renting path, all of it is invested. Each month, both paths spend the same amount. Whichever path costs less that month invests the difference. At the end, Market Mirror compares what each path is worth.'},
      {id: 'steps', topic: 0, stage: 0, title: 'How to use the comparison',
        text: 'From the home page, select Start comparison. San Diego is filled in (it is the only city for now). Enter a starting year, your total available cash and an investment period, and choose a loan type and term. Market Mirror fills in the assumptions on the same page. Select Run comparison, or first open Change assumptions to adjust any value you know. Results opens when the comparison is done, and the Results link in the header brings you back to it.'},
      {id: 'cash', topic: 0, stage: 1, title: 'Total available cash',
        text: 'All the money you have at the start, including what you would spend on closing costs and the down payment. On the renting path, all of it is invested.'},
      {id: 'period', topic: 0, stage: 1, title: 'Starting year and investment period',
        text: 'The starting year is when the comparison begins, in January of that year. The investment period is how many years both paths are followed. The earliest starting year is where the market data begins: San Diego home prices from the Federal Housing Finance Agency reach back to the mid-1970s, and nothing earlier is guessed. Rent before Zillow\'s rent data (2015) comes from the government\'s San Diego rent index (from 1984) and its national rent index before that, scaled to Zillow\'s dollars and labeled estimated. Months after the latest data are forecast, up to 10 years.'},
      {id: 'mortgage', topic: 1, stage: 1, title: 'Mortgage and monthly payment',
        text: 'A mortgage is a loan to buy a home. Each monthly payment covers interest and pays down part of the loan. Market Mirror uses a fixed rate, so the payment stays the same for the whole loan.'},
      {id: 'loan-terms', topic: 1, stage: 1, title: 'Mortgage rate and loan term',
        text: "The mortgage rate is the yearly interest charged on the loan. The term is how long you take to repay it: 15 or 30 years. A shorter loan has higher payments but usually costs less interest in total. Market Mirror starts with Freddie Mac's average 15- or 30-year rate at the start of your comparison."},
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
        text: 'Published figures come from the downloaded data files. Forecasts are projections for months after the data ends. Estimated figures fill short gaps or earlier years from related data. User-entered figures are values you typed. Calculated figures, like ending wealth, are worked out from the others. Graphs show published values as solid lines, forecasts as dashed lines with a shaded range, and estimates as hollow diamonds.'},
      {id: 'forecasts', topic: 3, stage: 2, title: 'Forecasts and ranges',
        text: 'For months after the latest data, Market Mirror uses its LSTM forecasting model where it passed accuracy tests, and a simple baseline otherwise. Forecasts reach 10 years past the latest data and no further. The first months, up to two years, were tested against the standard baseline on data the model never saw; later months are a predictive estimate, shown next to the baseline. If a comparison uses those later months, the page says so and offers to shorten it to the tested period. Each forecast has a low and high range, and the model page shows how often real values landed inside it.'},
      {id: 'scenarios', topic: 3, stage: 2, title: 'Comparing two runs',
        text: 'Each time you select Run comparison, the result is saved as a run for this browser session, up to two at a time (a third replaces the older one). On Results, select Edit assumptions, change a value and run again. Then, under Compare two runs, choose the First scenario and the Second scenario and select Compare these two runs. To remove a run, select Manage saved runs, then Delete beside that run and confirm.'},
      {id: 'not-included', topic: 3, stage: 2, title: 'What is not included',
        text: 'Income and investment taxes, investment account fees, homeowners association (HOA) fees, moving costs and rental deposits are not included. Results are estimates for learning, not financial advice.'},
      {id: 'status-lights', topic: 4, stage: 2, title: 'What the status lights mean',
        text: 'Each light is one part of Market Mirror. Green means it is working normally. Amber means it works but needs watching, such as data that is 4 to 6 months old or no approved forecast model. Red means it is not working or the data is more than 6 months old. Website means this page loaded; Server means the comparison engine answered; Database means the stored market data answered, with how fast; Market data shows how recent the newest month of home values, rent, mortgage rates and stock returns is; Forecast model shows whether an approved model is in use.'},
      {id: 'chart-history', topic: 4, stage: 2, title: 'How to read the home value and rent charts',
        text: 'The solid line is published data, one point per month. Where it ends, the dashed line is the approved forecast and the shaded band is its likely range: the real value should usually land inside it, and the band widens because the further ahead, the less certain. The sentence above each chart gives the latest value, the change over the last year and what the forecast expects. Point at the chart, or tap it, to read any month.'},
      {id: 'chart-rates', topic: 4, stage: 2, title: 'How to read the mortgage rate chart',
        text: 'The line is the average 30-year fixed mortgage rate lenders offered each month. A comparison uses the rate for its starting month and keeps it for the whole loan, because the loan is fixed. When rates are high, monthly payments are higher, which favors renting and investing; when they are low, buying costs less each month.'},
      {id: 'chart-returns', topic: 4, stage: 2, title: 'How to read the stock return chart',
        text: 'Each bar is one month of stock market total return, with dividends: green bars are gains and red bars are losses. Single months swing widely, so look at the sentence above the chart for the last 12 months and the average month. The renting path invests money in this market, so these returns drive its growth.'},
      {id: 'chart-freshness', topic: 4, stage: 2, title: 'How current the data is',
        text: 'Each source shows its newest published month and how far behind today that is. Sources publish with a delay, so one to three months behind is normal (green). Four to six months is amber, and older or missing data is red. The count shows how many months are published and how many short gaps were estimated; estimates are labeled in results and never used to train the model.'},
      {id: 'chart-accuracy', topic: 4, stage: 2, title: 'How to read forecast accuracy',
        text: 'Each bar is the average miss of the forecast on months the model never saw while it was trained. Home values and rent are measured 12 months ahead, in percent; stock returns one month ahead, in percentage points. The dark mark is the allowed error from the acceptance rules of the project. A bar left of the mark passed. The label under each series says which method is used: the LSTM model when it beat the simple baseline, otherwise the baseline.'},
      {id: 'monthly-breakdown', topic: 4, stage: 2, title: 'Monthly breakdown',
        text: 'Average housing cost is the mortgage, tax, insurance and upkeep for owning, or rent and renters insurance for renting, averaged over every month. Average invested is what each path added to its investments each month. The bar shows what each portfolio is made of: the starting amount, the money added month by month, and what the market added. Over long periods the monthly amounts and their growth usually matter far more than the starting cash.'},
      {id: 'budget', topic: 2, stage: 1, title: 'Monthly budget',
        text: 'Optional. Without it, both paths spend the same each month and the cheaper path invests the difference. With it, both paths get your budget every month: housing is paid first and the rest is invested. If housing costs more than the budget, the shortfall comes out of that path\'s investments, so results can go negative. Checked, the budget rises with inflation each year; unchecked, it rises by your own yearly percent, or stays fixed if you leave that blank.'},
      {id: 'model-made', topic: 4, stage: 2, title: 'How the forecast model was made',
        text: 'The model is an LSTM, a kind of neural network that reads a run of past months and predicts the next. Design lists what goes in and the size of the network. Training shows how its error on months it never learned from fell as it trained (lower is better) and how its learning rate, alpha, changed. The two test charts show its average miss beside a simple baseline that keeps the last value (the long-run average for stock returns); the allowed error is the dark mark. A series uses the LSTM only when it passes; otherwise it uses the baseline.'},
      {id: 'table-results', topic: 4, stage: 2, title: 'How to read the results table',
        text: 'The table lists the numbers behind the chart above it. Choose Yearly for the last month of each year or Monthly for every month. Each row is labelled Calculated, Estimated or Forecast, so you can see which months rest on real data. All amounts are in the dollars of that month.'},
      {id: 'chart-results', topic: 4, stage: 2, title: 'How to read the results charts',
        text: 'Each results chart follows both paths month by month from your starting month. Blue is buying and green is renting and investing. Point at a chart, tap it, or use the arrow keys to read a month; the readout below gives the exact values. Months marked Estimated or Forecast are shown with their labels, because the further a month is from real data, the less reliable it is. The table under each chart lists the same numbers by year or by month.'}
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
