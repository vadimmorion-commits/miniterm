// Keyboard navigation that works the same everywhere:
//  - a popup window (settings, help, shortcuts) takes the focus when it opens, keeps Tab inside itself and gives the focus back on close;
//  - the right-click menu is driven with ↑ ↓ Enter Esc;
//  - Ctrl+F6 / Ctrl+Shift+F6 walk through the blocks (terminal → tab panel → explorer → tools);
//  - Esc in the tab panel or the tools returns to the terminal; ← → switch the tabs of a window;
//  - after Alt+Tab back to the program the focus returns to where it was.

const OVERLAYS = ['settings', 'help', 'keys'];
const FOCUSABLE = 'button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

const shown = (el: HTMLElement) => !el.hidden && el.getClientRects().length > 0;
function focusables(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(el => shown(el) && !el.closest('[hidden]'));
}
function openOverlay(): HTMLElement | null {
  for (const id of OVERLAYS) { const o = document.getElementById(id); if (o && !o.hidden) return o; }
  return null;
}

export function initKeyNav(focusTerm: () => void) {
  // 1) popup windows: focus in on open, back on close
  const back = new Map<string, HTMLElement | null>();
  for (const id of OVERLAYS) {
    const ov = document.getElementById(id); if (!ov) continue;
    new MutationObserver(() => {
      if (!ov.hidden) {
        const a = document.activeElement as HTMLElement | null;
        back.set(id, a && !ov.contains(a) ? a : null);
        const fs = focusables(ov);
        (ov.querySelector<HTMLElement>('.mtab.on') ?? fs[0] ?? null)?.focus();
      } else {
        const b = back.get(id); back.delete(id);
        if (b && b.isConnected) b.focus(); else focusTerm();
      }
    }).observe(ov, { attributes: true, attributeFilter: ['hidden'] });
  }

  window.addEventListener('keydown', e => {
    // 2) Tab stays inside an open popup window; ← → switch its tabs
    const ov = openOverlay();
    if (ov && !document.querySelector('.cdlg-ov')) {
      if (e.key === 'Tab') {
        const fs = focusables(ov); if (!fs.length) return;
        const i = fs.indexOf(document.activeElement as HTMLElement);
        e.preventDefault(); e.stopPropagation();
        fs[i < 0 ? 0 : (i + (e.shiftKey ? -1 : 1) + fs.length) % fs.length].focus();
        return;
      }
      const cur = document.activeElement as HTMLElement | null;
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key) && cur?.classList.contains('mtab')) {
        const tabs = Array.from(cur.parentElement!.querySelectorAll<HTMLElement>('.mtab'));
        const n = tabs[(tabs.indexOf(cur) + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1) + tabs.length) % tabs.length];
        e.preventDefault(); e.stopPropagation(); n.focus(); n.click();
        return;
      }
    }
    // 3) right-click menu from the keyboard
    const menu = document.querySelector<HTMLElement>('.ctxm');
    if (menu) {
      const items = Array.from(menu.querySelectorAll<HTMLElement>('.ctxi:not(.off)'));
      const k = e.key;
      if (k === 'ArrowDown' || k === 'ArrowUp' || k === 'Home' || k === 'End') {
        e.preventDefault(); e.stopPropagation();
        let i = items.findIndex(x => x.classList.contains('kb'));
        items.forEach(x => x.classList.remove('kb'));
        i = k === 'Home' ? 0 : k === 'End' ? items.length - 1 : i < 0 ? (k === 'ArrowDown' ? 0 : items.length - 1) : (i + (k === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
        items[i]?.classList.add('kb'); items[i]?.scrollIntoView({ block: 'nearest' });
      } else if (k === 'Enter' || k === ' ') {
        const it = items.find(x => x.classList.contains('kb'));
        e.preventDefault(); e.stopPropagation();
        if (it) it.click(); else menu.remove();
      } else if (k === 'Tab') { e.preventDefault(); e.stopPropagation(); menu.remove(); }
      return;
    }
    // 4) Ctrl+F6 / Ctrl+Shift+F6: next / previous block
    if (e.key === 'F6' && e.ctrlKey && !e.altKey) {
      e.preventDefault(); e.stopPropagation();
      const regs: { el: HTMLElement | null; go: () => void }[] = [{ el: null, go: focusTerm }];
      for (const id of ['side', 'files', 'tools']) {
        const el = document.getElementById(id);
        if (el && shown(el)) regs.push({ el, go: () => { const f = el.querySelector<HTMLElement>('[tabindex="0"]') ?? focusables(el)[0]; (f ?? el).focus(); } });
      }
      const a = document.activeElement as HTMLElement | null;
      let i = regs.findIndex(r => r.el && a && r.el.contains(a)); if (i < 0) i = 0;
      regs[(i + (e.shiftKey ? -1 : 1) + regs.length) % regs.length].go();
    }
  }, true);

  // 5) Esc in the tab panel / tools (not while typing) goes back to the terminal
  window.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || e.defaultPrevented || openOverlay() || document.querySelector('.cdlg-ov, .ctxm')) return;
    const a = document.activeElement as HTMLElement | null;
    if (!a || !a.closest('#side, #tools') || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;
    e.preventDefault(); focusTerm();
  });

  // 6) back from Alt+Tab: nothing is focused -> the terminal (or the window that was open)
  window.addEventListener('focus', () => {
    const a = document.activeElement;
    if (a && a !== document.body) return;
    const ov = openOverlay();
    if (ov) (ov.querySelector<HTMLElement>('.mtab.on') ?? focusables(ov)[0])?.focus(); else focusTerm();
  });
}
