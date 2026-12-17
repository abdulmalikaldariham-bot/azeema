// تحليلات «فهم السلوك» — مبنية حصرًا على بيانات المستخدم، وتصرّح بعدم كفاية البيانات بدل التخمين.
import { eachDay, isRequired, statusOf, weekday, maxKey, minKey, computeHabitStats, habitLastDay } from './logic.js';

export const WEEKDAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
export const MIN_PER_WEEKDAY = 3;   // أدنى عدد أيام مسجلة لكل يوم أسبوع
export const MIN_WEEKDAYS = 3;      // أدنى عدد أيام أسبوع بها بيانات كافية
export const MIN_DIFF = 0.10;       // أدنى فرق معتبر بين الأفضل والأضعف
export const MIN_REPEAT = 2;        // أدنى تكرار لاعتبار السبب «متكررًا»

export function weekdayAnalysis(habits, entriesByHabit, from, to, today) {
  const rows = Array.from({ length: 7 }, (_, i) => ({ wd: i, name: WEEKDAYS[i], done: 0, missed: 0 }));
  for (const h of habits) {
    const en = entriesByHabit.get(h.id) || new Map();
    const a = maxKey(from, h.startDate);
    let b = minKey(to, today);
    const last = habitLastDay(h, en);
    if (last) b = minKey(b, last);
    if (a > b) continue;
    for (const k of eachDay(a, b)) {
      if (!isRequired(h, k, en)) continue;
      const st = statusOf(en, k);
      if (st === 'done') rows[weekday(k)].done++;
      else if (st === 'missed') rows[weekday(k)].missed++;
    }
  }
  for (const r of rows) { r.n = r.done + r.missed; r.rate = r.n ? r.done / r.n : null; }
  const eligible = rows.filter(r => r.n >= MIN_PER_WEEKDAY);
  const res = { rows, enough: false, best: null, worst: null, reason: '' };
  if (eligible.length < MIN_WEEKDAYS) {
    res.reason = `البيانات غير كافية بعد: نحتاج ${MIN_PER_WEEKDAY} أيام مسجلة على الأقل في ${MIN_WEEKDAYS} أيام مختلفة من الأسبوع.`;
    return res;
  }
  const sorted = [...eligible].sort((x, y) => y.rate - x.rate || y.n - x.n);
  const best = sorted[0], worst = sorted[sorted.length - 1];
  if (best.rate - worst.rate < MIN_DIFF) {
    res.enough = true;
    res.reason = 'التزامك متقارب في أيام الأسبوع، ولا يظهر يوم يختلف اختلافًا واضحًا.';
    return res;
  }
  res.enough = true; res.best = best; res.worst = worst;
  return res;
}

export function recoveryAnalysis(habits, entriesByHabit, today) {
  let lapses = 0, recoveries = 0, gaps = [], ongoing = 0;
  for (const h of habits) {
    const s = computeHabitStats(h, entriesByHabit.get(h.id) || new Map(), today);
    lapses += s.lapses; recoveries += s.recoveries; gaps = gaps.concat(s.recoveryGaps);
    if (s.inLapse) ongoing++;
  }
  return {
    lapses, recoveries, ongoing,
    rate: lapses ? recoveries / lapses : null,
    avg: gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : null,
    nextDay: gaps.filter(g => g === 1).length,
  };
}

const STOP = new Set(('في من على إلى الى عن مع هذا هذه ذلك تلك التي الذي الذين ما لا لم لن قد كان كانت يكون أن ان إن او أو ثم بل و ف ب ل كل بعض جدا جداً اليوم أمس غدا عند كما لكن حتى بعد قبل هو هي هم انا أنا نحن أنت انت لي لك له لها به بها فيه فيها منه منها عليه عليها كثير قليل شيء شي تم لم أنجز ').split(/\s+/).filter(Boolean));

function normalize(s) {
  return s
    .replace(/[\u064B-\u0652\u0640]/g, '') // تشكيل وتطويل
    .replace(/[إأآا]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .trim();
}

/** يحسب الأسباب المتكررة من الوسوم والكلمات المكررة في الملاحظات. */
export function reasonsAnalysis(entries, status) {
  const list = entries.filter(e => e.status === status && ((e.note && e.note.trim()) || (e.tags && e.tags.length)));
  const tagCount = new Map();
  const wordCount = new Map();
  const wordDisplay = new Map();
  for (const e of list) {
    for (const t of new Set(e.tags || [])) tagCount.set(t, (tagCount.get(t) || 0) + 1);
    if (e.note) {
      const seen = new Set();
      for (const raw of e.note.split(/\s+/)) {
        const w = normalize(raw);
        if (w.length < 3 || STOP.has(w) || STOP.has(raw) || /^\d+$/.test(w)) continue;
        if (seen.has(w)) continue; seen.add(w);
        wordCount.set(w, (wordCount.get(w) || 0) + 1);
        if (!wordDisplay.has(w)) wordDisplay.set(w, raw.replace(/[^\p{L}\p{N}]/gu, ''));
      }
    }
  }
  // الملاحظات المتطابقة (بعد التطبيع) تُعدّ سببًا متكررًا كما هي
  const phraseCount = new Map(), phraseDisplay = new Map();
  for (const e of list) {
    const n = e.note ? normalize(e.note) : '';
    if (!n) continue;
    phraseCount.set(n, (phraseCount.get(n) || 0) + 1);
    if (!phraseDisplay.has(n)) phraseDisplay.set(n, e.note.trim().replace(/[.،!؟]+$/, ''));
  }
  const phrases = [...phraseCount].filter(([, c]) => c >= MIN_REPEAT).sort((a, b) => b[1] - a[1]).map(([p, count]) => ({ label: phraseDisplay.get(p), count }));
  const covered = new Set(phrases.flatMap(p => normalize(p.label).split(/\s+/)));
  const tags = [...tagCount].filter(([, c]) => c >= MIN_REPEAT).sort((a, b) => b[1] - a[1]).map(([label, count]) => ({ label, count }));
  const words = [...wordCount].filter(([w, c]) => c >= MIN_REPEAT && !covered.has(w)).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([w, count]) => ({ label: wordDisplay.get(w), count }));
  return { total: list.length, tags, phrases, words: phrases.length + tags.length >= 4 ? [] : words.slice(0, 5), enough: tags.length + phrases.length + words.length > 0 };
}
