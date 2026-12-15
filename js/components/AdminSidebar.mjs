const STORAGE_KEY = "mm-admin-sidebar";

export class AdminSidebar {
  #document;
  #storage;

  constructor(document, storage) {
    this.#document = document;
    this.#storage = storage;
  }

  start() {
    const toggle = this.#document.getElementById("sidebarToggle");
    const menu = this.#document.getElementById("menuButton");
    const side = this.#document.getElementById("sidebar");
    if (!side) return false;
    this.#set(toggle, this.#saved() === "collapsed");
    toggle.addEventListener("click", () => this.#set(toggle, !this.#document.body.classList.contains("collapsed")));
    menu?.addEventListener("click", () => {
      const open = menu.getAttribute("aria-expanded") !== "true";
      menu.setAttribute("aria-expanded", String(open));
      side.classList.toggle("open", open);
    });
    return true;
  }

  #saved() {
    try {
      return this.#storage?.getItem(STORAGE_KEY);
    } catch {
      return null;
    }
  }

  #set(toggle, collapsed) {
    this.#document.body.classList.toggle("collapsed", collapsed);
    toggle.setAttribute("aria-expanded", String(!collapsed));
    toggle.querySelector(".label").textContent = collapsed ? "Expand sidebar" : "Collapse sidebar";
    toggle.querySelector(".icon").textContent = collapsed ? "»" : "«";
    try {
      this.#storage?.setItem(STORAGE_KEY, collapsed ? "collapsed" : "open");
    } catch {
      return;
    }
  }
}
