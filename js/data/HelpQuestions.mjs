const QUESTIONS = Object.freeze([
  { id: "q-advice", question: "Is this financial advice?",
    answer: "No. Market Mirror is an educational simulator. It shows how buying and renting might have turned out under the assumptions you choose, not what you should do." },
  { id: "q-account", question: "Do I need an account?",
    answer: "No. Your inputs and runs stay in this browser tab and are cleared when you close it or after 45 minutes without activity." },
  { id: "q-coverage", question: "Why did I get a coverage message?",
    answer: "The market data does not cover every month of the comparison you chose. Comparisons can start where the San Diego data begins (the mid-1970s) and can run up to 10 years past the latest data. The message names the months you can use; choose a starting year or period inside them on the Comparison page, then run it again." },
  { id: "q-defaults", question: "Where do the assumptions come from?",
    answer: "Market Mirror fills in the home price, mortgage rate, rent and costs from market data for your starting year. Change any value you know; Reset to default puts the system value back." },
  { id: "q-runs", question: "How do I compare two runs?",
    answer: "You can compare two runs at a time. On Results, select Edit assumptions and run again, change a value and select Run comparison. Then select Compare two runs, pick the First scenario and the Second scenario, and select Compare these two runs." },
  { id: "q-delete", question: "How do I delete a saved run?",
    answer: "On Results, select Manage saved runs. Each run has its own Delete; confirm it, and that run is removed from this session and from Compare two runs." },
  { id: "q-ahead", question: "Why did renting (or buying) come out ahead?",
    answer: "It depends on home prices, mortgage rates, rents and stock returns over your period. The tabs on Results show housing costs, investments and home equity year by year." },
  { id: "q-estimated", question: "What does “estimated” mean?",
    answer: "A few past values are missing from the published data. Market Mirror fills them with documented methods and labels them Estimated in the graphs, tables and report." },
  { id: "q-copy", question: "Can I keep a copy of my results?",
    answer: "Yes. Preview PDF report opens the report, and Save PDF (at the top and the bottom) saves it. Export yearly values saves the value of each path for every year as a spreadsheet file." },
  { id: "q-taxes", question: "Are taxes included?",
    answer: "Property tax is included. Income tax, capital gains tax and investment fees are not." },
  { id: "q-qualify", question: "Does Market Mirror check if I qualify for a loan?",
    answer: "No. Loan types and terms are shown for comparison only." },
  { id: "q-survey", question: "What happens to my survey answer?",
    answer: "Only your answer and the time are stored, with nothing that identifies you. Answering is optional." }
]);

export class HelpQuestions {
  #questions;

  constructor(questions = QUESTIONS) {
    this.#questions = questions;
  }

  static standard() {
    return new HelpQuestions();
  }

  get all() {
    return this.#questions;
  }

  search(query = "") {
    const words = String(query).toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return this.#questions;
    return this.#questions.filter((item) => {
      const text = `${item.question} ${item.answer}`.toLowerCase();
      return words.every((word) => text.includes(word));
    });
  }
}
