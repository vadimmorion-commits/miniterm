import { test, expect } from '@playwright/test';
import { openApp } from './mock';

const acc = { id: 'g1', prov: 'groq', label: 'g', model: 'whisper-large-v3', base: '', on: true };
const cfg = { accs: [acc], strategy: 'fallback', lang: 'ru', primary: 'ru', vocab: '', repl: '', fillers: true, trail: false, dev: '', hk: 'F9', hkLang: 'Ctrl+Alt+L', hkMode: 'toggle', focusStart: false, m1: true };
// режимы, которые включают TUI вроде OpenCode: альтернативный экран, мышь, фокус-события, скобочная вставка, kitty-клавиатура
const TUI = '\x1b[?1049h\x1b[?1000h\x1b[?1002h\x1b[?1003h\x1b[?1006h\x1b[?1004h\x1b[?2004h\x1b[>1u\x1b[>4;2m\x1b[2J\x1b[Hopencode ready';

for (const [name, tui] of [['обычная оболочка', false], ['после включения режимов TUI (как у OpenCode)', true]] as const) {
  test(`F9 запускает запись при фокусе в терминале: ${name}`, async ({ page }) => {
    await page.addInitScript(c => localStorage.setItem('miniterm.stt.v1', c), JSON.stringify(cfg));
    await openApp(page, { ui: { webgl: false } });
    await page.evaluate(() => (window as any).__mt.override('db_cred_has', () => true));
    if (tui) {
      const id = await page.evaluate(() => (window as any).__mt.last('pty_spawn').id);
      await page.evaluate(([i, t]: [number, string]) => (window as any).__mt.emit(`pty-data-${i}`, t), [id, TUI]);
    }
    await page.locator('.xterm').first().click();
    await page.keyboard.press('F9');
    await expect(page.locator('#btnStt')).toHaveClass(/rec|on|busy/, { timeout: 5000 }).catch(async () => {
      throw new Error('кнопка диктовки не изменилась: ' + await page.locator('#btnStt').evaluate(e => e.className + ' | ' + e.textContent));
    });
  });
}
