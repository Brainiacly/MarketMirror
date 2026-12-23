import { Config } from "./Config.mjs";

const NO_INTERNET = "Your device seems to be offline. Check your internet connection and try again.";
const SERVER_DOWN = "Market Mirror's server is not answering right now. Your details are kept; try again in a minute.";

/** Which problem stopped the request: no internet on this device, or Market Mirror's server not answering. */
export function connectionMessage(nav = globalThis.navigator) {
  return nav && nav.onLine === false ? NO_INTERNET : SERVER_DOWN;
}

const NOT_FINISHED = "That request did not finish. Please try again in a moment.";

function tell(doc, name, detail) {
  try {
    doc?.dispatchEvent?.(new CustomEvent(name, { detail }));
  } catch {
    return false;
  }
  return true;
}

/** A request that never reached the server: the page shows one banner at the top instead of a note inside a form. */
export function connectionError(nav = globalThis.navigator, doc = globalThis.document) {
  const error = new Error(connectionMessage(nav));
  error.connection = true;
  error.offline = Boolean(nav && nav.onLine === false);
  tell(doc, "mm-connection", { offline: error.offline, message: error.message });
  return error;
}

/** The server answered: any outage banner from an earlier failed request goes away. */
export function connectionRestored(doc = globalThis.document) {
  return tell(doc, "mm-connection-ok", {});
}

export class HttpApi {
  #fetcher;

  constructor(fetcher = globalThis.fetch?.bind(globalThis)) {
    this.#fetcher = fetcher;
  }

  get isPrototype() {
    return false;
  }

  /** A failed request is only called an outage after the health check also fails; one busy or failed request is not an outage. */
  async #failed(nav = globalThis.navigator) {
    if (nav && nav.onLine === false) return connectionError(nav);
    try {
      const probe = await this.#fetcher(Config.apiUrl("/api/health"), { credentials: "omit", signal: AbortSignal.timeout(8000) });
      if (probe) {
        connectionRestored();
        const error = new Error(NOT_FINISHED);
        error.connection = false;
        return error;
      }
    } catch {
      return connectionError(nav);
    }
    return connectionError(nav);
  }

  async request(path, body) {
    const options = body === undefined ? {} : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
    Object.assign(options, { credentials: "omit", signal: AbortSignal.timeout(30000) });
    let response;
    try {
      response = await this.#fetcher(Config.apiUrl(path), options);
    } catch {
      throw await this.#failed();
    }
    connectionRestored();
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
    }).catch(async () => {
      throw await this.#failed();
    });
    connectionRestored();
    if (!response.ok) throw new Error("The report could not be created. Please try again.");
    return response.blob();
  }
}
