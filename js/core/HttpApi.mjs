import { Config } from "./Config.mjs";

const NO_INTERNET = "Your device seems to be offline. Check your internet connection and try again.";
const SERVER_DOWN = "Market Mirror's server is not answering right now. Your details are kept; try again in a minute.";

/** Which problem stopped the request: no internet on this device, or Market Mirror's server not answering. */
export function connectionMessage(nav = globalThis.navigator) {
  return nav && nav.onLine === false ? NO_INTERNET : SERVER_DOWN;
}

/** A request that never reached the server: the page shows one banner at the top instead of a note inside a form. */
export function connectionError(nav = globalThis.navigator, doc = globalThis.document) {
  const error = new Error(connectionMessage(nav));
  error.connection = true;
  error.offline = Boolean(nav && nav.onLine === false);
  try {
    doc?.dispatchEvent?.(new CustomEvent("mm-connection", { detail: { offline: error.offline, message: error.message } }));
  } catch {
    return error;
  }
  return error;
}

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
      throw connectionError();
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
      throw connectionError();
    });
    if (!response.ok) throw new Error("The report could not be created. Please try again.");
    return response.blob();
  }
}
