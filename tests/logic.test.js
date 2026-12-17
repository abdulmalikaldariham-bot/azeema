import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../js/logic.js';
import { pickDailyQuote, QUOTES } from '../js/quotes.js';
import { weekdayAnalysis, recoveryAnalysis, reasonsAnalysis } from '../js/insights.js';

const H = (o = {}) => ({ id: 'h', name: 'ع', type: 'build', startDate: '2026-01-01', durationDays: null, frequency: { kind: 'daily' }, status: 'active', pauses: [], ...o });
const E = (obj) => new Map(Object.entries(obj).map(([d, s]) => [d, { date: d, status: s }]));

test('date helpers', () => {
  assert.equal(L.addDays('2026-02-28', 1), '2026-03-01');
  assert.equal(L.addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(L.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(L.diffDays('2026-01-01', '2027-01-01'), 365);
  assert.equal(L.weekday('2026-12-17'), 4); // الخميس
  assert.equal(L.startOfWeek('2026-12-17', 6), '2026-12-12'); // السبت
  assert.equal(L.startOfWeek('2026-12-17', 0), '2026-12-13');
  assert.equal(L.endOfMonth('2028-02-10'), '2028-02-29');
  assert.equal(L.addMonths('2026-12-01', 1), '2027-01-01');
  assert.equal(L.startOfQuarter('2026-08-15'), '2026-07-01');
  assert.ok(L.isValidKey('2026-02-28')); assert.ok(!L.isValidKey('2026-02-30'));
  // عبر التوقيت الصيفي
  assert.equal([...L.eachDay('2026-03-27', '2026-04-01')].length, 6);
});

test('basic streak, today pending not a failure', () => {
  const h = H();
  const s = L.computeHabitStats(h, E({ '2026-01-01': 'done', '2026-01-02': 'done', '2026-01-03': 'done' }), '2026-01-04');
  assert.equal(s.currentStreak, 3); assert.equal(s.longestStreak, 3);
  assert.equal(s.missed, 0); assert.equal(s.unrecorded, 0); assert.ok(s.todayPending);
  assert.equal(s.rate, 1);
});

test('miss breaks current streak but keeps longest and totals', () => {
  const e = E({ '2026-01-01': 'done', '2026-01-02': 'done', '2026-01-03': 'done', '2026-01-04': 'done', '2026-01-05': 'missed', '2026-01-06': 'done' });
  const s = L.computeHabitStats(H(), e, '2026-01-06');
  assert.equal(s.currentStreak, 1); assert.equal(s.longestStreak, 4);
  assert.equal(s.done, 5); assert.equal(s.missed, 1);
  assert.equal(s.lapses, 1); assert.equal(s.recoveries, 1); assert.equal(s.avgRecovery, 1);
  assert.equal(Math.round(s.rate * 100), 83);
});

test('past unrecorded is separate from missed and stops the streak', () => {
  const e = E({ '2026-01-01': 'done', '2026-01-03': 'done' });
  const s = L.computeHabitStats(H(), e, '2026-01-03');
  assert.equal(s.unrecorded, 1); assert.equal(s.missed, 0); assert.equal(s.currentStreak, 1); assert.equal(s.rate, 1);
});

test('specific weekdays: off days neither fail nor break', () => {
  // الاثنين(1) والخميس(4). 2026-01-05 اثنين
  const h = H({ startDate: '2026-01-05', frequency: { kind: 'weekdays', days: [1, 4] } });
  const e = E({ '2026-01-05': 'done', '2026-01-08': 'done', '2026-01-12': 'done', '2026-01-10': 'missed' /* سبت: غير مطلوب */ });
  const s = L.computeHabitStats(h, e, '2026-01-14');
  assert.equal(s.required, 3); assert.equal(s.currentStreak, 3); assert.equal(s.missed, 0); assert.equal(s.unrecorded, 0);
  assert.ok(!s.todayPending); // الأربعاء غير مطلوب
});

test('recovery gap counted in required days', () => {
  const h = H({ startDate: '2026-01-05', frequency: { kind: 'weekdays', days: [1, 4] } });
  const e = E({ '2026-01-05': 'missed', '2026-01-08': 'missed', '2026-01-12': 'done', '2026-01-15': 'missed' });
  const s = L.computeHabitStats(h, e, '2026-01-16');
  assert.equal(s.lapses, 2); assert.equal(s.recoveries, 1); assert.equal(s.avgRecovery, 2); assert.ok(s.inLapse);
});

test('milestones with dates; not duplicated after breaks', () => {
  const o = {}; for (let i = 0; i < 8; i++) o[L.addDays('2026-01-01', i)] = 'done';
  o['2026-01-09'] = 'missed';
  for (let i = 9; i < 13; i++) o[L.addDays('2026-01-01', i)] = 'done';
  const s = L.computeHabitStats(H(), E(o), '2026-01-20');
  assert.deepEqual(s.milestones, [{ n: 3, date: '2026-01-03' }, { n: 7, date: '2026-01-07' }]);
});

test('challenge progress and completion', () => {
  const h = H({ durationDays: 7 });
  let s = L.computeHabitStats(h, new Map(), '2026-01-03');
  assert.equal(s.end, '2026-01-07'); assert.equal(s.elapsedDays, 3); assert.equal(s.remainingDays, 4); assert.ok(!s.challengeComplete);
  s = L.computeHabitStats(h, E({ '2026-01-07': 'done' }), '2026-01-07');
  assert.ok(s.challengeComplete);
  s = L.computeHabitStats(h, new Map(), '2026-02-01');
  assert.ok(s.challengeComplete); assert.equal(s.required, 7); assert.equal(s.unrecorded, 7);
});

test('pauses exclude days', () => {
  const h = H({ pauses: [{ start: '2026-01-03', end: '2026-01-05' }] });
  const e = E({ '2026-01-01': 'done', '2026-01-02': 'done', '2026-01-05': 'done' });
  const s = L.computeHabitStats(h, e, '2026-01-05');
  assert.equal(s.required, 3); assert.equal(s.currentStreak, 3);
});

test('archived habit stops at archive date', () => {
  const h = H({ status: 'archived', archivedOn: '2026-01-04' });
  const s = L.computeHabitStats(h, E({ '2026-01-01': 'done' }), '2026-02-01');
  assert.equal(s.required, 3); assert.equal(s.unrecorded, 2);
});

test('future start', () => {
  const s = L.computeHabitStats(H({ startDate: '2026-02-01' }), new Map(), '2026-01-10');
  assert.ok(s.notStarted); assert.equal(s.required, 0); assert.equal(s.rate, null);
});

test('range counts clip future and exclude non-required', () => {
  const h = H({ frequency: { kind: 'weekdays', days: [1, 4] } });
  const c = L.rangeCounts(h, E({ '2026-01-05': 'done', '2026-01-08': 'missed' }), '2026-01-01', '2026-01-31', '2026-01-12');
  assert.deepEqual(c, { done: 1, missed: 1, unrecorded: 1, pending: 1, required: 4 }); // 1 يناير خميس
});

test('periods and previous periods', () => {
  assert.deepEqual(L.periodRange('month', '2026-12-17'), { from: '2026-12-01', to: '2026-12-31' });
  assert.deepEqual(L.previousRange('month', { from: '2026-03-01', to: '2026-03-31' }), { from: '2026-02-01', to: '2026-02-28' });
  assert.deepEqual(L.periodRange('quarter', '2026-12-17'), { from: '2026-10-01', to: '2026-12-31' });
  assert.deepEqual(L.previousRange('quarter', { from: '2026-01-01', to: '2026-03-31' }), { from: '2025-10-01', to: '2025-12-31' });
  assert.deepEqual(L.previousRange('year', { from: '2026-01-01', to: '2026-12-31' }), { from: '2025-01-01', to: '2025-12-31' });
  assert.deepEqual(L.previousRange('custom', { from: '2026-01-11', to: '2026-01-20' }), { from: '2026-01-01', to: '2026-01-10' });
  assert.equal(L.buckets('2026-01-01', '2026-01-07').length, 7);
  assert.equal(L.buckets('2026-01-01', '2026-12-31').length, 12);
});

test('daily quote is stable within a day and cycles without repeats', () => {
  let st = null; const seen = [];
  let r = pickDailyQuote(st, '2026-01-01'); st = r.state;
  assert.equal(pickDailyQuote(st, '2026-01-01').quote.id, r.quote.id);
  seen.push(r.quote.id);
  for (let i = 1; i < QUOTES.length; i++) { r = pickDailyQuote(st, L.addDays('2026-01-01', i)); st = r.state; seen.push(r.quote.id); }
  assert.equal(new Set(seen).size, QUOTES.length);
  const last = st.current;
  r = pickDailyQuote(st, '2027-06-01');
  assert.notEqual(r.quote.id, last); assert.equal(r.state.seen.length, 1);
});

test('insights refuse to conclude on thin data', () => {
  const h = H();
  const en = new Map([['h', E({ '2026-01-01': 'done', '2026-01-02': 'missed' })]]);
  const w = weekdayAnalysis([h], en, '2026-01-01', '2026-01-10', '2026-01-10');
  assert.ok(!w.enough);
  const r = recoveryAnalysis([h], en, '2026-01-10');
  assert.equal(r.lapses, 1); assert.equal(r.recoveries, 0);
  const rs = reasonsAnalysis([{ status: 'done', note: 'نمت مبكرًا' }, { status: 'done', note: 'نمت مبكرا والحمد لله', tags: ['التخطيط المسبق'] }], 'done');
  assert.equal(rs.words[0].count, 2); assert.equal(rs.tags.length, 0);
});

test('weekday analysis detects difference', () => {
  const h = H(); const o = {};
  for (let i = 0; i < 42; i++) { const k = L.addDays('2026-01-04', i); o[k] = L.weekday(k) === 5 ? 'missed' : 'done'; }
  const w = weekdayAnalysis([h], new Map([['h', E(o)]]), '2026-01-01', '2026-03-01', '2026-03-01');
  assert.ok(w.enough); assert.equal(w.worst.wd, 5); assert.equal(w.best.rate, 1);
});
