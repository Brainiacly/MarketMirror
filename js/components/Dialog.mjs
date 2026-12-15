export class Dialog {
  static open(dialog) {
    if (dialog.showModal) dialog.showModal();
    else dialog.setAttribute("open", "");
  }

  static close(dialog) {
    if (dialog.close) dialog.close();
    else dialog.removeAttribute("open");
  }
}
