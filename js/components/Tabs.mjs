// /js/components/tabs.mjs — tabbed sections with fixed panels (Model & data, Help).
// Arrow keys move between tabs; a link such as help.html#report opens that tab.
export function initTabs(doc, list, {hash = '', onShow = () => {}} = {}) {
  const buttons = [...list.querySelectorAll('[role=tab]')];
  if (!buttons.length) return () => {};
  const show = (button, focus = false) => {
    for (const b of buttons) {
      const on = b === button;
      b.setAttribute('aria-selected', String(on));
      b.tabIndex = on ? 0 : -1;
      doc.getElementById(b.getAttribute('aria-controls')).hidden = !on;
    }
    if (focus) button.focus?.();
    onShow(button.getAttribute('aria-controls'));
  };
  buttons.forEach((b, i) => {
    b.addEventListener('click', () => show(b));
    b.addEventListener('keydown', event => {
      const step = {ArrowRight: 1, ArrowLeft: -1}[event.key];
      if (!step) return;
      event.preventDefault();
      show(buttons[(i + step + buttons.length) % buttons.length], true);
    });
  });
  const wanted = buttons.find(b => `#${b.getAttribute('aria-controls')}` === hash) || buttons[0];
  show(wanted);
  return id => { const b = buttons.find(x => x.getAttribute('aria-controls') === id); if (b) show(b); };
}
