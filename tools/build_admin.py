import pathlib
import re
import sys
from string import Template

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import admin_ui as ui
from layout import ACTIVE_LAYOUT

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "admin"
SHELL = Template((pathlib.Path(__file__).parent / "templates" / "admin_shell.html").read_text(encoding="utf-8"))
HOME_LINK = '<a class="top-link" href="../index.html">Home</a>'
LAYOUTS = {
    "diagram": {"signed_in": "", "signed_out": ""},
    "v2": {"signed_in": HOME_LINK, "signed_out": HOME_LINK},
}
TOKEN = "prototype"
EMPTY = "—"
EXAMPLE = ui.status_tag("Example row", "neutral")
SECTIONS = (("dashboard", "index.html", "Dashboard", "▦"), ("data", "data-updates.html", "Data updates", "⇅"),
            ("held", "held-revisions.html", "Held revisions", "∥"), ("models", "models.html", "Models", "◈"),
            ("tests", "tests-logs.html", "Tests and logs", "✓"), ("alerts", "alerts.html", "Alerts", "!"),
            ("settings", "settings.html", "Settings", "⚙"), ("accounts", "accounts.html", "Accounts", "☺"),
            ("backups", "backup-restore.html", "Backup and restore", "⟲"))
DAYS = ("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday")
SOURCES = ("Home values (lower price level)", "Home values (middle price level)", "Home values (upper price level)", "Rent",
           "30-year mortgage rate", "15-year mortgage rate", "Consumer Price Index", "Stock market total returns", "FHFA House Price Index")
FIELDS = (("epochs", "Most training passes (epochs)", 1, 5000, 1, 300), ("learning_rate", "Learning rate", .000001, .1, "any", .001),
          ("hidden", "Hidden units per layer", 8, 256, 1, 64), ("layers", "LSTM layers", 1, 4, 1, 2),
          ("lookback", "Months of history per forecast (lookback)", 2, 600, 1, 24), ("patience", "Stop after this many passes without improvement", 1, 2000, 1, 40))
LOGS = (("operations", "Operations log"), ("pipeline", "Data and model jobs"), ("tests", "Test runs"))
CODE = '<input name="code" autocomplete="one-time-code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required>'




def render(name, title, body, active=None, signed_in=True):
    extra = LAYOUTS[ACTIVE_LAYOUT]
    if signed_in:
        links = "".join(f'<a href="{href}" title="{label}"{" aria-current=\"page\"" if key == active else ""}><span class="icon" aria-hidden="true">{icon}</span>'
                        f'<span class="label">{label}</span></a>' for key, href, label, icon in SECTIONS)
        sidebar = ('<aside class="sidebar" id="sidebar"><button class="sidebar-toggle" type="button" id="sidebarToggle" aria-expanded="true" aria-controls="sidebarNav">'
                   '<span class="icon" aria-hidden="true">«</span><span class="label">Collapse sidebar</span></button>'
                   f'<nav id="sidebarNav" aria-label="Administration">{links}</nav></aside>')
        account = extra["signed_in"] + '<span class="who">Signed in as administrator</span>' + ui.form("logout", TOKEN, "Sign out", style="secondary")
        layout, home = "with-sidebar", "index.html"
    else:
        sidebar, account, layout, home = "", extra["signed_out"], "no-sidebar", "../index.html"
    html = SHELL.substitute(title=ui.escape(title), sidebar=sidebar, account=account, body=body, layout=layout, home=home)
    html = html.replace('<input type="hidden" name="token" value="prototype">', "")
    html = re.sub(r'<form method="post" action="/admin/([^"]+)"', r'<form method="post" action="#" data-week="4" data-action="\1"', html)
    (OUT / name).write_text(html, encoding="utf-8", newline="\n")


def stat(label, value, kind, href):
    return f'<a class="stat {kind}" href="{href}"><span class="stat-label">{label}</span><strong>{value}</strong></a>'


def confirm(title, message, label, danger=True):
    return (title, message, label, danger)


def settings_form(action, label, controls):
    html = ui.form(action, TOKEN, label, controls)
    button = f'<button class="btn btn-primary">{label}</button>'
    return html.replace(button, f'<div class="actions">{button}<button class="btn btn-secondary" type="reset">Cancel</button></div>', 1)


def example_note():
    return '<p class="note">Rows marked Example row show where real entries appear starting in Week 4.</p>'


def dashboard():
    cards = [("Data updates", "Not yet", "neutral", "data-updates.html"), ("Held revisions", "0 waiting", "ok", "held-revisions.html"),
             ("Models", "None approved", "warn", "models.html"), ("Tests and logs", "No runs yet", "neutral", "tests-logs.html"),
             ("Alerts", "0 open", "ok", "alerts.html"), ("Settings", "Monthly update on day 5", "neutral", "settings.html"),
             ("Accounts", "1 administrator", "neutral", "accounts.html"), ("Backup and restore", "No backups yet", "neutral", "backup-restore.html")]
    body = ui.heading("Dashboard", "Select a window to open it.")
    body += '<div class="cards">' + "".join(stat(*c) for c in cards) + "</div>"
    render("index.html", "Dashboard", body, "dashboard")


def data_updates():
    rows = [[ui.escape(name), "Not yet", EMPTY, "Not yet", "0"] for name in SOURCES]
    body = ui.heading("Data updates", "Published data version: Not yet.")
    body += ui.card("Start a data update", ui.actions(ui.form("job/update", TOKEN, "Update data")),
                    note="Downloads and checks every source, backs up the database and republishes the data. Large changes to past values are held for review in Held revisions.")
    body += ui.card("Market data sources", ui.table(["Source", "Latest download", "Date range", "Latest check", "Estimated months"], rows, "Market data sources"))
    render("data-updates.html", "Data updates", body, "data")


def held_revisions():
    buttons = ui.actions(
        ui.form("data/revisions/accept", TOKEN, "Accept", style="primary", confirm=confirm("Accept this revision?", "The new value replaces the verified value. The previous value is kept in the record.", "Accept", False)),
        ui.form("data/revisions/reject", TOKEN, "Reject", style="danger", confirm=confirm("Reject this revision?", "The verified value is kept and the new value is discarded.", "Reject")))
    rows = [[EXAMPLE, EMPTY, EMPTY, EMPTY, EMPTY, buttons]]
    body = ui.heading("Held revisions", "Large changes to past values wait here until you accept or reject them.")
    body += ui.card("Revisions waiting for review", ui.table(["Source", "Month", "Verified value", "New value", "Change", "Actions"], rows, "Held revisions") + example_note())
    render("held-revisions.html", "Held revisions", body, "held")


def models():
    body = ui.heading("Models", "A series uses the LSTM only when its tested error is below the baseline and within the limit: "
                      "5% for home values and 6% for rent 12 months ahead, and 4 percentage points for monthly stock returns (Table 10). "
                      "A candidate is used only after its tests pass and you approve it.")
    body += '<h2 class="section-title">Approved model</h2>' + ui.message("No model is approved yet. Train a model, evaluate it and approve it.", "warn")
    decide = ui.actions(
        ui.form("models/approve", TOKEN, "Approve", confirm=confirm("Approve this model?", "Forecasts will come from this model. The current approved model moves to the history.", "Approve", False)),
        ui.form("models/reject", TOKEN, "Reject", style="danger", confirm=confirm("Reject this model?", "The candidate is discarded. The approved model stays in use.", "Reject")))
    body += ui.card("Candidates to evaluate", ui.table(["Candidate", "Trained", "Home values error", "Rent error", "Stock returns error", "Tests", "Actions"],
                                                     [[EXAMPLE, EMPTY, EMPTY, EMPTY, EMPTY, EMPTY, decide]], "Candidates") + example_note())
    body += ui.card("Train a new model", ui.actions(ui.form("job/train", TOKEN, "Train model")),
                    note="Training uses a copy of the verified data. The approved model stays in use until you approve a new one.")
    controls = '<div class="fields three">' + "".join(ui.field(label, ui.number(name, lo, hi, value, step)) for name, label, lo, hi, step, value in FIELDS) + "</div>"
    body += ui.card("Training settings", ui.form("models/settings", TOKEN, "Save settings", controls))
    restore = ui.actions(ui.form("models/restore", TOKEN, "Restore", style="secondary", confirm=confirm("Restore this model?", "This earlier model replaces the approved model for all forecasts.", "Restore")))
    body += ui.card("Model history", ui.table(["Version", "Approved", "Retired", "Actions"], [[EXAMPLE, EMPTY, EMPTY, restore]], "Model history") + example_note())
    render("models.html", "Models", body, "models")


def tests_logs():
    categories = ui.table(["Category", "When it runs"], [["Startup tests", "Every time the server starts; the server does not start if one fails."],
                                                        ["Weekly tests", "Every week at the time set in Settings."],
                                                        ["Manual run", "When you select Run all tests."]], "Test categories")
    body = ui.heading("Tests and logs", "Run the automated tests and review the logs.")
    body += ui.card("Run tests", ui.actions(ui.form("tests/run", TOKEN, "Run all tests")) + ui.output("test-output", "No test run yet.", "Latest test run output"), "run")
    body += ui.card("Test categories", categories)
    body += ui.card("Previous runs", "<p>No test runs recorded yet.</p>")
    picker = '<div class="segmented" role="group" aria-label="Logs">' + "".join(
        f'<a href="tests-logs.html#logs"{" aria-current=\"true\"" if key == "operations" else ""}>{label}</a>' for key, label in LOGS) + "</div>"
    body += ui.card("Logs", picker + ui.output("log", "No log entries yet.", LOGS[0][1]), "logs")
    render("tests-logs.html", "Tests and logs", body, "tests")


def alerts():
    body = ui.heading("Alerts", "Alerts need your attention. Clearing an alert removes it from this list only; the event records are kept.")
    clear = ui.actions(ui.form("alerts/clear", TOKEN, "Clear", style="secondary"))
    body += ui.card("Open alerts", ui.table(["Raised", "Alert", "Actions"], [[EMPTY, EXAMPLE, clear]], "Open alerts")
                    + ui.actions(ui.form("alerts/clear-all", TOKEN, "Clear all alerts", style="secondary")) + example_note(), "open")
    body += ui.card("Recent events", "<p>No events yet.</p>")
    render("alerts.html", "Alerts", body, "alerts")


def settings():
    body = ui.heading("Settings", "Changes are checked before they are saved. Cancel restores the saved values.")
    schedule = (ui.check("enabled", "Download and check data each month", True) + ui.check("train", "Train a new candidate after new data loads", True)
                + '<div class="fields four">' + ui.field("Monthly refresh day (1–28)", ui.number("month_day", 1, 28, 5))
                + ui.field("Refresh hour (UTC, 0–23)", ui.number("refresh_hour", 0, 23, 9))
                + ui.field("Weekly test day", '<select name="test_weekday">' + "".join(f'<option value="{i}"{" selected" if i == 6 else ""}>{d}</option>' for i, d in enumerate(DAYS)) + "</select>")
                + ui.field("Weekly test hour (UTC, 0–23)", ui.number("test_hour", 0, 23, 10)) + "</div>")
    body += ui.card("Refresh date and weekly tests", settings_form("settings/schedule", "Save settings", schedule), "schedule")
    body += ui.card("Missing-information limit", settings_form("settings/gaps", "Save settings",
                    ui.field("Longest gap filled by linear interpolation (months, 0–12)", ui.number("consecutive", 0, 12, 3))),
                    note="Gaps longer than this are not filled, and comparisons that need them show a coverage message.")
    body += ui.card("Email notifications", settings_form("settings/email", "Save settings", ui.check("enabled", "Send alerts by email", False))
                    + ui.actions(ui.form("settings/test-email", TOKEN, "Send test email", style="secondary")),
                    note="Alerts always appear in Alerts. Email adds a copy to the administrators' inbox.")
    create = ('<div class="fields two">' + ui.field("Starts (UTC)", '<input type="datetime-local" name="starts_at" required>')
              + ui.field("Ends (UTC)", '<input type="datetime-local" name="ends_at" required>') + "</div>"
              + ui.field("Message shown to users", '<input name="message" maxlength="500" required value="Market Mirror will be briefly unavailable for scheduled maintenance.">'))
    body += ui.card("Maintenance notices", "<p>No maintenance notices are scheduled.</p>" + ui.form("settings/notice", TOKEN, "Schedule notice", create), "notices",
                    note="Notices appear on the public home and status pages.")
    render("settings.html", "Settings", body, "settings")


def accounts():
    body = ui.heading("Accounts", "Each change needs your password and a current authenticator code.")
    rows = [["administrator (you)", ui.status_tag("Active", "ok"), "Today", "Your own account cannot be reset or removed."],
            [EXAMPLE, ui.status_tag("Active", "ok"), EMPTY, EMPTY]]
    body += ui.card("Administrator accounts", ui.table(["Username", "Status", "Last sign-in", "Notes"], rows, "Administrator accounts") + example_note(), "list")
    manage = ('<form method="post" action="/admin/accounts/manage" class="stack">'
              + ui.field("Account", '<select name="username" required><option value="example">Example row</option></select>')
              + ui.security_fields()
              + '<div class="actions"><button class="btn btn-secondary" name="do" value="reset">Reset sign-in</button>'
              + '<button class="btn btn-danger" name="do" value="remove" data-confirm-title="Remove this account?" '
              + 'data-confirm="The administrator can no longer sign in. You cannot remove your own account or the last account." '
              + 'data-confirm-action="Remove account" data-danger>Remove account</button></div></form>')
    body += ui.card("Manage an account", manage, "manage",
                    note="Reset sign-in gives the account a new temporary password; its old password, authenticator and recovery codes stop working.")
    add = ('<form method="post" action="/admin/accounts/add" class="stack">'
           + ui.field("Username (3–32 lowercase letters, digits or underscores)", '<input name="username" pattern="[a-z0-9_]{3,32}" required>')
           + ui.security_fields() + '<div class="actions"><button class="btn btn-primary">Add administrator</button></div></form>')
    body += ui.card("Add an administrator", add, "add", note="Market Mirror shows a temporary password once. It works for 72 hours.")
    codes = ('<form method="post" action="/admin/accounts/recovery-codes" class="stack">' + ui.security_fields()
             + '<div class="actions"><button class="btn btn-secondary">Create recovery codes</button></div></form>')
    body += ui.card("Recovery codes", codes, "codes", note="Creating new codes replaces any codes you have not used.")
    body += ui.card("Your password", ui.form("accounts/password", TOKEN, "Change password", '<div class="fields two">'
                    + ui.field("Current password", '<input name="old" type="password" autocomplete="current-password" required>')
                    + ui.field("New password (at least 15 characters)", '<input name="new" type="password" autocomplete="new-password" minlength="15" maxlength="256" required>') + "</div>", "secondary"))
    render("accounts.html", "Accounts", body, "accounts")


def backup_restore():
    body = ui.heading("Backup and restore", "The database is backed up before every data load and kept for 90 days.")
    body += ui.card("Database backups", ui.table(["Backup", "Created", "Size"], [[EXAMPLE, EMPTY, EMPTY]], "Database backups")
                    + ui.actions(ui.form("backups/create", TOKEN, "Create backup", style="secondary")) + example_note(), "backups")
    restore = ui.field("Backup to restore", '<select name="backup" required><option value="example">Example backup</option></select>') + ui.security_fields()
    body += ui.card("Restore a backup", ui.form("backups/restore", TOKEN, "Restore backup", restore, "danger",
                                                confirm=confirm("Restore this backup?", "The current database is replaced by the backup, then the restore is verified.", "Restore backup")),
                    note="Restoring replaces the current database. Your password and a current code are required.")
    render("backup-restore.html", "Backup and restore", body, "backups")


def signin():
    body = ('<section class="card narrow"><div class="card-head"><h1>Administrator sign-in</h1><p>Enter your username and password. A code from your authenticator app comes next.</p></div>'
            '<form method="post" action="#" id="signinForm" class="stack" novalidate>'
            + ui.field("Username", '<input name="username" autocomplete="username" required>')
            + ui.field("Password", '<input name="password" type="password" autocomplete="current-password" required>')
            + '<p class="message error" id="signinError" role="alert" hidden></p>'
            + ui.actions('<button class="btn btn-primary">Sign in</button>') + "</form>"
            + '<p class="note" id="prototypeHint">Prototype: passwords are checked starting in Week 4. Any username with a password of at least 15 characters signs in; a shorter one counts as a failed attempt.</p></section>'
            + '<dialog id="lockedDialog" aria-labelledby="lockedTitle"><form method="dialog" class="dialog-body"><h2 id="lockedTitle">Sign-in locked</h2>'
            + '<p id="lockedText"></p><div class="actions"><button class="btn btn-primary" value="close">Close</button></div></form></dialog>')
    render("signin.html", "Administrator sign-in", body, signed_in=False)


def two_factor():
    body = ('<section class="card narrow"><div class="card-head"><h1>Two-factor code</h1><p>Enter the 6-digit code from your authenticator app, or one of your recovery codes.</p></div>'
            '<form method="post" action="#" id="codeForm" class="stack" novalidate>'
            + ui.field("Authenticator or recovery code", '<input name="code" autocomplete="one-time-code" maxlength="14" required>')
            + '<p class="message error" id="codeError" role="alert" hidden></p>'
            + ui.actions('<button class="btn btn-primary">Verify</button>') + "</form>"
            + '<p class="note">Prototype: codes are checked starting in Week 4. Any 6-digit code opens the dashboard. '
            + 'An account that still has its temporary password goes to <a href="setup.html" id="firstSignIn">first sign-in setup</a> instead.</p></section>')
    render("two-factor.html", "Two-factor code", body, signed_in=False)


def setup():
    body = ('<section class="card narrow"><div class="card-head"><h1>First sign-in setup</h1>'
            "<p>Welcome. Choose your own password and set up your authenticator. This replaces your temporary password.</p></div>"
            '<form method="post" action="#" id="setupForm" class="stack" novalidate>'
            '<h2>1. Choose your password</h2><div class="fields two">'
            + ui.field("New password (at least 15 characters)", '<input name="new" type="password" autocomplete="new-password" minlength="15" maxlength="256" required>')
            + ui.field("Type it again", '<input name="confirm" type="password" autocomplete="new-password" minlength="15" maxlength="256" required>') + "</div>"
            "<h2>2. Add Market Mirror to your authenticator app</h2>"
            "<p>In Microsoft Authenticator, Google Authenticator or a similar app, add an account and choose to enter a setup key.</p>"
            f'<dl class="facts"><dt>Setup key</dt><dd>{EMPTY}</dd></dl>'
            "<h2>3. Confirm with a code</h2>"
            + ui.field("6-digit code from the app", CODE)
            + "<h2>4. Save your recovery codes</h2>"
            + "<p>Each code works once if you lose your phone. Store them somewhere safe; they are not shown again.</p>"
            + f'<ul class="codes" aria-label="Recovery codes">{"".join(f"<li>{EMPTY}</li>" for _ in range(10))}</ul>'
            + '<p class="message error" id="setupError" role="alert" hidden></p>'
            + ui.actions('<button class="btn btn-primary">Save new password and authenticator</button>') + "</form>"
            + '<p class="note">Prototype: the setup key and recovery codes are created starting in Week 4.</p></section>')
    render("setup.html", "First sign-in setup", body, signed_in=False)


for old in OUT.glob("*.html"):
    old.unlink()
for build in (dashboard, data_updates, held_revisions, models, tests_logs, alerts, settings, accounts, backup_restore, signin, two_factor, setup):
    build()
print(sorted(p.name for p in OUT.iterdir()))
