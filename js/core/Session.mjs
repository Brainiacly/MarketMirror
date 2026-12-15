const KEY = "marketmirror.session.v5";
const TIMEOUT = 45 * 60 * 1000;
const WARNING = 40 * 60 * 1000;

export class Session {
  #window;

  constructor(window) {
    this.#window = window;
  }

  static get TIMEOUT() {
    return TIMEOUT;
  }

  static get WARNING() {
    return WARNING;
  }

  #storage() {
    try {
      return this.#window.sessionStorage;
    } catch {
      return null;
    }
  }

  load() {
    try {
      return JSON.parse(this.#storage()?.getItem(KEY) || "{}") || {};
    } catch {
      return {};
    }
  }

  store(changes) {
    try {
      this.#storage()?.setItem(KEY, JSON.stringify({ ...this.load(), ...changes }));
    } catch {
      return;
    }
  }

  clear() {
    try {
      this.#storage()?.removeItem(KEY);
    } catch {
      return;
    }
  }

  touch(now = Date.now()) {
    this.store({ active: now });
  }

  idleState(now = Date.now()) {
    const data = this.load();
    if (!data.active) return "active";
    const idle = now - data.active;
    if (idle >= TIMEOUT) {
      this.clear();
      return "expired";
    }
    return idle >= WARNING ? "warning" : "active";
  }
}
