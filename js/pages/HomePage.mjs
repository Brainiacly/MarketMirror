import { PublicPage } from "../core/PublicPage.mjs";

export class HomePage extends PublicPage {
  start() {
    const params = new URLSearchParams(this.window.location.search || "");
    if (params.get("expired")) {
      this.session.clear();
      this.byId("expiredNotice").hidden = false;
      this.byId("closeExpired")?.addEventListener("click", () => { this.byId("expiredNotice").hidden = true; });
      // Take ?expired off the address so a reload does not show the message again.
      try { this.window.history?.replaceState?.(null, "", this.window.location.pathname); } catch { /* not available */ }
    }
  }
}

HomePage.boot();
