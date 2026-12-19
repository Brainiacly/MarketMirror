import { PublicPage } from "../core/PublicPage.mjs";
import { Html } from "../core/Html.mjs";
import { Format } from "../core/Format.mjs";

export class HomePage extends PublicPage {
  async start() {
    const params = new URLSearchParams(this.window.location.search || "");
    if (params.get("expired")) {
      this.session.clear();
      this.byId("expiredNotice").hidden = false;
      this.byId("closeExpired")?.addEventListener("click", () => { this.byId("expiredNotice").hidden = true; });
      // Take ?expired off the address so a reload does not show the message again.
      try { this.window.history?.replaceState?.(null, "", this.window.location.pathname); } catch { /* not available */ }
    }
    try {
      const data = await this.api.request("/api/data");
      const upcoming = data.maintenance || [];
      this.byId("maintenanceNotice").hidden = !upcoming.length;
      this.byId("maintenanceNotice").innerHTML = upcoming.map((n) => `<p><strong>${n.active ? "Maintenance in progress" : "Scheduled maintenance"}:</strong> ${Html.escape(Format.displayDates(n.starts_at))} to ${Html.escape(Format.displayDates(n.ends_at))} (UTC). ${Html.escape(n.message)}</p>`).join("");
    } catch {
      this.byId("maintenanceNotice").hidden = true;
    }
  }
}

HomePage.boot();
