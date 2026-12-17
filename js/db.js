// طبقة التخزين المحلي (IndexedDB) مع ذاكرة مؤقتة في الذاكرة.
// كل سجل يحمل id وupdatedAt ليسهل لاحقًا إضافة مزامنة بين الأجهزة؛ والحذف يُسجَّل في tombstones.

const DB_NAME = 'azeema';
const DB_VERSION = 1;
export const SCHEMA_VERSION = 1;
const STORES = ['habits', 'entries', 'reviews', 'kv', 'tombstones'];

let db = null;
export let persistentAvailable = true;

export const cache = {
  habits: new Map(),   // id -> habit
  entries: new Map(),  // habitId -> Map(date -> entry)
  reviews: new Map(),  // weekStart -> review
  kv: new Map(),       // key -> value
};

function openDB() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in self)) return reject(new Error('no-idb'));
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const d = req.result;
      if (!d.objectStoreNames.contains('habits')) d.createObjectStore('habits', { keyPath: 'id' });
      if (!d.objectStoreNames.contains('entries')) {
        const s = d.createObjectStore('entries', { keyPath: 'id' });
        s.createIndex('habitId', 'habitId');
        s.createIndex('date', 'date');
      }
      if (!d.objectStoreNames.contains('reviews')) d.createObjectStore('reviews', { keyPath: 'id' });
      if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv', { keyPath: 'key' });
      if (!d.objectStoreNames.contains('tombstones')) d.createObjectStore('tombstones', { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('blocked'));
  });
}

function tx(stores, mode = 'readonly') {
  const t = db.transaction(stores, mode);
  const done = new Promise((res, rej) => { t.oncomplete = () => res(); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); });
  return { t, done };
}
function getAll(store) {
  return new Promise((res, rej) => {
    const r = db.transaction(store).objectStore(store).getAll();
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}

export function uid() {
  if (self.crypto && crypto.randomUUID) return crypto.randomUUID();
  return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}
export const nowISO = () => new Date().toISOString();

export async function init() {
  try {
    db = await openDB();
    const [habits, entries, reviews, kv] = await Promise.all(['habits', 'entries', 'reviews', 'kv'].map(getAll));
    loadIntoCache({ habits, entries, reviews, kv });
    if (!cache.kv.has('deviceId')) await setKV('deviceId', uid());
    if (!cache.kv.has('schemaVersion')) await setKV('schemaVersion', SCHEMA_VERSION);
  } catch (e) {
    console.warn('IndexedDB unavailable', e);
    persistentAvailable = false;
  }
}

function loadIntoCache({ habits = [], entries = [], reviews = [], kv = [] }) {
  cache.habits.clear(); cache.entries.clear(); cache.reviews.clear(); cache.kv.clear();
  for (const h of habits) cache.habits.set(h.id, h);
  for (const e of entries) entryMap(e.habitId).set(e.date, e);
  for (const r of reviews) cache.reviews.set(r.id, r);
  for (const { key, value } of kv) cache.kv.set(key, value);
}

export function entryMap(habitId) {
  let m = cache.entries.get(habitId);
  if (!m) { m = new Map(); cache.entries.set(habitId, m); }
  return m;
}

async function put(store, value) {
  if (!db) return;
  const { t, done } = tx([store], 'readwrite');
  t.objectStore(store).put(value);
  return done;
}

// ————— العادات —————
export async function saveHabit(h) {
  h.updatedAt = nowISO();
  if (!h.createdAt) h.createdAt = h.updatedAt;
  cache.habits.set(h.id, h);
  await put('habits', h);
  return h;
}

export async function deleteHabit(id) {
  cache.habits.delete(id);
  const em = cache.entries.get(id);
  cache.entries.delete(id);
  if (!db) return;
  const { t, done } = tx(['habits', 'entries', 'tombstones'], 'readwrite');
  t.objectStore('habits').delete(id);
  if (em) for (const e of em.values()) t.objectStore('entries').delete(e.id);
  t.objectStore('tombstones').put({ id: 'habit:' + id, kind: 'habit', refId: id, deletedAt: nowISO() });
  return done;
}

// ————— السجلات اليومية —————
export function getEntry(habitId, date) { return entryMap(habitId).get(date) || null; }

/** status: 'done' | 'missed' | null (null يعني إلغاء التسجيل مع إبقاء الملاحظة إن وجدت) */
export async function setEntry(habitId, date, patch) {
  const m = entryMap(habitId);
  const prev = m.get(date);
  const e = { id: habitId + '|' + date, habitId, date, status: null, note: '', tags: [], ...(prev || {}), ...patch, updatedAt: nowISO() };
  if (!prev) e.createdAt = e.updatedAt;
  const empty = !e.status && !(e.note && e.note.trim()) && !(e.tags && e.tags.length);
  if (empty) {
    m.delete(date);
    if (db) {
      const { t, done } = tx(['entries', 'tombstones'], 'readwrite');
      t.objectStore('entries').delete(e.id);
      t.objectStore('tombstones').put({ id: 'entry:' + e.id, kind: 'entry', refId: e.id, deletedAt: nowISO() });
      await done;
    }
    return null;
  }
  m.set(date, e);
  await put('entries', e);
  return e;
}

// ————— المراجعات الأسبوعية —————
export async function saveReview(r) {
  r.updatedAt = nowISO();
  if (!r.createdAt) r.createdAt = r.updatedAt;
  cache.reviews.set(r.id, r);
  await put('reviews', r);
}

// ————— الإعدادات —————
export function getKV(key, dflt) { return cache.kv.has(key) ? cache.kv.get(key) : dflt; }
export async function setKV(key, value) {
  cache.kv.set(key, value);
  await put('kv', { key, value });
}

// ————— النسخ الاحتياطي —————
export function exportAll() {
  const entries = [];
  for (const m of cache.entries.values()) for (const e of m.values()) entries.push(e);
  const kv = [...cache.kv].filter(([k]) => k !== 'deviceId').map(([key, value]) => ({ key, value }));
  return {
    app: 'azeema', format: 'azeema-backup', schemaVersion: SCHEMA_VERSION, exportedAt: nowISO(),
    data: { habits: [...cache.habits.values()], entries, reviews: [...cache.reviews.values()], kv },
  };
}

export function validateBackup(obj) {
  if (!obj || obj.format !== 'azeema-backup' || !obj.data) throw new Error('الملف ليس نسخة احتياطية من عزيمة.');
  if (obj.schemaVersion > SCHEMA_VERSION) throw new Error('هذه النسخة من إصدار أحدث من التطبيق. حدّث التطبيق أولًا.');
  const { habits, entries, reviews, kv } = obj.data;
  if (!Array.isArray(habits) || !Array.isArray(entries)) throw new Error('بنية الملف غير مكتملة.');
  for (const h of habits) if (!h.id || !h.name || !h.startDate) throw new Error('بيانات عادة غير صالحة في الملف.');
  for (const e of entries) if (!e.habitId || !e.date) throw new Error('سجل يومي غير صالح في الملف.');
  return { habits, entries, reviews: reviews || [], kv: kv || [] };
}

async function writeAll(data, clearFirst) {
  if (!db) { loadIntoCache(data); return; }
  const { t, done } = tx(STORES, 'readwrite');
  if (clearFirst) for (const s of ['habits', 'entries', 'reviews', 'kv']) t.objectStore(s).clear();
  for (const h of data.habits) t.objectStore('habits').put(h);
  for (const e of data.entries) t.objectStore('entries').put({ ...e, id: e.id || e.habitId + '|' + e.date });
  for (const r of data.reviews) t.objectStore('reviews').put(r);
  for (const k of data.kv) t.objectStore('kv').put(k);
  await done;
}

/** mode: 'replace' يستبدل كل البيانات، 'merge' يدمج ويحتفظ بالأحدث لكل سجل */
export async function importBackup(obj, mode = 'replace') {
  const data = validateBackup(obj);
  const deviceId = getKV('deviceId');
  if (mode === 'replace') {
    data.kv = data.kv.filter(k => k.key !== 'deviceId').concat([{ key: 'deviceId', value: deviceId }]);
    await writeAll(data, true);
    loadIntoCache({ ...data });
    return;
  }
  const newer = (a, b) => !a || (b.updatedAt || '') > (a.updatedAt || '');
  const habits = data.habits.filter(h => newer(cache.habits.get(h.id), h));
  const entries = data.entries.filter(e => newer(getEntry(e.habitId, e.date), e));
  const reviews = data.reviews.filter(r => newer(cache.reviews.get(r.id), r));
  const kv = data.kv.filter(k => !cache.kv.has(k.key) && k.key !== 'deviceId');
  await writeAll({ habits, entries, reviews, kv }, false);
  for (const h of habits) cache.habits.set(h.id, h);
  for (const e of entries) entryMap(e.habitId).set(e.date, { ...e, id: e.id || e.habitId + '|' + e.date });
  for (const r of reviews) cache.reviews.set(r.id, r);
  for (const k of kv) cache.kv.set(k.key, k.value);
}

export async function wipeAll() {
  const deviceId = getKV('deviceId');
  if (db) {
    const { t, done } = tx(STORES, 'readwrite');
    for (const s of STORES) t.objectStore(s).clear();
    await done;
  }
  loadIntoCache({});
  if (deviceId) await setKV('deviceId', deviceId);
  await setKV('schemaVersion', SCHEMA_VERSION);
}
