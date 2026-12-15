import { PublicPage } from "../core/PublicPage.mjs";
import { Tabs } from "../components/Tabs.mjs";
import { Overview } from "../components/Overview.mjs";

export class ModelPage extends PublicPage {
  async start() {
    const tabs = new Tabs(this.document, this.byId("modelTabs")).start(this.window.location.hash);
    this.window.addEventListener("hashchange", () => tabs.select(this.window.location.hash.slice(1)));
    try {
      const data = await this.api.request("/api/public/overview");
      this.byId("sourceTable").innerHTML = Overview.sourcesTable(data.sources);
      this.byId("modelInfo").innerHTML = Overview.modelSummary(data.model);
    } catch (error) {
      for (const id of ["sourceTable", "modelInfo"]) {
        this.byId(id).innerHTML = `<p class="message error">${error.message.replace(/[<>&]/g, "")} The descriptions on this page are still current.</p>`;
      }
    }
  }
}

ModelPage.boot();
