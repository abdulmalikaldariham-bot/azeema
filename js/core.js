// الحالة المشتركة للتطبيق وعمليات العادات
import * as db from './db.js';
import { todayKey, computeHabitStats, isRequired, addDays } from './logic.js';

export const app = {
  today: todayKey(),
  version: '1.0.0',
  rerender: () => {},
};

let statsMemo = new Map();
export function invalidate() { statsMemo = new Map(); }

export function weekStart() { return db.getKV('weekStart', 6); }

export function allHabits() {
  return [...db.cache.habits.values()].sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || (a.createdAt || '').localeCompare(b.createdAt || ''));
}
export function habit(id) { return db.cache.habits.get(id) || null; }
export function entries(id) { return db.entryMap(id); }
export function entriesByHabit() {
  const m = new Map();
  for (const h of db.cache.habits.values()) m.set(h.id, db.entryMap(h.id));
  return m;
}

export function statsFor(h) {
  const key = h.id + '|' + app.today + '|' + (h.updatedAt || '');
  let s = statsMemo.get(key);
  if (!s) { s = computeHabitStats(h, entries(h.id), app.today); statsMemo.set(key, s); }
  return s;
}

export function requiredToday(h) {
  return h.status === 'active' && isRequired(h, app.today, entries(h.id));
}

export const TAGS_DONE = ['التخطيط المسبق', 'وقت ثابت', 'بيئة مناسبة', 'دعم من حولي', 'نشاط وطاقة', 'تذكير', 'البدء بخطوة صغيرة'];
export const TAGS_MISSED = ['الانشغال', 'التعب', 'النسيان', 'السفر', 'ظرف طارئ', 'قلة الحماس', 'السهر'];

export const TYPE_LABEL = { build: 'بناء عادة', quit: 'ترك عادة' };
export const TYPE_LONG = { build: 'بناء عادة إيجابية', quit: 'التخلص من عادة سلبية' };

/** تسجيل حالة يوم مع الحفاظ على الملاحظة، ثم التحقق من المحطات الجديدة. */
export async function record(habitId, date, status) {
  await db.setEntry(habitId, date, { status });
  invalidate();
  return checkMilestones(habitId);
}

export async function saveNote(habitId, date, note, tags) {
  await db.setEntry(habitId, date, { note, tags });
  invalidate();
}

/** يعيد المحطات الجديدة غير المحتفى بها (إن وجدت) ويعلّمها محتفى بها. */
export async function checkMilestones(habitId) {
  const h = habit(habitId); if (!h) return null;
  const s = statsFor(h);
  const celebrated = db.getKV('celebrated', {});
  const done = new Set(celebrated[habitId] || []);
  const fresh = s.milestones.filter(m => !done.has(m.n));
  let challenge = false;
  if (s.challengeComplete && !done.has('challenge')) challenge = true;
  if (!fresh.length && !challenge) return null;
  for (const m of s.milestones) done.add(m.n);
  if (s.challengeComplete) done.add('challenge');
  celebrated[habitId] = [...done];
  await db.setKV('celebrated', celebrated);
  return { habit: h, milestone: fresh.length ? fresh[fresh.length - 1] : null, challenge, stats: s };
}

/** علّم كل ما تحقق مسبقًا كمحتفى به (بعد الاستيراد مثلًا) حتى لا تنهال الاحتفالات. */
export async function markAllCelebrated() {
  const celebrated = {};
  for (const h of db.cache.habits.values()) {
    const s = statsFor(h);
    celebrated[h.id] = s.milestones.map(m => m.n).concat(s.challengeComplete ? ['challenge'] : []);
  }
  await db.setKV('celebrated', celebrated);
}

// ——— دورة حياة العادة ———
export async function pauseHabit(h) {
  h.pauses = h.pauses || [];
  h.pauses.push({ start: app.today, end: null });
  h.status = 'paused';
  await db.saveHabit(h); invalidate();
}
export async function resumeHabit(h) {
  const p = (h.pauses || []).find(p => !p.end);
  if (p) { if (p.start >= app.today) h.pauses = h.pauses.filter(x => x !== p); else p.end = app.today; }
  h.status = 'active';
  await db.saveHabit(h); invalidate();
}
export async function archiveHabit(h) {
  const p = (h.pauses || []).find(p => !p.end);
  if (p) { if (p.start >= app.today) h.pauses = h.pauses.filter(x => x !== p); else p.end = app.today; }
  h.status = 'archived'; h.archivedOn = app.today;
  await db.saveHabit(h); invalidate();
}
export async function unarchiveHabit(h) {
  // الأيام التي قضتها العادة في الأرشيف لا تُحتسب: تُسجل كفترة إيقاف
  if (h.archivedOn) {
    const en = entries(h.id);
    const from = en.get(h.archivedOn) ? addDays(h.archivedOn, 1) : h.archivedOn;
    if (from < app.today) { h.pauses = h.pauses || []; h.pauses.push({ start: from, end: app.today }); }
  }
  h.status = 'active'; delete h.archivedOn;
  await db.saveHabit(h); invalidate();
}

export function earliestStart() {
  let e = null;
  for (const h of db.cache.habits.values()) if (!e || h.startDate < e) e = h.startDate;
  return e;
}
