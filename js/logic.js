// منطق عزيمة الخالص — بلا اعتماد على DOM، قابل للاختبار في Node.
// جميع التواريخ مفاتيح نصية محلية بصيغة YYYY-MM-DD، والحساب عليها يتم بتوقيت UTC لتجنّب مشكلات التوقيت الصيفي.

export const DAY_MS = 86400000;

export function keyFromDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
export function todayKey(now = new Date()) { return keyFromDate(now); }
export function parseKey(k) {
  const [y, m, d] = k.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}
export function keyFromUTC(ms) {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}
export function isValidKey(k) {
  if (typeof k !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(k)) return false;
  return keyFromUTC(parseKey(k)) === k;
}
export function addDays(k, n) { return keyFromUTC(parseKey(k) + n * DAY_MS); }
export function diffDays(a, b) { return Math.round((parseKey(b) - parseKey(a)) / DAY_MS); } // b - a
export function weekday(k) { return new Date(parseKey(k)).getUTCDay(); } // 0 = الأحد
export function minKey(a, b) { return a < b ? a : b; }
export function maxKey(a, b) { return a > b ? a : b; }
export function startOfWeek(k, weekStart = 6) {
  const off = (weekday(k) - weekStart + 7) % 7;
  return addDays(k, -off);
}
export function startOfMonth(k) { return k.slice(0, 8) + '01'; }
export function endOfMonth(k) {
  const [y, m] = k.split('-').map(Number);
  return keyFromUTC(Date.UTC(y, m, 0));
}
export function addMonths(k, n) {
  const [y, m] = k.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return keyFromUTC(d.getTime());
}
export function startOfQuarter(k) {
  const [y, m] = k.split('-').map(Number);
  const qm = Math.floor((m - 1) / 3) * 3 + 1;
  return `${y}-${String(qm).padStart(2, '0')}-01`;
}
export function startOfYear(k) { return k.slice(0, 4) + '-01-01'; }
export function* eachDay(from, to) {
  for (let ms = parseKey(from), end = parseKey(to); ms <= end; ms += DAY_MS) yield keyFromUTC(ms);
}

// ————— العادة —————
export const MILESTONES = [3, 7, 14, 30, 60, 90, 100, 180, 365];
export const DURATION_PRESETS = [7, 30, 90, 100, 365];

export function habitEnd(h) {
  return h.durationDays ? addDays(h.startDate, h.durationDays - 1) : null;
}

function isPausedOn(h, k) {
  for (const p of h.pauses || []) {
    if (k >= p.start && (!p.end || k < p.end)) return true;
  }
  return false;
}

export function isScheduledWeekday(h, k) {
  if (!h.frequency || h.frequency.kind === 'daily') return true;
  return (h.frequency.days || []).includes(weekday(k));
}

/** آخر يوم يمكن أن يكون مطلوبًا (بغضّ النظر عن اليوم الحالي). */
export function habitLastDay(h, entries) {
  let last = habitEnd(h);
  if (h.status === 'archived' && h.archivedOn) {
    const a = entries && entries.get(h.archivedOn) ? h.archivedOn : addDays(h.archivedOn, -1);
    last = last ? minKey(last, a) : a;
  }
  return last;
}

/** هل اليوم k يوم مطلوب للعادة؟ (يستبعد ما قبل البداية وما بعد النهاية والأيام غير المجدولة وأيام الإيقاف) */
export function isRequired(h, k, entries) {
  if (k < h.startDate) return false;
  const last = habitLastDay(h, entries);
  if (last && k > last) return false;
  if (!isScheduledWeekday(h, k)) return false;
  if (isPausedOn(h, k)) return false;
  return true;
}

/** حالة اليوم: 'done' | 'missed' | null (غير مسجل) */
export function statusOf(entries, k) {
  const e = entries && entries.get(k);
  return e && (e.status === 'done' || e.status === 'missed') ? e.status : null;
}

/**
 * يحسب مؤشرات العادة كاملة حتى اليوم.
 * entries: Map(date -> entry)
 */
export function computeHabitStats(h, entries, today) {
  const end = habitEnd(h);
  const last = habitLastDay(h, entries);
  const upto = last ? minKey(today, last) : today;
  const s = {
    done: 0, missed: 0, unrecorded: 0, todayPending: false, required: 0,
    currentStreak: 0, longestStreak: 0, rate: null,
    lapses: 0, recoveries: 0, recoveryGaps: [], avgRecovery: null, inLapse: false,
    milestones: [], // {n, date}
    end, totalDays: h.durationDays || null, elapsedDays: 0, remainingDays: null, progress: null,
    challengeComplete: false, challengeCompletedOn: null, notStarted: today < h.startDate,
    weekday: Array.from({ length: 7 }, () => ({ done: 0, missed: 0 })),
    lastRecorded: null,
  };
  const reqDays = [];
  if (upto >= h.startDate) {
    for (const k of eachDay(h.startDate, upto)) if (isRequired(h, k, entries)) reqDays.push(k);
  }
  s.required = reqDays.length;
  let run = 0, inLapse = false, lapseStartIdx = 0;
  const achieved = new Set();
  reqDays.forEach((k, i) => {
    const st = statusOf(entries, k);
    if (st === 'done') {
      s.done++; run++;
      s.weekday[weekday(k)].done++;
      if (run > s.longestStreak) s.longestStreak = run;
      for (const n of MILESTONES) if (run === n && !achieved.has(n)) { achieved.add(n); s.milestones.push({ n, date: k }); }
      if (inLapse) { s.recoveries++; s.recoveryGaps.push(i - lapseStartIdx); inLapse = false; }
      s.lastRecorded = k;
    } else if (st === 'missed') {
      s.missed++; run = 0;
      s.weekday[weekday(k)].missed++;
      if (!inLapse) { inLapse = true; lapseStartIdx = i; s.lapses++; }
      s.lastRecorded = k;
    } else if (k === today) {
      s.todayPending = true; // اليوم الجاري غير المسجل لا يقطع السلسلة ولا يُعدّ إخفاقًا
    } else {
      s.unrecorded++; run = 0; // يوم سابق غير مسجل: ليس إخفاقًا، لكنه يوقف السلسلة المتصلة
    }
  });
  s.currentStreak = run;
  s.inLapse = inLapse;
  s.rate = s.done + s.missed > 0 ? s.done / (s.done + s.missed) : null;
  s.avgRecovery = s.recoveryGaps.length ? s.recoveryGaps.reduce((a, b) => a + b, 0) / s.recoveryGaps.length : null;
  if (end) {
    const total = h.durationDays;
    s.elapsedDays = Math.max(0, Math.min(total, diffDays(h.startDate, today) + 1));
    s.remainingDays = Math.max(0, diffDays(today, end));
    s.progress = s.elapsedDays / total;
    if (today > end || (today === end && statusOf(entries, end))) {
      s.challengeComplete = true; s.challengeCompletedOn = end; s.progress = 1; s.remainingDays = 0;
    }
  } else {
    s.elapsedDays = Math.max(0, diffDays(h.startDate, today) + 1);
  }
  return s;
}

/** عدّ الأيام ضمن فترة [from, to] (يُقصّ تلقائيًا عند اليوم). */
export function rangeCounts(h, entries, from, to, today) {
  const c = { done: 0, missed: 0, unrecorded: 0, pending: 0, required: 0 };
  const last = habitLastDay(h, entries);
  let a = maxKey(from, h.startDate);
  let b = minKey(to, today);
  if (last) b = minKey(b, last);
  if (a > b) return c;
  for (const k of eachDay(a, b)) {
    if (!isRequired(h, k, entries)) continue;
    c.required++;
    const st = statusOf(entries, k);
    if (st === 'done') c.done++;
    else if (st === 'missed') c.missed++;
    else if (k === today) c.pending++;
    else c.unrecorded++;
  }
  return c;
}

export function rateOf(c) { return c.done + c.missed > 0 ? c.done / (c.done + c.missed) : null; }

export function sumCounts(list) {
  const t = { done: 0, missed: 0, unrecorded: 0, pending: 0, required: 0 };
  for (const c of list) for (const k in t) t[k] += c[k] || 0;
  return t;
}

/** حساب الفترة حسب نوع المرشّح. */
export function periodRange(kind, today, opts = {}) {
  const ws = opts.weekStart ?? 6;
  switch (kind) {
    case 'week': { const f = startOfWeek(today, ws); return { from: f, to: addDays(f, 6) }; }
    case 'month': return { from: startOfMonth(today), to: endOfMonth(today) };
    case 'quarter': { const f = startOfQuarter(today); return { from: f, to: addDays(addMonths(f, 3), -1) }; }
    case 'year': return { from: startOfYear(today), to: today.slice(0, 4) + '-12-31' };
    case 'custom': return { from: opts.from, to: opts.to };
    case 'all': default: return { from: opts.earliest || today, to: today };
  }
}

/** الفترة السابقة المماثلة للمقارنة. */
export function previousRange(kind, range, opts = {}) {
  switch (kind) {
    case 'week': return { from: addDays(range.from, -7), to: addDays(range.from, -1) };
    case 'month': { const f = addMonths(range.from, -1); return { from: f, to: endOfMonth(f) }; }
    case 'quarter': { const f = addMonths(range.from, -3); return { from: f, to: addDays(range.from, -1) }; }
    case 'year': { const y = Number(range.from.slice(0, 4)) - 1; return { from: `${y}-01-01`, to: `${y}-12-31` }; }
    case 'custom': {
      const len = diffDays(range.from, range.to) + 1;
      return { from: addDays(range.from, -len), to: addDays(range.from, -1) };
    }
    default: return null; // لا مقارنة لجميع الفترات
  }
}

/** تقسيم الفترة إلى دلاء زمنية للرسم البياني. */
export function buckets(from, to) {
  const len = diffDays(from, to) + 1;
  const out = [];
  if (len <= 31) {
    for (const k of eachDay(from, to)) out.push({ from: k, to: k, unit: 'day' });
  } else if (len <= 120) {
    let f = from;
    while (f <= to) { const t = minKey(addDays(f, 6), to); out.push({ from: f, to: t, unit: 'week' }); f = addDays(t, 1); }
  } else {
    let f = from;
    while (f <= to) { const t = minKey(endOfMonth(f), to); out.push({ from: f, to: t, unit: 'month' }); f = addDays(t, 1); }
  }
  return out;
}

export function frequencyRequiresDay(freq, wd) {
  return !freq || freq.kind === 'daily' || (freq.days || []).includes(wd);
}
