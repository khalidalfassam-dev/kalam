import test from 'node:test';
import assert from 'node:assert/strict';
import { applyWords, direction, clock, fixMother, fullText, paragraphs, sentences } from './text.ts';
const list = [{ heard: 'ميتنق', english: 'meeting' }];
test('whole words change and prefixes stay', () => { assert.equal(applyWords('عندي ميتنق باچر', list), 'عندي meeting باچر'); assert.equal(applyWords('الميتنق', list), 'الـ meeting'); assert.equal(applyWords('ميتنقات', list), 'ميتنقات'); });
const L = (...rows) => rows.map(([start, end, text]) => ({ start, end, text, check: null })), full = (...rows) => fullText(sentences(L(...rows)));
test('Arabic-led and mostly Arabic sentences run right to left', () => {
  assert.equal(direction('Meeting باچر مع المدير الساعة ثلاث'), 'rtl'); assert.equal(direction('Please send the file قبل الاجتماع'), 'ltr'); assert.equal(direction('إذا تأخرت, please send me a message now.'), 'rtl'); assert.equal(direction('Meeting باچر'), 'ltr');
  assert.equal(direction('إذا تأخرت, please send me a message.'), 'rtl'); assert.equal(direction('Tomorrow I will meet my teacher.'), 'ltr');
  assert.equal(direction('I will call you باچر'), 'ltr'); assert.equal(direction('3 meetings باچر'), 'ltr'); assert.equal(direction('، كان زحمة'), 'rtl');
});
test('a short pause does not split a sentence', () => {
  const whole = 'Tomorrow I will meet my teacher about a very useful project';
  assert.equal(full([0, 4, 'Tomorrow I will meet my teacher about a very useful'], [6, 6, 'project']), whole);
  assert.equal(full([0, 4, 'Tomorrow I will meet my teacher about a very useful.'], [6, 6, 'project.']), whole + '.');
  assert.equal(full([0, 2, 'رحت المجمع أمس'], [4, 5, 'كان زحمة']), 'رحت المجمع أمس كان زحمة');
  const s = sentences(L([0, 1, 'إذا تأخرت,'], [3, 4, 'please send me a message.'])); assert.equal(s.length, 1); assert.equal(s[0].dir, 'rtl'); assert.deepEqual(s[0].pieces.map((p) => p.line), [0, 1]);
});
test('copied text keeps the order of a right-to-left sentence that starts in English', () => {
  assert.equal(full([0, 1, 'أرسل لي email.'], [2, 3, 'Meeting باچر مع المدير.']), 'أرسل لي email. \u200FMeeting باچر مع المدير.');
  assert.equal(full([0, 1, 'Please call me.']), 'Please call me.');
});
test('real sentence ends stay', () => {
  assert.equal(sentences(L([0, 2, 'I went home. Then I slept.'], [3, 4, 'It was late.'])).length, 3);
  assert.equal(sentences(L([0, 2, 'I went home early'], [9, 10, 'Then I slept'])).length, 2);
  assert.equal(sentences(L([0, 2, 'I met Dr. Ali today.'])).length, 1); assert.equal(sentences(L([0, 1, 'Are you coming?'], [2, 3, 'yes'])).length, 2);
  assert.equal(full([0, 3, 'رحت المجمع أمس مع ربعي'], [5, 8, 'Tomorrow I will meet my teacher']), 'رحت المجمع أمس مع ربعي\nTomorrow I will meet my teacher');
});
test('the full text keeps every word in order and groups by direction', () => {
  const rows = [[0, 1, 'عندي meeting باچر.'], [2, 3, 'كان زحمة.'], [4, 5, 'Please call me.'], [6, 7, 'زين؟']], s = sentences(L(...rows));
  assert.deepEqual(paragraphs(s).map((p) => p.dir), ['rtl', 'ltr', 'rtl']); assert.equal(fullText(s).replace(/\n/g, ' '), rows.map((r) => r[2]).join(' ')); assert.deepEqual(sentences([]), []);
});
test('أموي becomes أمي only beside words about a person', () => {
  for (const [a, b] of [['رحت مع أموي السوق', 'رحت مع أمي السوق'], ['أموي قالت لي تعال', 'أمي قالت لي تعال'], ['شفت أموي، وعقبها طلعت', 'شفت أمي، وعقبها طلعت'], ['قلت لأموي just call me', 'قلت لأمي just call me']]) { const r = fixMother(a); assert.equal(r.text, b); assert.ok(r.note); }
  for (const t of ['العصر الأموي كان طويل', 'هذا قصر أموي قديم', 'زرت أموي وعباسي بالمتحف', 'الخليفة أموي قالت الكتب', 'المسجد الأموي في دمشق', 'رحت مع أمي', 'كان زحمة', 'المكان كان زحمة and we left']) assert.deepEqual(fixMother(t), { text: t, note: null });
  const unsure = fixMother('هذا أموي'); assert.equal(unsure.text, 'هذا أموي'); assert.ok(unsure.note);
});
test('clock', () => assert.equal(clock(75.9), '1:15'));
