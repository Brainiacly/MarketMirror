/* /js/core/fallback.js — if this page's scripts cannot run, offer the basic comparison and record what happened (no personal details). */
(function (root) {
  var API = "https://142.44.240.172";
  var doc = root.document;
  var name = (root.location && root.location.pathname.split("/").pop().replace(".html", "")) || "home";
  var page = name === "index" || name === "" ? "home" : name;
  var sent = false;

  function beacon(reason) {
    if (sent) return false;
    sent = true;
    try { new root.Image().src = API + "/api/basic/seen?reason=" + encodeURIComponent(reason) + "&page=" + encodeURIComponent(page); } catch (e) { return false; }
    return true;
  }

  function show(reason) {
    beacon(reason);
    if (!doc || doc.getElementById("mmFallback")) return false;
    var box = doc.createElement("div");
    box.id = "mmFallback";
    box.className = "banner warn fallback-banner";
    box.setAttribute("role", "alert");
    box.innerHTML = "<p><strong>Part of this page did not load.</strong> You can still run a comparison with the "
      + "<a href=\"basic.html\">basic version</a>, which gives the same answer without the interactive charts.</p>";
    var main = doc.getElementById("main") || doc.body;
    if (main && main.insertBefore) main.insertBefore(box, main.firstChild);
    return true;
  }

  function ready() {
    return doc && doc.documentElement && doc.documentElement.getAttribute("data-mm-ready") === "yes";
  }

  root.addEventListener("error", function (event) {
    var target = event && event.target;
    if (target && target.tagName === "SCRIPT") { show("load-failed"); return; }
    if (target && target !== root && target.tagName) return;
    show("script-error");
  }, true);
  root.addEventListener("unhandledrejection", function (event) {
    var reason = event && event.reason;
    if (reason && reason.connection) return;
    show("script-error");
  });
  root.addEventListener("load", function () {
    root.setTimeout(function () { if (!ready()) show("load-failed"); }, 6000);
  });
  root.MarketMirrorFallback = { show: show, beacon: beacon, ready: ready, page: page };
})(typeof window !== "undefined" ? window : globalThis);
