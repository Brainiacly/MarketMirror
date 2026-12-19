import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from layout import ACTIVE_LAYOUT, ADMIN_SIGN_IN

OUT = pathlib.Path(__file__).resolve().parent.parent
LAYOUTS = {
    "diagram": {
        # Header: where visitors go. Footer: the occasional links (About, Report a problem, Admin sign in).
        "header": (("index.html", "Home"), ("compare.html", "Compare"), ("results.html", "Results"), ("learn.html", "Help"), ("status.html", "Status")),
        "footer": (("#about", "About"), ("credits.html", "Credits and licenses"), ("problem.html", "Report a problem"), (ADMIN_SIGN_IN, "Admin sign in")),
    },
    "v2": {
        "header": (("index.html", "Home"), ("compare.html", "Compare"), ("results.html", "Results"), ("learn.html", "Help")),
        "footer": (("status.html", "Status"), ("problem.html", "Report a problem"), (ADMIN_SIGN_IN, "Admin sign in")),
    },
}
NAV = LAYOUTS[ACTIVE_LAYOUT]["header"]
FOOTER = LAYOUTS[ACTIVE_LAYOUT]["footer"]


def info(term, label):
    return f'<button type="button" class="icon-btn" data-term="{term}" aria-label="About {label.lower()}">i</button>'


def field(ident, label, control, term=None, message=""):
    button = f'<span class="grow"></span>{info(term, label)}' if term else ""
    return (f'<div class="field">\n<div class="field-label"><label for="f-{ident}">{label}</label>{button}</div>\n{control}\n'
            f'<p class="field-msg" id="msg-{ident}">{message}</p>\n</div>')


def assumption(ident, label, term, kind="number", lo=0, hi=100):
    if kind == "money":
        control = f'<input id="f-{ident}" name="{ident}" inputmode="decimal" aria-describedby="msg-{ident}" data-money>'
    else:
        control = f'<input id="f-{ident}" name="{ident}" inputmode="decimal" aria-describedby="msg-{ident}" type="number" step="any" min="{lo}" max="{hi}">'
    return (f'<div class="field" data-field="{ident}">\n<div class="field-label"><label for="f-{ident}">{label}</label><span class="grow"></span>{info(term, label)}</div>\n'
            f'{control}\n<div class="value-meta"><span class="source" id="src-{ident}">System value</span>'
            f'<button type="button" class="link-btn" data-reset="{ident}" disabled>Reset to default</button></div>\n'
            f'<p class="field-msg" id="msg-{ident}"></p>\n</div>')


def group(title, fields):
    span = len(fields)
    return (f'<fieldset class="assumption-group" data-span="{span}">\n<legend>{title}</legend>\n'
            f'<div class="group-body fields">\n' + "\n".join(fields) + "\n</div>\n</fieldset>")


def message_box(ident, title, body, action):
    return (f'<dialog id="{ident}" aria-labelledby="{ident}Title"><form method="dialog" class="dialog-body">\n'
            f'<h2 id="{ident}Title">{title}</h2>\n{body}\n'
            f'<div class="actions"><button class="btn btn-primary" value="close">{action}</button></div>\n</form></dialog>')


def page(name, title, header_title, script, body, current=None):
    # Home is on every page except the Home screen itself.
    # Results appears once this browser tab has a result (data-needs-results; PublicPage shows it).
    links = "\n".join(f'<a href="{href}"{" data-needs-results hidden" if href == "results.html" else ""}{" aria-current=\"page\"" if href == current else ""}>{label}</a>' for href, label in NAV if href != name and href != current)
    footer = "\n".join(f'<a href="{href}"{" data-about" if href == "#about" else ""}{" data-keep-theme" if href == ADMIN_SIGN_IN else ""}{" aria-current=\"page\"" if href == current else ""}>{label}</a>' for href, label in FOOTER)
    html = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>{title} | Market Mirror</title>
<link rel="icon" type="image/png" href="assets/brand.png">
<link rel="stylesheet" href="css/main.css">
<script src="js/core/theme.js"></script>
<script type="module" src="js/pages/{script}.mjs"></script>
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="site-header">
<div class="header-top">
<div class="header-bar">
<a class="brand" href="index.html"><img src="assets/brand.png" alt="" width="40" height="40"><span>Market Mirror</span></a>
<h1 class="page-title">{header_title}</h1>
<button class="theme-toggle" type="button" data-theme-toggle aria-label="Switch to night mode" title="Switch to night mode"><svg class="sun" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4.5" fill="currentColor"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg><svg class="moon" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M20.5 14.6A8.5 8.5 0 0 1 9.4 3.5a8.5 8.5 0 1 0 11.1 11.1z"/></svg><svg class="eye" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3" fill="currentColor"/></svg></button>
</div>
<nav id="siteNav" class="site-nav" aria-label="Site">
{links}
</nav>
</div>
</header>
<main id="main" class="frame" tabindex="-1">
<div class="content">
{body.strip()}
</div>
</main>
<footer class="site-footer">
<span class="footer-note">Market Mirror is an educational simulator, not financial advice.</span>
<nav class="footer-links" aria-label="Site information">
{footer}
</nav>
</footer>
</body>
</html>
"""
    (OUT / name).write_text(html, encoding="utf-8", newline="\n")


HOME = """
<div class="banner info dismissible" id="expiredNotice" role="status" hidden><p>Your session ended after 45 minutes without activity, so your inputs and results were cleared.</p><button type="button" class="banner-close" id="closeExpired" aria-label="Dismiss this message">×</button></div>
<div class="banner" id="maintenanceNotice" role="status" hidden></div>
<section class="card home hero" aria-labelledby="homeHeading">
<h2 id="homeHeading" class="visually-hidden">How it works</h2>
<div class="hero-visual"><svg class="hero-art" viewBox="-240 40 1000 320" preserveAspectRatio="xMidYMid slice" role="img" aria-labelledby="heroArtTitle">
<title id="heroArtTitle">Illustration: a house and a rising investment skyline on either side of a glowing mirror, reflected on the floor below.</title>
<defs>
<linearGradient id="heroSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="hs-1"/><stop offset="1" class="hs-2"/></linearGradient>
<linearGradient id="heroMirror" x1="0" y1="0" x2="1" y2="0"><stop offset="0" class="hm-edge"/><stop offset=".5" class="hm-mid"/><stop offset="1" class="hm-edge"/></linearGradient>
<linearGradient id="heroFade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
<mask id="heroReflect"><rect x="-240" y="262" width="1000" height="138" fill="url(#heroFade)"/></mask>
<clipPath id="heroClip"><rect x="-240" y="40" width="1000" height="320"/></clipPath>
</defs>
<g clip-path="url(#heroClip)">
<rect x="-240" y="40" width="1000" height="320" fill="url(#heroSky)"/>
<g class="hero-stars"><circle cx="-200" cy="70" r="1.5"/><circle cx="-120" cy="110" r="1.2"/><circle cx="-60" cy="60" r="1.6"/><circle cx="560" cy="80" r="1.4"/><circle cx="640" cy="54" r="1.2"/><circle cx="700" cy="120" r="1.6"/><circle cx="600" cy="160" r="1.1"/><circle cx="-170" cy="170" r="1.1"/><circle cx="42" cy="58" r="1.6"/><circle cx="118" cy="22" r="1.2"/><circle cx="196" cy="58" r="1.4"/><circle cx="330" cy="30" r="1.2"/><circle cx="402" cy="64" r="1.7"/><circle cx="478" cy="26" r="1.3"/><circle cx="458" cy="110" r="1.1"/><circle cx="70" cy="120" r="1.1"/></g>
<circle class="hero-sun" cx="260" cy="150" r="70"/>
<g class="hero-scene" id="heroSceneRef">
<g class="hero-house"><path class="hh-roof" d="M60 178 L132 118 L204 178 Z"/><rect class="hh-body" x="76" y="176" width="112" height="86" rx="4"/>
<rect class="hh-door" x="120" y="214" width="26" height="48" rx="3"/><rect class="hh-window" x="88" y="194" width="22" height="20" rx="2"/><rect class="hh-window" x="156" y="194" width="22" height="20" rx="2"/>
<rect class="hh-chimney" x="168" y="126" width="14" height="30"/></g>
<g class="hero-towers"><rect x="318" y="214" width="22" height="48" rx="3"/><rect x="348" y="190" width="22" height="72" rx="3"/><rect x="378" y="166" width="22" height="96" rx="3"/><rect x="408" y="138" width="22" height="124" rx="3"/><rect x="438" y="106" width="22" height="156" rx="3"/></g>
<polyline class="hero-line" points="312,206 352,182 382,190 412,150 446,128 476,92"/>
<g class="hero-dots"><circle cx="352" cy="182" r="4"/><circle cx="412" cy="150" r="4"/><circle cx="476" cy="92" r="5"/></g>
<path class="hero-arrow" d="M466 84 L482 86 L476 101"/>
</g>
<g class="hero-mirror"><rect x="246" y="70" width="28" height="192" rx="14" fill="url(#heroMirror)"/><rect class="hero-shine" x="252" y="80" width="5" height="172" rx="2.5"/></g>
<rect class="hero-floor" x="-240" y="262" width="1000" height="138"/>
<g class="hero-grid"><path d="M-240 262 H760 M-240 278 H760 M-240 300 H760 M-240 330 H760"/><path d="M260 262 L-500 400 M260 262 L-260 400 M260 262 L-60 400 M260 262 L80 400 M260 262 L180 400 M260 262 L260 400 M260 262 L340 400 M260 262 L440 400 M260 262 L580 400 M260 262 L780 400 M260 262 L1020 400"/></g>
<g mask="url(#heroReflect)"><use href="#heroSceneRef" transform="matrix(1 0 0 -1 0 524)"/></g>
</g>
</svg></div>
<p class="hero-eyebrow">Two futures, one mirror</p>
<div class="hero-panel">
<p class="home-lead">Market Mirror follows both paths in San Diego with the same starting cash and the same monthly budget, using real market data for home prices, rents, mortgage rates and stock returns.</p>
<p class="message warn hero-warning" role="note"><strong>Estimates, not advice.</strong> Based on historical data, not a prediction; uncertainty grows with time.</p>
<ol class="how">
<li><strong>Enter your details.</strong> City, starting year, total available cash and investment period, with a loan type and term.</li>
<li><strong>Run it, or change the assumptions first.</strong> Market Mirror fills in the home price, mortgage rate, rent and costs on the same page. Open Change assumptions to adjust any value you know.</li>
<li><strong>Read your results.</strong> Both paths side by side, year by year, with charts, a plain-language summary and a report you can download.</li>
</ol>
</div>
<div class="actions center"><a class="btn btn-primary btn-large" href="compare.html" id="startComparison">Start comparison</a></div>
</section>
<div class="home-points">
<section class="card point" aria-labelledby="pointData">
<h2 id="pointData"><span class="point-icon" aria-hidden="true">▤</span>Real market data</h2>
<p>Home values and rents from Zillow, mortgage rates from Freddie Mac, inflation from the BLS and stock returns from Robert Shiller.</p>
<a href="status.html">See the data sources</a>
</section>
<section class="card point" aria-labelledby="pointPrivate">
<h2 id="pointPrivate"><span class="point-icon" aria-hidden="true">✓</span>Nothing to sign up for</h2>
<p>No account is needed. Your inputs and runs stay in this browser tab and are cleared after 45 idle minutes.</p>
<a href="learn.html#questions">Common questions</a>
</section>
<section class="card point" aria-labelledby="pointLearn">
<h2 id="pointLearn"><span class="point-icon" aria-hidden="true">?</span>Learn as you go</h2>
<p>Every term has an <strong>i</strong> button with a plain-language meaning, and Help explains each step and how to read results.</p>
<a href="learn.html">Open Help</a>
</section>
</div>
"""

ASSUMPTIONS = """
<div class="compare-grid">
<div id="review" class="content-stack">
<p class="message warn" id="prototypeNote" role="note" hidden></p>
<form id="primary" class="card" novalidate aria-labelledby="yourInputsHeading">
<div class="card-head"><h2 id="yourInputsHeading">Your details</h2>
<p>Enter the four required values, then choose a loan type and term. The assumptions below fill in for them.</p></div>
<div class="fields three">
""" + "\n".join([
    field("p_city", "City", '<select id="f-p_city" name="city" aria-describedby="msg-p_city"><option value="San Diego, CA">San Diego, CA</option></select>', "how-it-works"),
    field("p_year", "Starting year", '<select id="f-p_year" name="year" aria-describedby="msg-p_year"><option>Loading…</option></select>', "period"),
    field("p_cash", "Total available cash ($)", '<input id="f-p_cash" name="cash" required data-money aria-describedby="msg-p_cash">', "cash", "Include money for closing costs."),
    field("p_years", "Investment period", '<select id="f-p_years" name="years" aria-describedby="msg-p_years"></select>', "period"),
    field("p_loan", "Loan type", '<select id="f-p_loan" name="loan" aria-describedby="msg-p_loan"><option value="conventional">Conventional</option><option value="fha">FHA</option><option value="va">VA</option></select>', "loan-types"),
    field("p_term", "Loan term (years)", '<select id="f-p_term" name="term" aria-describedby="msg-p_term">' + "".join(f'<option value="{t}"{" selected" if t == 30 else ""}>{t}-year fixed</option>' for t in range(5, 55, 5)) + '</select>', "loan-terms"),
]) + """
</div>
<p id="dataRange" class="note" role="status">Checking which dates have data…</p>
<p id="primaryStatus" class="status" role="status" aria-live="polite"></p>
</form>
<form id="assumptions" class="card" novalidate aria-labelledby="assumptionsHeading">
<div class="card-head"><h2 id="assumptionsHeading">Assumptions</h2>
<p id="filledNote">Every assumption is filled in from market data for your details and marked System value. Run the comparison now, or open Change assumptions to adjust any value first.</p></div>
<details class="assumption-details" id="assumptionDetails"><summary>Change assumptions (optional) <span class="badge optional" id="assumptionCount" hidden></span></summary>
""" + '<div class="assumption-groups">\n' + "\n".join([
    group("Monthly budget", [
        '<div class="field budget-field"><label class="check" for="f-use_budget"><input type="checkbox" id="f-use_budget" name="use_budget" aria-controls="budgetBox"> '
        'Use a monthly budget for housing and investing</label>'
        '<div id="budgetBox" class="budget-box" hidden><label for="f-monthly_budget" id="budgetLabel">Starting monthly budget ($)</label>'
        '<input id="f-monthly_budget" name="monthly_budget" inputmode="decimal" autocomplete="off" data-money-min="1" data-money-max="10000000" aria-describedby="msg-monthly_budget budgetNote">'
        '<p id="msg-monthly_budget" class="field-msg"></p>'
        '<label class="check" for="f-budget_inflation"><input type="checkbox" id="f-budget_inflation" name="budget_inflation" checked aria-controls="budgetGrowthBox"> '
        'Increase the budget with inflation each year</label>'
        '<div id="budgetGrowthBox" class="budget-growth" hidden><label for="f-budget_growth">Annual increase (%)</label>'
        '<input id="f-budget_growth" name="budget_growth" type="number" inputmode="decimal" min="-20" max="50" step="0.1" placeholder="0 (fixed)" aria-describedby="msg-budget_growth">'
        '<p id="msg-budget_growth" class="field-msg"></p></div>'
        '<p id="budgetNote" class="note">Housing is paid from the budget and the remainder is invested. A shortfall is drawn from investments and can produce a negative balance. ' + info("budget", "Monthly budget") + '</p></div></div>',
    ]),
    group("Property", [
        field("price_tier", "Home price level", '<select id="f-price_tier" name="price_tier" aria-describedby="msg-price_tier"><option value="middle">Middle</option><option value="lower">Lower</option><option value="upper">Upper</option></select>', "home-price", "Changing the level updates the home price."),
        assumption("price_override", "Home price ($)", "home-price", "money"),
    ]),
    group("Financing", [assumption("rate_override", "Mortgage rate (%)", "loan-terms", hi=30)]),
    group("Purchase costs", [assumption("closing", "Closing costs (% of price)", "down-payment", hi=20)]),
    group("Renting costs", [
        assumption("rent_override", "Monthly rent ($)", "rent", "money"),
        assumption("renter_insurance", "Renters insurance ($ a year)", "rent", "money"),
    ]),
    group("Ownership costs", [
        assumption("tax", "Property tax (% a year)", "property-tax", hi=10),
        assumption("insurance", "Home insurance ($ a year)", "insurance-upkeep", "money"),
        assumption("maintenance", "Upkeep (% a year)", "insurance-upkeep", hi=10),
    ]),
    group("Selling and investing", [
        field("years_in_home", "Years in the home", '<select id="f-years_in_home" name="years_in_home" aria-describedby="msg-years_in_home"><option value="">Whole period</option></select>', "selling", "Sell earlier and invest the money for the rest of the period."),
        assumption("selling", "Selling costs (% of price)", "selling", hi=20),
        '<div class="field"><div class="field-label"><span>Investment returns</span><span class="grow"></span>' + info("investing", "Investment returns") + '</div><p class="note">Money not spent on housing earns the total stock market return for each month.</p></div>',
    ]),
]) + """
</div>
</details>
<div class="actions"><button class="btn btn-primary" type="submit" id="runComparison">Run comparison</button></div>
<p id="status" class="status" role="status" aria-live="polite"></p>
<p class="note">Your inputs stay in this browser tab and are cleared after 45 minutes without activity. Do not enter personal information.</p>
</form>
</div>
<aside id="livePreview" class="card live-preview" aria-label="What you are testing" hidden></aside>
</div>
""" + message_box("inputError", "Input error", '<p>These values need attention before you run the comparison:</p>\n<ul class="plain" id="inputErrorList"></ul>', "Return to the form") + "\n" + message_box("coverageLimit", "Coverage limitation", '<p id="coverageText"></p>', "Return to the comparison")

RESULTS = """
<section class="card" id="noResults" hidden>
<div class="card-head"><h2>No comparison yet</h2><p>Run a comparison first. Its results appear here.</p></div>
<div class="actions"><a class="btn btn-primary" href="compare.html">Start comparison</a></div>
</section>
<div id="report" class="content-stack" hidden>
<p class="message warn" id="prototypeNote" role="note" hidden></p>
<section class="card" aria-labelledby="summaryHeading">
<div class="card-head"><h2 id="summaryHeading">Results summary <span class="badge optional" id="runBadge"></span></h2><p id="scenarioContext"></p></div>
<p id="headline" class="headline"></p>
<div id="metrics" class="metrics"></div>
<div id="picture"></div>
<div id="notices" class="content-stack"></div>
<p class="note" id="explanation"></p>
<div class="actions">
<a class="btn btn-secondary" href="compare.html#assumptionDetails" id="editAssumptions">Change details or assumptions and run again</a>
<button class="btn btn-secondary" type="button" id="exportYearly">Download yearly table (CSV)</button>
<a class="btn btn-secondary" href="data-used.html" id="viewDataUsed">See the data used</a>
<a class="btn btn-primary" href="report.html" id="downloadReport">Download PDF report</a>
</div>
<div class="saved-runs" id="savedRuns" hidden><h3 id="savedHeading">Saved results <span class="badge" id="runCount"></span></h3>
<ul class="run-list" id="runList" aria-labelledby="savedHeading"></ul>
<p class="note run-again-note">Each time you change a detail or assumption and run again, the result is saved here for this session (up to 5; the oldest is replaced). Delete a result to remove it from this list and from side-by-side comparison.</p></div>
<div class="compare-with" id="compareWith"><strong>Run side by side</strong>
<label for="compareRunA">Run 1</label><select id="compareRunA"></select>
<label for="compareWithRun">Run 2</label><select id="compareWithRun"></select>
<a class="btn btn-primary" id="compareWithGo" href="runs.html">View side by side</a></div>
<p id="actionStatus" class="status" role="status" aria-live="polite"></p>
<p class="note">Does a number look wrong? <a href="problem.html?about=results">Report a problem</a> and say which run and which value.</p>
</section>
<section class="card plain-card" id="plainWords" aria-labelledby="plainHeading" hidden>
<div class="card-head"><h2 id="plainHeading">In plain words</h2><p>What this comparison found, explained without jargon. Every number comes from this run.</p></div>
<div id="plainStory" class="plain-story"></div>
</section>
<section class="card" id="details" aria-labelledby="detailsHeading">
<div class="card-head"><h2 id="detailsHeading">Both paths by year</h2><p id="detailsNote">Select a tab. Each graph is followed by its table.</p></div>
<div class="segmented" role="tablist" aria-label="Result details"><button type="button" role="tab" id="tab-overview" aria-controls="panel" aria-selected="true">Overview</button><button type="button" role="tab" id="tab-housing" aria-controls="panel" aria-selected="false" tabindex="-1">Housing costs</button><button type="button" role="tab" id="tab-investments" aria-controls="panel" aria-selected="false" tabindex="-1">Investments</button><button type="button" role="tab" id="tab-equity" aria-controls="panel" aria-selected="false" tabindex="-1">Home equity</button><button type="button" role="tab" id="tab-market" aria-controls="panel" aria-selected="false" tabindex="-1">Market data</button></div>
<div class="tab-panel" id="panel" role="tabpanel" aria-labelledby="tab-overview">
<div class="card-head"><h3 id="panelTitle"></h3><p class="note panel-note"><span id="panelNote"></span> <button type="button" class="icon-btn" data-term="chart-results" aria-label="How to read the results charts">i</button></p></div>
<div class="chart-styles segmented" role="group" aria-label="Chart type"><button type="button" id="style-line" aria-pressed="true">Line</button><button type="button" id="style-area" aria-pressed="false">Area</button><button type="button" id="style-bars" aria-pressed="false">Bars by year</button><button type="button" id="style-pie" aria-pressed="false">Pie</button></div>
<div id="marketPicker" class="field" hidden><label for="marketSeries" class="field-label">Market series</label>
<select id="marketSeries"><option value="home">Home value</option><option value="rent">Rent</option><option value="stock">Stock market return</option><option value="cpi">Consumer Price Index</option></select></div>
<div class="chart" id="chart"></div>
<p class="readout" id="readout" aria-live="polite"></p>
<div id="legend"></div>
<div class="table-tools"><span class="table-title"><strong id="tableTitle"></strong> <button type="button" class="icon-btn" data-term="table-results" aria-label="How to read the results table">i</button></span>
<div class="segmented" role="group" aria-label="Table rows"><button type="button" id="rows-year" aria-pressed="true">Yearly</button><button type="button" id="rows-month" aria-pressed="false">Monthly</button></div></div>
<div id="table" class="table-wrap" tabindex="0" role="region" aria-labelledby="tableTitle"></div>
<p class="note">All amounts are nominal dollars: a dollar in a later year buys less than a dollar today.</p>
</div>
</section>
</div>
"""

RUNS = """
<section class="card" id="noRuns" hidden>
<div class="card-head"><h2>No runs yet</h2><p>Run a comparison first, then edit the assumptions and run it again to compare the two.</p></div>
<div class="actions"><a class="btn btn-primary" href="compare.html">Start comparison</a></div>
</section>
<section class="card" id="sideBySide" aria-labelledby="runsHeading" hidden>
<div class="card-head"><h2 id="runsHeading">Two runs side by side <span class="badge" id="runCount"></span></h2><p>Pick any two saved results to see them side by side. To remove a result, delete it under Saved results on the Results page.</p></div>
<p class="message warn" id="prototypeNote" role="note" hidden></p>
<div class="fields two">
<div class="field"><label class="field-label" for="firstRun">First run</label><select id="firstRun"></select></div>
<div class="field"><label class="field-label" for="secondRun">Second run</label><select id="secondRun"></select></div>
</div>
<p class="note" id="runsNote"></p>
<div id="runsTable" class="table-wrap" tabindex="0" role="region" aria-label="Runs side by side"></div>
<div class="actions"><a class="btn btn-primary" href="results.html">Back to results</a></div>
</section>
"""

REPORT = """
<section class="card" id="noReport" hidden>
<div class="card-head"><h2>No comparison yet</h2><p>Run a comparison first. Its report appears here.</p></div>
<div class="actions"><a class="btn btn-primary" href="compare.html">Start comparison</a></div>
</section>
<section class="card report-page" id="reportCard" aria-labelledby="reportHeading" hidden>
<div class="card-head"><h2 id="reportHeading">PDF report</h2><p>Your inputs, assumptions, results, yearly values, data sources and limits.</p></div>
<p class="message warn" id="prototypeNote" role="note" hidden></p>
<div class="report-preview" id="reportBody" tabindex="0"></div>
<div class="actions">
<button class="btn btn-primary" type="button" id="savePdf">Save PDF</button>
<a class="btn btn-secondary" href="data-used.html">See the data used</a>
<button class="btn btn-secondary" type="button" id="doneReport">Done</button>
</div>
<p id="reportStatus" class="status" role="status" aria-live="polite"></p>
</section>
"""

SURVEY = """
<section class="card" aria-labelledby="surveyHeading">
<div class="card-head"><h2 id="surveyHeading">Were these results easy to understand?</h2>
<p>This question is optional. Only your answer and the time are stored, with nothing that identifies you.</p></div>
<form id="survey" class="content-stack">
<fieldset class="choice-group"><legend class="field-label">Your answer</legend>
<label class="check"><input type="radio" name="answer" value="yes" checked> Yes</label>
<label class="check"><input type="radio" name="answer" value="partly"> Partly</label>
<label class="check"><input type="radio" name="answer" value="no"> No</label>
</fieldset>
<div class="actions"><button class="btn btn-primary" type="submit" id="submitSurvey">Submit</button><button class="btn btn-secondary" type="button" id="skipSurvey">Skip</button></div>
<p id="surveyStatus" class="status" role="status" aria-live="polite"></p>
</form>
</section>
"""

LEARN = """
<section class="card" aria-label="Find a topic">
<form id="learnForm" class="toolbar" role="search">
<div class="field"><label class="field-label" for="learnSearch">Search topics</label><input id="learnSearch" type="search" placeholder="For example: down payment, forecast, equity" autocomplete="off"></div>
<div class="field"><label class="field-label" for="learnOrganize">Organize by</label><select id="learnOrganize"><option value="topic">Topic</option><option value="stage">Comparison step</option></select></div>
</form>
<p id="learnCount" class="note" role="status" aria-live="polite"></p>
</section>
<div id="learnList" class="learn-list"></div>
"""

STATUS = """
<section class="board" aria-labelledby="boardHeading">
<div class="board-head"><div><h2 id="boardHeading">System status</h2><p id="pageStatus" role="status">Checking every part of Market Mirror…</p></div>
<button type="button" class="icon-btn" data-term="status-lights" aria-label="What the lights mean">i</button></div>
<ul class="lights" aria-label="System lights">
<li class="light" data-light="site" data-state="checking"><span class="lamp" aria-hidden="true"></span><span class="light-text"><strong>Website</strong><span class="light-detail">Checking…</span></span></li>
<li class="light" data-light="server" data-state="checking"><span class="lamp" aria-hidden="true"></span><span class="light-text"><strong>Server</strong><span class="light-detail">Checking…</span></span></li>
<li class="light" data-light="database" data-state="checking"><span class="lamp" aria-hidden="true"></span><span class="light-text"><strong>Database</strong><span class="light-detail">Checking…</span></span></li>
<li class="light" data-light="data" data-state="checking"><span class="lamp" aria-hidden="true"></span><span class="light-text"><strong>Market data</strong><span class="light-detail">Checking…</span></span></li>
<li class="light" data-light="model" data-state="checking"><span class="lamp" aria-hidden="true"></span><span class="light-text"><strong>Forecast model</strong><span class="light-detail">Checking…</span></span></li>
</ul>
<p class="board-meta" id="boardMeta"></p>
</section>
<section class="card" aria-labelledby="maintenanceHeading"><div class="card-head"><h2 id="maintenanceHeading">Scheduled maintenance</h2></div><div id="maintenance"><p>Loading…</p></div></section>
<section class="card" aria-labelledby="chartsHeading"><div class="card-head"><h2 id="chartsHeading">What the comparisons are based on</h2>
<p>The last years of real data (solid) and the approved forecast (dashed, with its likely range shaded). Point at a chart, or tap it, to read a month. Each <strong>i</strong> explains how to read it.</p></div>
<div class="board-grid">
<article class="board-panel"><div class="panel-head"><h3>Home values</h3><button type="button" class="icon-btn" data-term="chart-history" aria-label="How to read home values">i</button></div><p class="takeaway" id="chartHomeTakeaway">Loading…</p><div class="spark" id="chartHome" role="img" aria-label="Home values"></div><p class="readout" id="chartHomeReadout" aria-live="polite"></p></article>
<article class="board-panel"><div class="panel-head"><h3>Rent</h3><button type="button" class="icon-btn" data-term="chart-history" aria-label="How to read rent">i</button></div><p class="takeaway" id="chartRentTakeaway">Loading…</p><div class="spark" id="chartRent" role="img" aria-label="Rent"></div><p class="readout" id="chartRentReadout" aria-live="polite"></p></article>
<article class="board-panel"><div class="panel-head"><h3>30-year mortgage rate</h3><button type="button" class="icon-btn" data-term="chart-rates" aria-label="How to read 30-year mortgage rate">i</button></div><p class="takeaway" id="chartRateTakeaway">Loading…</p><div class="spark" id="chartRate" role="img" aria-label="30-year mortgage rate"></div><p class="readout" id="chartRateReadout" aria-live="polite"></p></article>
<article class="board-panel"><div class="panel-head"><h3>Stock market returns</h3><button type="button" class="icon-btn" data-term="chart-returns" aria-label="How to read stock market returns">i</button></div><p class="takeaway" id="chartStockTakeaway">Loading…</p><div class="spark" id="chartStock" role="img" aria-label="Stock market returns"></div><p class="readout" id="chartStockReadout" aria-live="polite"></p></article>
</div></section>
<section class="card" aria-labelledby="freshHeading"><div class="card-head"><h2 id="freshHeading">How current the data is <button type="button" class="icon-btn" data-term="chart-freshness" aria-label="How to read data freshness">i</button></h2><p id="updated"></p></div>
<div id="freshness" class="freshness"></div></section>
<section class="card" aria-labelledby="modelHeading"><div class="card-head"><h2 id="modelHeading">Forecast accuracy <button type="button" class="icon-btn" data-term="chart-accuracy" aria-label="How to read forecast accuracy">i</button></h2><p id="modelNote"></p></div>
<div id="accuracy" class="accuracy"></div></section>
<section class="card" aria-labelledby="madeHeading"><div class="card-head"><h2 id="madeHeading">How the forecast model was made <button type="button" class="icon-btn" data-term="model-made" aria-label="About the forecast model">i</button></h2>
<p>Openly: what goes in, how it was trained, and how it did on months it never saw. Estimated values are never used to train or test it.</p></div>
<div id="modelMade"><p>Loading…</p></div></section>
"""

PROBLEM = """
<section class="card" aria-labelledby="problemHeading">
<div class="card-head"><h2 id="problemHeading">Report a problem</h2><p>Tell us what went wrong. Do not include personal or financial information.</p></div>
<form id="problem" class="content-stack" novalidate>
<div class="field"><label class="field-label" for="problemCategory">Type of problem</label>
<select id="problemCategory" name="category"><option value="general">General</option><option value="calculation">A result looks wrong</option><option value="data">Data or dates</option><option value="accessibility">Accessibility</option></select></div>
<div class="field"><label class="field-label" for="problemMessage">What happened?</label>
<textarea id="problemMessage" name="message" maxlength="2000" required aria-describedby="problemStatus"></textarea></div>
<div class="actions"><button class="btn btn-primary" type="submit" id="submitProblem">Submit</button></div>
<p id="problemStatus" class="status" role="status" aria-live="polite"></p>
</form>
</section>
""" + message_box("reportReceived", "Report received", '<p>Thank you. Your report was received and will be reviewed by an administrator.</p>\n<p class="note" id="receivedNote" hidden></p>', "Close")

CREDITS = """
<section class="card credits" aria-labelledby="dataHeading">
<div class="card-head"><h2 id="dataHeading">Where the data comes from</h2>
<p>Market Mirror uses public data from the organizations below. It is not affiliated with, sponsored by or endorsed by any of them.</p></div>
<dl class="credit-list">
<dt>Home values and rents</dt>
<dd>Data provided by <a href="https://www.zillow.com/research/data/">Zillow Research</a>: the Zillow Home Value Index (ZHVI) and the Zillow Observed Rent Index (ZORI) for San Diego, CA. Zillow makes this data free for public use and requires clear credit to Zillow.</dd>
<dt>Mortgage rates</dt>
<dd>Freddie Mac, Primary Mortgage Market Survey® (PMMS®): 30-Year and 15-Year Fixed Rate Mortgage Averages in the United States (MORTGAGE30US, MORTGAGE15US), retrieved from <a href="https://fred.stlouisfed.org/series/MORTGAGE30US">FRED, Federal Reserve Bank of St. Louis</a>. These series are copyrighted by Freddie Mac.</dd>
<dt>Inflation</dt>
<dd>U.S. Bureau of Labor Statistics, Consumer Price Index for All Urban Consumers, retrieved from <a href="https://fred.stlouisfed.org/">FRED, Federal Reserve Bank of St. Louis</a>. See also <a href="https://www.bls.gov/cpi/">bls.gov/cpi</a>.</dd>
<dt>House Price Index</dt>
<dd>Federal Housing Finance Agency, <a href="https://www.fhfa.gov/data/hpi">House Price Index</a>.</dd>
<dt>Stock market returns</dt>
<dd>Robert J. Shiller, <a href="http://www.econ.yale.edu/~shiller/data.htm">U.S. Stock Markets 1871–Present and CAPE Ratio</a>, Yale University, the data used in his book <cite>Irrational Exuberance</cite>.</dd>
</dl>
<p class="note">Forecasts and estimated months are made by Market Mirror from this data. They are not published by these organizations, and any errors in them are ours.</p>
</section>
<section class="card credits" aria-labelledby="softwareHeading">
<div class="card-head"><h2 id="softwareHeading">Open-source software</h2>
<p>The Market Mirror server is built with these open-source projects. Each is used under its own license; the full license texts come with each package. The public website itself uses no third-party code.</p></div>
<div class="table-wrap" tabindex="0" role="region" aria-label="Open-source software and licenses"><table>
<caption class="visually-hidden">Open-source software and licenses</caption>
<thead><tr><th scope="col">Software</th><th scope="col">Used for</th><th scope="col">License</th></tr></thead><tbody>
<tr><td>Python</td><td>The server's programming language</td><td>Python Software Foundation License</td></tr>
<tr><td>FastAPI and Starlette</td><td>The web server and its pages</td><td>MIT; BSD 3-Clause</td></tr>
<tr><td>Uvicorn</td><td>Running the web server</td><td>BSD 3-Clause</td></tr>
<tr><td>Pydantic</td><td>Checking the values sent to the server</td><td>MIT</td></tr>
<tr><td>SQLAlchemy and PyMySQL</td><td>The database connection</td><td>MIT</td></tr>
<tr><td>MySQL Community Server</td><td>The database</td><td>GPL v2 (with the FOSS exception for client use)</td></tr>
<tr><td>pandas and NumPy</td><td>Preparing the market data</td><td>BSD 3-Clause</td></tr>
<tr><td>PyTorch</td><td>Training the forecasting model (LSTM)</td><td>BSD-style license</td></tr>
<tr><td>Requests</td><td>Downloading the data</td><td>Apache 2.0</td></tr>
<tr><td>xlrd and openpyxl</td><td>Reading spreadsheet data files</td><td>BSD; MIT</td></tr>
<tr><td>ReportLab</td><td>Making the PDF report</td><td>BSD</td></tr>
<tr><td>cryptography</td><td>Sign-in security</td><td>Apache 2.0 or BSD 3-Clause</td></tr>
<tr><td>Segno</td><td>The QR code for the authenticator app</td><td>BSD 3-Clause</td></tr>
<tr><td>python-dotenv and filelock</td><td>Server settings and safe file access</td><td>BSD 3-Clause; Unlicense</td></tr>
<tr><td>nginx</td><td>Secure web traffic to the server</td><td>BSD 2-Clause</td></tr>
</tbody></table></div>
<p class="note">Used only for testing, and not part of the running site: pytest (MIT), httpx (BSD 3-Clause), Playwright (Apache 2.0) and axe-core (Mozilla Public License 2.0).</p>
</section>
<section class="card credits" aria-labelledby="artHeading">
<div class="card-head"><h2 id="artHeading">Images, fonts and this project</h2></div>
<p>The Market Mirror logo and the home page illustration were made for this project. Text uses the fonts already on your device (such as Segoe UI or your system font); no fonts are downloaded.</p>
<p>Market Mirror is a CSC 687 capstone project by Jeremy Sherman, Clint Woods and Brian Phillips. © 2026 the Market Mirror team. It is an educational simulator, not financial, legal or tax advice.</p>
<p>Questions about these credits? <a href="problem.html">Report a problem</a>.</p>
</section>
"""

DATA_USED = """
<section class="card" id="noData" hidden>
<div class="card-head"><h2>No comparison yet</h2><p>Run a comparison first. The data it used appears here.</p></div>
<div class="actions"><a class="btn btn-primary" href="compare.html">Start comparison</a></div>
</section>
<section class="card data-used" id="dataUsed" aria-labelledby="dataUsedHeading" hidden>
<div class="card-head"><h2 id="dataUsedHeading">The data behind your comparison</h2>
<p id="dataContext"></p>
<p>Every month of market data this comparison used, where each value came from, and whether it was a real published value, an estimate or a forecast. Each source links to the file Market Mirror downloaded.</p></div>
<div class="segmented series-tabs" role="tablist" aria-label="Market data series" id="seriesTabs"></div>
<div id="seriesPanel" role="tabpanel" aria-labelledby="dataUsedHeading" class="series-panel">
<p class="note" id="seriesNote"></p>
<div class="series-meta"><div class="count-chips" id="seriesCounts"></div>
<ul class="source-files" id="seriesSources" aria-label="Source files"></ul></div>
<div class="chart" id="seriesChart"></div>
<div class="table-tools"><span class="table-title"><strong>Every month used</strong></span>
<div class="segmented" role="group" aria-label="Show months"><button type="button" id="filter-all" aria-pressed="true">All</button><button type="button" id="filter-Historical" aria-pressed="false">Real</button><button type="button" id="filter-Estimated" aria-pressed="false">Estimated</button><button type="button" id="filter-Forecast" aria-pressed="false">Forecast</button></div></div>
<div id="seriesTable" class="table-wrap" tabindex="0" role="region" aria-label="Every month used"></div>
</div>
<div class="actions"><button class="btn btn-secondary" type="button" id="downloadData">Download all data used (CSV)</button><a class="btn btn-primary" href="results.html">Back to results</a></div>
<p class="note">Real values are copied from the downloaded files without change. Estimated months fill gaps where a source has no published value, and forecast months come from the forecasting model; both are labeled everywhere they appear.</p>
</section>
"""

PAGES = (
    ("index.html", "Home", "Should you buy a home, or rent and invest the difference?", "HomePage", HOME, "index.html"),
    ("compare.html", "Comparison", "Comparison", "AssumptionsPage", ASSUMPTIONS, "compare.html"),
    ("results.html", "Results", "Results", "ResultsPage", RESULTS, "results.html"),
    ("runs.html", "Side-by-side view", "Side-by-side view", "SideBySidePage", RUNS, "results.html"),
    ("report.html", "PDF report", "PDF report", "ReportPage", REPORT, "results.html"),
    ("survey.html", "Survey question", "Survey question", "SurveyPage", SURVEY, "results.html"),
    ("learn.html", "Learning resources", "Learning resources", "LearnPage", LEARN, "learn.html"),
    ("status.html", "Status", "Status", "StatusPage", STATUS, "status.html"),
    ("problem.html", "Report a problem", "Report a problem", "ProblemPage", PROBLEM, "problem.html"),
    ("credits.html", "Credits and licenses", "Credits and licenses", "CreditsPage", CREDITS, "credits.html"),
    ("data-used.html", "Data used", "Data used", "DataUsedPage", DATA_USED, "results.html"),
)

for row in PAGES:
    page(*row)
# Comparison inputs and assumptions are one page now; an old link to assumptions.html opens it with Change assumptions open.
(OUT / "assumptions.html").write_text('<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><title>Comparison | Market Mirror</title>'
                                      '<meta http-equiv="refresh" content="0; url=compare.html#assumptionDetails">'
                                      '<link rel="canonical" href="compare.html"></head><body><p><a href="compare.html#assumptionDetails">Open the comparison</a></p></body></html>\n', encoding="utf-8")
print(sorted(p.name for p in OUT.glob("*.html")))
