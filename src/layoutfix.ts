// Text typed in the wrong keyboard layout (ghbdtn -> привет): conversion, and what is known about the text before the cursor.

export type Cyr = 'ru' | 'uk';

// the same physical keys, in the same order, on the US and the two Cyrillic layouts
const EN = "qwertyuiop[]asdfghjkl;'zxcvbnm,./`" + 'QWERTYUIOP{}ASDFGHJKL:"ZXCVBNM<>?~' + '@#$^&|';
const CYR: Record<Cyr, string> = {
  ru: 'йцукенгшщзхъфывапролджэячсмитьбю.ё' + 'ЙЦУКЕНГШЩЗХЪФЫВАПРОЛДЖЭЯЧСМИТЬБЮ,Ё' + '"№;:?/',
  uk: "йцукенгшщзхїфівапролджєячсмитьбю.'" + 'ЙЦУКЕНГШЩЗХЇФІВАПРОЛДЖЄЯЧСМИТЬБЮ,₴' + '"№;:?/',
};

function table(cyr: Cyr, toCyr: boolean): Map<string, string> {
  const a = Array.from(EN), b = Array.from(CYR[cyr]);
  const m = new Map<string, string>();
  const add = (en: string, c: string) => { if (toCyr) m.set(en, c); else m.set(c, en); };
  a.forEach((en, i) => add(en, b[i]));
  if (cyr === 'uk') { add('\\', 'ґ'); add('|', 'Ґ'); }   // these keys differ on the Ukrainian layout only
  return m;
}

const hasCyr = (s: string) => /[а-яёіїєґ]/i.test(s);
const hasLat = (s: string) => /[a-z]/i.test(s);
type Script = 'lat' | 'cyr' | '';
/** Script of the last letter: that is what was being typed just now. */
function scriptOf(s: string): Script {
  for (let i = s.length - 1; i >= 0; i--) { if (hasCyr(s[i])) return 'cyr'; if (hasLat(s[i])) return 'lat'; }
  return '';
}

/** Retypes the text as if the other layout had been on; `cyr` is the Cyrillic layout to use when the text does not tell. */
export function convert(s: string, cyr: Cyr): string {
  const from = scriptOf(s);
  if (!from) return s;
  const own: Cyr = from === 'lat' ? cyr : /[іїєґ]/i.test(s) ? 'uk' : /[ыэъё]/i.test(s) ? 'ru' : cyr;
  const m = table(own, from === 'lat');
  return Array.from(s, ch => m.get(ch) ?? ch).join('');
}

/** The last word (with the spaces after it): how many characters from the start of `s` stay as they are. */
export function lastWordAt(s: string): number {
  return s.length - (/\S*\s*$/.exec(s)?.[0].length ?? 0);
}

/** The whole run of words typed in the layout of the last one: where it starts. */
export function runAt(s: string): number {
  const want = scriptOf(s);
  let at = s.length;
  const words = /\S+/g;
  const list = [...s.matchAll(words)];
  for (let i = list.length - 1; i >= 0; i--) {
    const w = list[i][0], c = hasCyr(w), l = hasLat(w);
    if (want === 'lat' ? c : l) break;
    if (c || l) at = list[i].index!;   // a word without letters joins only when more of the run is to the left of it
  }
  return at;
}

/** Keys that turn `from` (before the cursor) into `to`: Backspaces, then the new end. */
export function retype(from: string, to: string): { back: number; text: string } {
  const a = Array.from(from), b = Array.from(to);
  let same = 0;
  while (same < a.length && same < b.length && a[same] === b[same]) same++;
  return { back: a.length - same, text: b.slice(same).join('') };
}

/** What is certainly before the cursor: the characters typed there one after another. Anything that may move the cursor
 *  or rewrite the line (arrows, Tab, clicks, paste, Enter) empties it; what is typed afterwards counts again. */
export function track(tail: string, data: string): string {
  if (data === '\x7f') return Array.from(tail).slice(0, -1).join('');
  // replies of the terminal, focus reports, mouse motion and the wheel do not touch the input line
  if (/^\x1b\[(?:[IO]|[?>]?[\d;]*[Rc]|<(?:3[2-9]|6\d);\d+;\d+[Mm])$/.test(data) || /^\x1b[\]P]/.test(data)) return tail;
  if (/[\x00-\x1f\x7f-\x9f]/.test(data)) return '';
  return (tail + data).slice(-2000);
}
