import { Config } from "./Config.mjs";

const OFFLINE = "Could not reach Market Mirror. Check your internet connection and try again.";

export class HttpApi {
  #fetcher;

  constructor(fetcher = globalThis.fetch?.bind(globalThis)) {
    this.#fetcher = fetcher;
  }

  get isPrototype() {
    return false;
  }

  async request(path, body) {
    const options = body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
    Object.assign(options, { credentials: "omit", signal: AbortSignal.timeout(30000) });
    let response;
    try {
      response = await this.#fetcher(Config.apiUrl(path), options);
    } catch {
      throw new Error(OFFLINE);
    }
    if (!response.ok) {
      const data = await response.json().catch(() => ({ detail: `The request did not complete (HTTP ${response.status}).` }));
      throw new Error(typeof data.detail === "string" ? data.detail : "Please check the entered values.");
    }
    return response.json();
  }

  async download(path, body) {
    const response = await this.#fetcher(Config.apiUrl(path), {
      credentials: "omit",
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    }).catch(() => {
      throw new Error(OFFLINE);
    });
    if (!response.ok) throw new Error("The report could not be created. Please try again.");
    return response.blob();
  }
}
