import { PublicPage } from "../core/PublicPage.mjs";
import { Format } from "../core/Format.mjs";
import { Overview } from "../components/Overview.mjs";

export class StatusPage extends PublicPage {
  async start() {
    const status = this.byId("pageStatus");
    try {
      await this.api.request("/api/health");
      const data = await this.api.request("/api/public/overview");
      status.textContent = "Market Mirror is running.";
      status.className = "message success";
      this.byId("maintenance").innerHTML = Overview.maintenanceList(data.maintenance);
      this.byId("updated").textContent = data.updated ? `Data last published ${Format.displayDates(data.updated.slice(0, 10))}.` : "Data has not been published yet.";
      this.byId("sources").innerHTML = Overview.sourcesTable(data.sources);
      this.byId("model").innerHTML = Overview.modelSummary(data.model);
    } catch (error) {
      status.textContent = `Market Mirror could not be reached. ${error.message}`;
      status.className = "message error";
    }
  }
}

StatusPage.boot();
