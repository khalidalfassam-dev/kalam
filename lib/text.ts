export type Word = { heard: string; english: string };

const clean = (w: string) => w.replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[إأآٱ]/g, 'ا');
// Common attached prefixes (the, and-the, with-the, for-the, and, with, for) stay in Arabic.
const PREFIXES: [string, string][] = [['وال', 'والـ '], ['بال', 'بالـ '], ['لل', 'للـ '], ['ال', 'الـ '], ['و', 'و'], ['ب', 'بـ '], ['ل', 'لـ ']];

// Replaces whole Arabic-letter words from the user's own list with their English spelling. Runs in the browser.
export function applyWords(text: string, words: Word[]): string {
  if (!words.length) return text;
  const list = new Map(words.map((w) => [clean(w.heard), w.english]));
  return text.replace(/[\u0621-\u065F\u0670-\u06D3]+/g, (w) => {
    const n = clean(w), hit = list.get(n);
    if (hit) return hit;
    for (const [p, show] of PREFIXES) { const rest = n.startsWith(p) ? list.get(n.slice(p.length)) : undefined; if (rest) return show + rest; }
    return w;
  });
}

// Mostly Arabic lines run right to left, mostly English lines left to right. A tie follows the first word.
export function direction(text: string): 'rtl' | 'ltr' {
  const words = text.split(/\s+/), ar = words.filter((w) => /[\u0600-\u06FF]/.test(w)).length, en = words.filter((w) => /[A-Za-z]/.test(w)).length;
  if (ar !== en) return ar > en ? 'rtl' : 'ltr';
  return /[\u0600-\u06FF]/.test(text.match(/[A-Za-z\u0600-\u06FF]/)?.[0] ?? '') ? 'rtl' : 'ltr';
}

export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
