export class MarketSources {
  static SERIES = Object.freeze([
    { name: "Home values (lower price level)", provider: "Zillow Home Value Index" },
    { name: "Home values (middle price level)", provider: "Zillow Home Value Index" },
    { name: "Home values (upper price level)", provider: "Zillow Home Value Index" },
    { name: "Rent", provider: "Zillow Observed Rent Index" },
    { name: "30-year mortgage rate", provider: "Freddie Mac, through FRED" },
    { name: "15-year mortgage rate", provider: "Freddie Mac, through FRED" },
    { name: "Consumer Price Index", provider: "U.S. Bureau of Labor Statistics, through FRED" },
    { name: "Stock market total returns", provider: "Robert Shiller, Yale University" },
    { name: "House Price Index", provider: "Federal Housing Finance Agency (FHFA)" }
  ]);
}
