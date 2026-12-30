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

// A sentence that starts in Arabic runs right to left, whatever follows. One that starts in English runs left to right,
// unless most of its words are Arabic.
export function direction(text: string): 'rtl' | 'ltr' {
  if (/[\u0600-\u06FF]/.test(text.match(/[A-Za-z\u0621-\u064A\u0671-\u06D3]/)?.[0] ?? '')) return 'rtl';
  const list = text.split(/\s+/), arabic = list.filter((w) => /[\u0621-\u064A\u0671-\u06D3]/.test(w)).length, english = list.filter((w) => /[A-Za-z]/.test(w)).length;
  return arabic > english ? 'rtl' : 'ltr';
}

// The engine sometimes hears أمي (my mother) as أموي (Umayyad). It is changed only when the words beside it point to a person
// and nothing nearby is about history. Without that evidence the word stays and is only marked.
const HISTORY = /^(و|ف|ب|ل|ك)?(ال|لل)?(امويه?|امويين|امويون|عباسي|عباسيه|عباسيين|خليفه|خلافه|خلفاء|دوله|عصر|عهد|حكم|تاريخ|مسجد|جامع|قصر|قصور|معاويه|دمشق|اندلس|قرطبه|اسلامي|اسلاميه|فن|طراز|نقش|شاعر|شعر|امير|قائد|حاكم)$/;
const BEFORE = /^(و|ف)?(مع|ويا|حق|شفت|كلمت|سالت|زرت|وديت|خذيت|دقيت|اتصلت|قلت|قالت|راحت|كانت|طلبت|ساعدت|يا)$/, AFTER = /^(و|ف)?(قالت|تقول|راحت|تروح|كانت|تبي|تبيني|طبخت|تطبخ|سوت|تسوي|اتصلت|دقت|يت|وابوي|ابوي|واختي|واخوي)$/;
const bare = (w: string) => clean(w).replace(/[^\u0621-\u064A]/g, '').replace(/ة$/, 'ه');
export function fixMother(text: string): { text: string; note: string | null } {
  const parts = text.split(/(\s+)/), words = parts.filter((_, i) => i % 2 === 0).map(bare); let note: string | null = null;
  words.forEach((w, i) => {
    const lead = w.match(/^([ول]?)اموي$/)?.[1]; if (lead === undefined) return;
    if (words.some((x, k) => k !== i && Math.abs(k - i) <= 6 && HISTORY.test(x))) return;
    if (lead === 'ل' || BEFORE.test(words[i - 1] ?? '') || AFTER.test(words[i + 1] ?? '')) { parts[i * 2] = parts[i * 2].replace(/[أا]موي/, 'أمي'); note = 'The engine wrote أموي. Changed to أمي because of the words beside it'; }
    else note ??= 'أموي may be a mistake for أمي';
  });
  return { text: parts.join(''), note };
}

export type Piece = { text: string; line: number; check: string | null };
export type Sentence = { dir: 'rtl' | 'ltr'; pieces: Piece[] };
type Timed = { start: number; end: number; text: string; check?: string | null };
const ENDS = /[.!?؟…]["'”’)]*$/, SHORT = /\b(Mr|Mrs|Ms|Dr|vs|etc|e\.g|i\.e|a\.m|p\.m)\.$/i;
// Words that cannot finish a sentence, so what follows belongs to it.
const HANGING = /(^|\s)(a|an|the|my|your|our|their|and|or|because|(an?|the) (very|really|quite|pretty|so) [a-z]+)$/i;
const HANGING_NO_STOP = /(^|\s)(to|of|in|on|at|for|with|from|by|is|are|was|were|but|if|when|that|في|من|على|مع|عن|إلى|الى|حق|اللي|إذا|اذا|عشان|لأن|لان|بس|أو|او|و|الـ|بالـ|والـ|يا)$/i;
const LONG_PAUSE = 4, words = (t: string) => t.split(/\s+/).filter(Boolean).length;
const onlyEnglish = (t: string) => words(t) >= 4 && !/[\u0621-\u06D3]/.test(t), onlyArabic = (t: string) => words(t) >= 4 && !/[A-Za-z]/.test(t);

// Decides whether a timed line carries on the sentence before it. A pause alone never ends a sentence unless it is long.
function joins(before: string, next: string, pause: number): 'yes' | 'drop the stop' | 'no' {
  const stopped = ENDS.test(before) && !SHORT.test(before), small = /^[a-z]+\b/.test(next);
  if (stopped) return /[^.]\.$/.test(before) && pause < LONG_PAUSE && (small || HANGING.test(before.slice(0, -1))) ? 'drop the stop' : 'no';
  if (HANGING.test(before) || HANGING_NO_STOP.test(before) || /[,،]$/.test(before)) return 'yes';
  if (pause >= LONG_PAUSE) return 'no';
  // Full sentences in different languages, one after the other, are separate.
  if (onlyEnglish(before) && onlyArabic(next)) return 'no';
  return onlyArabic(before) && onlyEnglish(next) && !small && !/^I\b/.test(next) ? 'no' : 'yes';
}

// Joins timed lines into whole sentences. The words themselves are never changed; only a full stop
// that the engine put in the middle of a sentence is dropped.
export function sentences(lines: Timed[]): Sentence[] {
  const out: Piece[][] = []; let end = 0;
  lines.forEach((l, line) => {
    const bits = l.text.trim().split(/(?<=[.!?؟…]["'”’)]*)\s+/).filter(Boolean);
    bits.forEach((text, k) => {
      const last = out.at(-1), before = last?.map((p) => p.text).join(' ') ?? '', piece = { text, line, check: l.check ?? null };
      const how = !last ? 'no' : k ? (SHORT.test(before) ? 'yes' : 'no') : joins(before, text, l.start - end);
      if (how === 'no') out.push([piece]);
      else { if (how === 'drop the stop') last!.at(-1)!.text = last!.at(-1)!.text.replace(/\.$/, ''); last!.push(piece); }
    });
    end = l.end;
  });
  return out.map((pieces) => ({ dir: direction(pieces.map((p) => p.text).join(' ')), pieces }));
}
// One flowing text. A new paragraph starts only when the direction changes, so each sentence runs the right way, also after pasting.
export type Paragraph = { dir: 'rtl' | 'ltr'; sentences: Sentence[] };
export function paragraphs(list: Sentence[]): Paragraph[] {
  const out: Paragraph[] = [];
  for (const s of list) { const p = out.at(-1); if (p?.dir === s.dir) p.sentences.push(s); else out.push({ dir: s.dir, sentences: [s] }); }
  return out;
}
const sentenceText = (s: Sentence) => s.pieces.map((p) => p.text).join(' ');
// Other apps go by the first letter. An invisible direction mark keeps a right-to-left sentence that starts in English in order there.
const RLM = '\u200F', forCopy = (s: Sentence) => (s.dir === 'rtl' && /^[^A-Za-z\u0621-\u06D3]*[A-Za-z]/.test(sentenceText(s)) ? RLM : '') + sentenceText(s);
export const fullText = (list: Sentence[]) => paragraphs(list).map((p) => p.sentences.map(forCopy).join(' ')).join('\n');

export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
