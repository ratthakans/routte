// Run: DENO_NO_PACKAGE_JSON=1 npx deno@2.5.6 test --no-lock --node-modules-dir=none supabase/functions/curate-city/sample.test.ts
import { possibleNames, sampleUserPrompt, toStored, validateSample } from './sample.ts';

const assert = (cond: unknown, msg: string) => { if (!cond) throw new Error(msg); };

const good = () => ({
  en: {
    story: 'People come in for a quiet cup before work, and the counter is where the talk happens. Ask what was roasted this week and you will get a long answer.',
    host_role: 'the person behind the counter',
    best_moment: 'Early, before the Nimman crowd wakes up.',
    order_this: 'A house blend, however they suggest it that day.',
    insider_tip: 'Sit by the window if you want to be left alone with a book.',
  },
  th: {
    story: 'คนแถวนี้แวะมานั่งจิบกาแฟเงียบๆ ก่อนไปทำงาน แล้วก็คุยกับคนชงกาแฟที่เคาน์เตอร์ ลองถามว่าอาทิตย์นี้คั่วอะไรมา จะได้ฟังยาวเลย',
    host_role: 'คนชงกาแฟ',
    best_moment: 'ช่วงเช้าๆ ก่อนนิมมานจะคึกคัก',
    order_this: 'เบลนด์ของร้าน ให้เขาแนะนำว่าวันนี้ควรกินแบบไหน',
    insider_tip: 'นั่งริมหน้าต่างถ้าอยากอ่านหนังสือเงียบๆ',
  },
});

const problemsOf = (raw: unknown, allow: string[] = []) => {
  const r = validateSample(raw, allow);
  return r.ok ? [] : r.problems;
};

Deno.test('a plain, generic sample passes', () => {
  const r = validateSample(good(), ['Nimman']);
  assert(r.ok, `expected ok, got ${JSON.stringify(r)}`);
});

Deno.test('years, ages and prices are rejected in either language', () => {
  for (const [lang, text] of [
    ['en', 'Open since 1987 and still busy.'],
    ['en', 'A cup costs 60 baht.'],
    ['th', 'เปิดมาตั้งแต่ปี 2530'],
    ['th', 'เปิดมา ๓๐ ปีแล้ว'],
  ] as const) {
    const s = good();
    s[lang].story = text;
    assert(problemsOf(s, ['Nimman']).length > 0, `should reject: ${text}`);
  }
});

Deno.test('"since", founding and generations are rejected without digits', () => {
  const s = good();
  s.en.insider_tip = 'The family has run it for generations.';
  assert(problemsOf(s).some((p) => p.includes('history')), 'generations');
  const t = good();
  t.th.story = 'ร้านนี้ก่อตั้งโดยครอบครัวเดียวกัน';
  assert(problemsOf(t).some((p) => p.includes('history')), 'ก่อตั้ง');
});

Deno.test('person names are rejected', () => {
  const s = good();
  s.en.story = 'Khun Somchai pours every cup himself.';
  assert(problemsOf(s).some((p) => p.includes('person')), 'Khun Somchai');
  const t = good();
  t.en.insider_tip = 'Ask for Nok at the counter.';
  assert(problemsOf(t).some((p) => p.includes('person')), 'Nok');
  const u = good();
  u.th.story = 'ป้าแดงทำเองทุกวัน';
  assert(problemsOf(u).some((p) => p.includes('person')), 'ป้าแดง');
});

Deno.test('Thai role words and verbs after an honorific are not names', () => {
  const s = good();
  s.th.insider_tip = 'ป้าเจ้าของร้านชอบเล่าเรื่องย่านนี้ ลองถามดู';
  assert(problemsOf(s).length === 0, JSON.stringify(problemsOf(s)));
});

Deno.test('hype, awards and health claims are rejected', () => {
  for (const text of ['The best coffee in town.', 'A Michelin pick.', 'Very healthy food.']) {
    const s = good();
    s.en.order_this = text;
    assert(problemsOf(s).length > 0, `should reject: ${text}`);
  }
});

Deno.test("the place's own name may hold digits or capitals", () => {
  const s = good();
  s.en.story = 'Ristr8to Lab gets busy early. Regulars come for the quiet before Nimman wakes.';
  assert(problemsOf(s, ['Ristr8to Lab', 'Nimman']).length === 0, JSON.stringify(problemsOf(s, ['Ristr8to Lab', 'Nimman'])));
});

Deno.test('too many sentences and missing fields are rejected', () => {
  const s = good();
  s.en.story = 'One. Two. Three.';
  assert(problemsOf(s).some((p) => p.includes('sentences')), 'sentences');
  const t = good() as Record<string, unknown>;
  delete t.th;
  assert(problemsOf(t).some((p) => p.includes('th is missing')), 'missing th');
});

Deno.test('possibleNames skips sentence starts and allowed words', () => {
  assert(possibleNames('Regulars sit in the Old City shade.').length === 0, 'Old City');
  assert(possibleNames('Regulars ask for Lek.').join() === 'Lek', 'Lek');
});

Deno.test('stored shape: English top level, both languages, model + time', () => {
  const r = validateSample(good(), ['Nimman']);
  if (!r.ok) throw new Error('fixture');
  const st = toStored(r.value, 'claude-sonnet-5-5', new Date('2026-10-17T00:00:00Z'));
  assert(st.story === r.value.en.story && st.lang.th.story === r.value.th.story, 'langs');
  assert(st.model === 'claude-sonnet-5-5' && st.written_at === '2026-10-17T00:00:00.000Z', 'meta');
});

Deno.test('a retry prompt carries the problems back', () => {
  const p = sampleUserPrompt({ name: 'X', kind_en: 'Café', kind_th: 'คาเฟ่' }, ['en.story contains digits']);
  assert(p.includes('contains digits'), 'problems');
});
