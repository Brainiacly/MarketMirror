import { Dialog } from "./Dialog.mjs";

export class MessageBox {
  static show(dialog) {
    return new Promise((resolve) => {
      dialog.addEventListener("close", () => resolve(dialog.returnValue || "close"), { once: true });
      Dialog.open(dialog);
    });
  }
}
