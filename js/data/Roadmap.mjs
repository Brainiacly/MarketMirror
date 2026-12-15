export class Roadmap {
  static WEEKS = Object.freeze({
    2: "comparison with historical market data",
    3: "forecasts, reports and status",
    4: "administration and security"
  });

  static notReady(feature, week) {
    return `${feature} arrives in Week ${week}: ${Roadmap.WEEKS[week]}.`;
  }
}
