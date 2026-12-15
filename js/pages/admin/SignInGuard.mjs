const KEY = "marketmirror.admin.signin";
const MAX_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

export class SignInGuard {
  static MAX_ATTEMPTS = MAX_ATTEMPTS;
  static LOCK_MINUTES = LOCK_MINUTES;

  #storage;
  #clock;

  constructor(storage, clock = () => Date.now()) {
    this.#storage = storage;
    this.#clock = clock;
  }

  #load() {
    try {
      return JSON.parse(this.#storage?.getItem(KEY) || "{}") || {};
    } catch {
      return {};
    }
  }

  #save(state) {
    try {
      this.#storage?.setItem(KEY, JSON.stringify(state));
    } catch {
      return;
    }
  }

  locked() {
    const { lockedUntil } = this.#load();
    if (!lockedUntil) return false;
    if (lockedUntil > this.#clock()) return true;
    this.reset();
    return false;
  }

  minutesLeft() {
    const { lockedUntil = 0 } = this.#load();
    return Math.max(1, Math.ceil((lockedUntil - this.#clock()) / 60000));
  }

  attemptsLeft() {
    return Math.max(0, MAX_ATTEMPTS - (this.#load().failures || 0));
  }

  fail() {
    const failures = (this.#load().failures || 0) + 1;
    if (failures >= MAX_ATTEMPTS) {
      this.#save({ failures, lockedUntil: this.#clock() + LOCK_MINUTES * 60000 });
      return true;
    }
    this.#save({ failures });
    return false;
  }

  reset() {
    this.#save({});
  }
}
