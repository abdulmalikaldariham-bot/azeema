// الشاشات: اليوم، عاداتي، صفحة العادة، نموذج العادة، محرر اليوم
import * as db from './db.js';
import * as L from './logic.js';
import { app, allHabits, habit, entries, statsFor, requiredToday, record, saveNote, TAGS_DONE, TAGS_MISSED, TYPE_LABEL, TYPE_LONG,
  pauseHabit, resumeHabit, archiveHabit, unarchiveHabit, invalidate, weekStart, checkMilestones } from './core.js';
import { esc, icon, days, times, pct, fmt1, fmtLong, fmtDate, fmtDM, fmtDMW, fmtHijri, fmtMonthYear, fmtMonthShort, WD_MIN, WD_SHORT, WD_LONG,
  sheet, confirmDialog, toast, ring, habitsN } from './ui.js';
import { pickDailyQuote } from './quotes.js';
import { lineChart, bindCharts } from './charts.js';
import { reasonsAnalysis } from './insights.js';

const view = () => document.getElementById('view');

// ———————————————————— زاد اليوم ————————————————————
export async function dailyQuote() {
  const prev = db.getKV('quoteState', null) || safeLocal();
  const { state, quote, changed } = pickDailyQuote(prev, app.today);
  if (changed) { await db.setKV('quoteState', state); try { localStorage.setItem('azeema.quote', JSON.stringify(state)); } catch {} }
  return quote;
}
function safeLocal() { try { return JSON.parse(localStorage.getItem('azeema.quote') || 'null'); } catch { return null; } }

function zadCard(q) {
  if (!q) return '';
  const body = q.type === 'verse'
    ? `<p class="verse">${q.lines.map(l => `<span>${esc(l)}</span>`).join('')}</p>`
    : `<p class="text">${q.type === 'hadith' ? '«' + esc(q.text.replace(/\.$/, '')) + '»' : esc(q.text)}</p>`;
  const by = q.by ? `<div class="by">— ${esc(q.by)}</div>` : '';
  const src = q.source ? `<div class="src">${esc(q.source)}</div>` : '';
  return `<section class="zad" aria-label="زاد اليوم"><div class="label">${icon('leaf', 'xs')} زاد اليوم</div>${body}${by}${src}</section>`;
}

// ———————————————————— اليوم ————————————————————
const ENCOURAGE = [
  'لا بأس، المهم أن تعود في المرة القادمة.',
  'تعثّر يوم لا يهدم ما بنيته.',
  'العودة إلى الطريق إنجاز بحد ذاته.',
  'سجّلتَ بصدق، وهذا وعي يُحسب لك.',
];

export async function renderToday() {
  const q = await dailyQuote();
  const habits = allHabits();
  const active = habits.filter(h => h.status === 'active');
  const notStarted = active.filter(h => h.startDate > app.today);
  const ended = active.filter(h => h.startDate <= app.today && statsFor(h).challengeComplete && !requiredToday(h));
  const due = active.filter(h => requiredToday(h));
  const rest = active.filter(h => !due.includes(h) && !notStarted.includes(h) && !ended.includes(h));
  const doneN = due.filter(h => L.statusOf(entries(h.id), app.today) === 'done').length;
  const recN = due.filter(h => L.statusOf(entries(h.id), app.today)).length;

  const v = view();
  v.innerHTML = `
    <header class="topbar">
      <div class="brand"><img src="assets/icons/logo-mark.svg" alt=""><div><div class="name">عزيمة</div><div class="tag">خطوات صغيرة، أثر تراكمي</div></div></div>
      <div class="date-block"><div class="g">${fmtLong(app.today)}</div><div class="h">${fmtHijri(app.today)}</div></div>
    </header>
    ${zadCard(q)}
    ${backupBanner(habits)}
    ${habits.length === 0 ? emptyToday() : `
      <section class="card today-summary" aria-label="ملخص اليوم" id="today-summary">${summaryInner(due.length, doneN, recN)}</section>
      ${ended.map(h => endedBanner(h)).join('')}
      <div class="section-title"><span>عادات اليوم</span><button class="btn ghost sm" data-act="add">${icon('plus', 'sm')} عادة جديدة</button></div>
      <div id="due-list">${due.length ? due.map(h => habitCard(h)).join('') : `<div class="card muted small">لا توجد عادات مطلوبة اليوم. استمتع بيومك، وعُد غدًا.</div>`}</div>
      ${rest.length ? `<div class="section-title"><span>ليست مطلوبة اليوم</span><span class="hint">وفق أيامها المحددة</span></div>
        ${rest.map(h => restRow(h)).join('')}` : ''}
      ${notStarted.length ? `<div class="section-title"><span>تبدأ لاحقًا</span></div>${notStarted.map(h => `
        <a class="list-item" href="#/habit/${h.id}"><div class="grow"><div class="title">${esc(h.name)}</div><div class="sub">تبدأ ${fmtDMW(h.startDate)}</div></div>${icon('next', 'sm')}</a>`).join('')}` : ''}
      <div class="fab-row"><button class="btn primary block" data-act="add">${icon('plus')} إضافة عادة جديدة</button></div>
    `}`;
  bindToday(v);
}

function summaryInner(total, done, rec) {
  if (!total) return `<div class="ring">${ring(0)}<div class="val">—</div></div><div><div class="t1">لا عادات مطلوبة اليوم</div><div class="t2">يوم راحة وفق جدولك.</div></div>`;
  const r = done / total;
  const left = total - rec;
  return `<div class="ring">${ring(r)}<div class="val num">${Math.round(r * 100)}%</div></div>
    <div><div class="t1">أنجزت <span class="num">${done}</span> من <span class="num">${total}</span></div>
    <div class="t2">${left ? `بقي تسجيل ${habitsN(left)}` : done === total ? 'أتممت كل عادات اليوم، بارك الله في سعيك.' : 'سجّلت كل عادات اليوم.'}</div></div>`;
}

function emptyToday() {
  return `<div class="card empty" style="margin-top:14px"><img src="assets/icons/logo-mark.svg" alt="">
    <h3>ابدأ بخطوة صغيرة</h3><p>أضف عادتك الأولى؛ عادة تريد بناءها أو أخرى تريد التخلص منها.</p>
    <button class="btn primary" data-act="add">${icon('plus')} إضافة أول عادة</button></div>`;
}

function backupBanner(habits) {
  if (!habits.length) return '';
  const last = db.getKV('lastBackupAt', null);
  const firstUse = db.getKV('firstUseAt', null);
  const ref = last || firstUse;
  if (!ref) return '';
  const age = (Date.now() - new Date(ref).getTime()) / 86400000;
  if (age < 14) return '';
  const snooze = db.getKV('backupSnoozeUntil', null);
  if (snooze && snooze > app.today) return '';
  return `<div class="banner" style="margin-top:12px">${icon('download')}<div class="grow"><strong>وقت النسخة الاحتياطية</strong><br>
    ${last ? `آخر نسخة قبل ${days(Math.floor(age))}.` : 'لم تحفظ نسخة احتياطية بعد.'} بياناتك محفوظة على هذا الجهاز فقط.
    <div class="row" style="margin-top:8px;gap:6px"><a class="btn sm primary" href="#/settings">نسخ احتياطي الآن</a><button class="btn sm ghost" data-act="snooze">لاحقًا</button></div></div></div>`;
}

function endedBanner(h) {
  const s = statsFor(h);
  return `<div class="banner complete">${icon('flag')}<div class="grow"><strong>أتممت تحدي «${esc(h.name)}»</strong><br>
    ${days(h.durationDays)} بنسبة التزام ${pct(s.rate)}. يمكنك تمديده أو أرشفته مع الاحتفاظ بسجله كاملًا.
    <div class="row" style="margin-top:8px;gap:6px"><button class="btn sm primary" data-act="extend" data-id="${h.id}">تمديد التحدي</button>
    <button class="btn sm" data-act="archive" data-id="${h.id}">أرشفة</button></div></div></div>`;
}

function restRow(h) {
  const s = statsFor(h);
  return `<a class="list-item" href="#/habit/${h.id}"><div class="grow"><div class="title">${esc(h.name)}</div>
    <div class="sub">${freqText(h)} · سلسلة ${days(s.currentStreak)}</div></div>${icon('next', 'sm')}</a>`;
}

export function freqText(h) {
  if (!h.frequency || h.frequency.kind === 'daily') return 'يوميًا';
  const d = [...h.frequency.days].sort((a, b) => ((a - weekStart() + 7) % 7) - ((b - weekStart() + 7) % 7));
  return d.map(x => WD_LONG[x]).join('، ');
}
export function durationText(h) {
  if (!h.durationDays) return 'مدة مفتوحة';
  if (h.durationDays === 365) return 'سنة';
  return days(h.durationDays);
}

function weekDots(h) {
  const ws = L.startOfWeek(app.today, weekStart());
  const en = entries(h.id);
  let out = '';
  for (let i = 0; i < 7; i++) {
    const k = L.addDays(ws, i);
    const req = L.isRequired(h, k, en);
    const st = L.statusOf(en, k);
    let cls = 'unrec';
    if (k > app.today) cls = req ? 'future' : 'off';
    else if (!req) cls = 'off';
    else if (st) cls = st;
    const label = `${WD_LONG[L.weekday(k)]} ${fmtDM(k)}: ${cls === 'done' ? 'تم الإنجاز' : cls === 'missed' ? 'لم يُنجز' : cls === 'off' ? 'غير مطلوب' : cls === 'future' ? 'لم يأتِ بعد' : 'غير مسجل'}`;
    const clickable = req && k <= app.today;
    out += `<button class="wd ${cls} ${k === app.today ? 'today' : ''}" ${clickable ? `data-act="day" data-id="${h.id}" data-d="${k}"` : 'disabled'} aria-label="${esc(label)}" title="${esc(label)}">
      <span class="d">${cls === 'done' ? icon('check') : cls === 'missed' ? icon('x') : ''}</span><span class="l">${WD_MIN[L.weekday(k)]}</span></button>`;
  }
  return `<div class="week-dots">${out}</div>`;
}

const streakUnit = n => { const m = n % 100; return n === 2 ? 'يومان' : m >= 3 && m <= 10 ? 'أيام' : m >= 11 ? 'يومًا' : 'يوم'; };

export function habitCard(h, { openNote = false } = {}) {
  const s = statsFor(h);
  const e = db.getEntry(h.id, app.today);
  const st = e?.status || null;
  const prog = h.durationDays ? `<span class="num">اليوم ${Math.min(s.elapsedDays, h.durationDays)}/${h.durationDays}</span>` : '';
  return `<article class="habit ${st ? 'is-' + st : ''}" data-hid="${h.id}">
    <div class="habit-head">
      <div style="min-width:0"><button class="habit-name" data-act="open" data-id="${h.id}">${esc(h.name)}</button>
        <div class="habit-meta"><span class="chip ${h.type}">${TYPE_LABEL[h.type]}</span>${prog}${h.frequency?.kind === 'weekdays' ? `<span>${esc(freqText(h))}</span>` : ''}</div></div>
      <div class="streak ${s.currentStreak ? '' : 'zero'}" title="سلسلة الاستمرارية الحالية">${icon('streak', 'sm')}<span class="num">${s.currentStreak}</span><small>${streakUnit(s.currentStreak)}</small></div>
    </div>
    ${weekDots(h)}
    <div class="actions">
      <button class="btn btn-done" data-act="done" data-id="${h.id}" aria-pressed="${st === 'done'}">${icon('check')} تم الإنجاز</button>
      <button class="btn btn-miss" data-act="miss" data-id="${h.id}" aria-pressed="${st === 'missed'}">${icon('x')} لم أنجز</button>
    </div>
    ${st && openNote ? noteBox(h, app.today, e) : ''}
  </article>`;
}

function noteBox(h, date, e) {
  const done = e.status === 'done';
  const tags = done ? TAGS_DONE : TAGS_MISSED;
  const s = statsFor(h);
  const enc = !done ? `<div class="encourage">${icon('return', 'sm')} ${s.done ? `لديك ${days(s.done)} من الإنجاز لم تضع، و${ENCOURAGE[(s.missed + s.done) % ENCOURAGE.length]}` : ENCOURAGE[s.missed % ENCOURAGE.length]}</div>` : '';
  return `<div class="note-box" data-note-for="${h.id}" data-d="${date}">
    ${enc}
    <label for="n-${h.id}">${done ? 'ما الذي ساعدك على الإنجاز اليوم؟' : 'ما الذي حال دون الإنجاز اليوم؟'} <span class="muted xsmall">(اختياري)</span></label>
    <div class="note-row"><textarea class="input" id="n-${h.id}" rows="2" maxlength="1000" placeholder="اكتب بحرية، أو تجاوز">${esc(e.note || '')}</textarea></div>
    <div class="tags">${tags.map(t => `<button class="tag-btn ${done ? '' : 'miss'}" data-tag="${esc(t)}" aria-pressed="${(e.tags || []).includes(t)}">${esc(t)}</button>`).join('')}</div>
    <div class="row" style="justify-content:space-between;margin-top:6px"><span class="saved-hint" style="flex:1"></span><button class="btn ghost sm" style="flex:none" data-act="close-note">إغلاق</button></div>
  </div>`;
}

function bindNoteBox(box, onChange) {
  const hid = box.dataset.noteFor, date = box.dataset.d;
  const ta = box.querySelector('textarea');
  const hint = box.querySelector('.saved-hint');
  let timer = null;
  const save = async () => {
    const tags = [...box.querySelectorAll('.tag-btn[aria-pressed="true"]')].map(b => b.dataset.tag);
    await saveNote(hid, date, ta.value.trim(), tags);
    hint.textContent = 'حُفظت الملاحظة';
    onChange && onChange();
  };
  ta.addEventListener('input', () => { hint.textContent = ''; clearTimeout(timer); timer = setTimeout(save, 450); });
  ta.addEventListener('blur', () => { if (timer) { clearTimeout(timer); timer = null; save(); } });
  box.querySelectorAll('.tag-btn').forEach(b => b.addEventListener('click', () => {
    b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'); save();
  }));
}

function refreshSummary() {
  const box = document.getElementById('today-summary');
  if (!box) return;
  const due = allHabits().filter(h => requiredToday(h));
  const doneN = due.filter(h => L.statusOf(entries(h.id), app.today) === 'done').length;
  const recN = due.filter(h => L.statusOf(entries(h.id), app.today)).length;
  box.innerHTML = summaryInner(due.length, doneN, recN);
}

function bindToday(v) {
  v.onclick = async (ev) => {
    const b = ev.target.closest('[data-act]'); if (!b) return;
    const act = b.dataset.act, id = b.dataset.id;
    if (act === 'add') return openHabitForm();
    if (act === 'open') return (location.hash = '#/habit/' + id);
    if (act === 'day') return openDayEditor(id, b.dataset.d, () => app.rerender());
    if (act === 'snooze') { await db.setKV('backupSnoozeUntil', L.addDays(app.today, 7)); return app.rerender(); }
    if (act === 'extend') return openHabitForm(habit(id), { extend: true });
    if (act === 'archive') { await archiveHabit(habit(id)); toast('أُرشفت العادة، وسجلها محفوظ ضمن الإحصائيات.'); return app.rerender(); }
    if (act === 'close-note') { b.closest('.note-box').querySelector('textarea').blur(); b.closest('.note-box').remove(); return; }
    if (act === 'done' || act === 'miss') {
      const target = act === 'done' ? 'done' : 'missed';
      const cur = L.statusOf(entries(id), app.today);
      const next = cur === target ? null : target;
      const res = await record(id, app.today, next);
      const card = v.querySelector(`.habit[data-hid="${id}"]`);
      const tmp = document.createElement('div');
      tmp.innerHTML = habitCard(habit(id), { openNote: !!next });
      const fresh = tmp.firstElementChild;
      card.replaceWith(fresh);
      const box = fresh.querySelector('.note-box');
      if (box) bindNoteBox(box);
      refreshSummary();
      if (!next) toast('أُلغي تسجيل اليوم لهذه العادة.');
      if (res) celebrate(res);
    }
  };
}

// ———————————————————— الاحتفاء ————————————————————
export function celebrate({ habit: h, milestone, challenge, stats }) {
  const title = challenge ? 'أتممت التحدي' : `${days(milestone.n)} من الاستمرارية`;
  const big = challenge ? (h.durationDays) : milestone.n;
  const msg = challenge
    ? `أكملت مدة تحدي «${esc(h.name)}» (${days(h.durationDays)}) بنسبة التزام ${pct(stats.rate)}. هذا أثر تراكمي يستحق التأمل.`
    : `حافظت على «${esc(h.name)}» ${days(milestone.n)} متتالية. ${milestone.n >= 30 ? 'ما كان بالأمس مجاهدة، قد يصبح غدًا سجية.' : 'قليل دائم خير من كثير منقطع.'}`;
  const { el, close } = sheet(`<div class="celebrate"><div class="badge"><span class="num">${big}<small>${streakUnit(big)}</small></span></div>
    <h3>${title}</h3><p>${msg}</p><button class="btn primary block" data-x>متابعة</button></div>`);
  el.querySelector('[data-x]').addEventListener('click', close);
}

// ———————————————————— عاداتي ————————————————————
export function renderHabits() {
  const hs = allHabits();
  const active = hs.filter(h => h.status === 'active' && !(statsFor(h).challengeComplete));
  const completed = hs.filter(h => h.status === 'active' && statsFor(h).challengeComplete);
  const paused = hs.filter(h => h.status === 'paused');
  const archived = hs.filter(h => h.status === 'archived');
  const row = h => {
    const s = statsFor(h);
    const sub = [
      h.status === 'paused' ? 'متوقفة مؤقتًا' : `سلسلة ${days(s.currentStreak)}`,
      `الالتزام ${pct(s.rate)}`,
      durationText(h),
    ].join(' · ');
    return `<a class="list-item" href="#/habit/${h.id}"><div class="grow"><div class="title">${esc(h.name)} <span class="chip ${h.type}" style="vertical-align:2px">${TYPE_LABEL[h.type]}</span></div>
      <div class="sub">${sub}</div>${h.durationDays ? `<div class="mini-bar"><i style="width:${Math.round((s.progress || 0) * 100)}%"></i></div>` : ''}</div>${icon('next', 'sm')}</a>`;
  };
  const sec = (t, list, hint = '') => list.length ? `<div class="section-title"><span>${t} <span class="muted small num">(${list.length})</span></span>${hint ? `<span class="hint">${hint}</span>` : ''}</div>${list.map(row).join('')}` : '';
  view().innerHTML = `
    <header class="topbar"><h1 class="page-title">عاداتي</h1><button class="btn primary sm" data-act="add">${icon('plus', 'sm')} عادة جديدة</button></header>
    ${hs.length === 0 ? emptyToday() : `
      ${sec('النشطة', active)}
      ${sec('تحديات مكتملة', completed, 'يمكن تمديدها أو أرشفتها')}
      ${sec('متوقفة مؤقتًا', paused, 'لا تُحتسب أيام الإيقاف')}
      ${sec('المؤرشفة', archived, 'سجلها محفوظ في الإحصائيات')}`}`;
  view().onclick = (ev) => { if (ev.target.closest('[data-act="add"]')) openHabitForm(); };
}

// ———————————————————— نموذج العادة ————————————————————
export function openHabitForm(existing = null, { extend = false } = {}) {
  const h = existing ? structuredClone(existing) : { name: '', type: 'build', startDate: app.today, durationDays: 30, frequency: { kind: 'daily' } };
  const presets = [[7, '7 أيام'], [30, '30 يومًا'], [90, '90 يومًا'], [100, '100 يوم'], [365, 'سنة'], ['custom', 'مخصصة'], [null, 'مفتوحة']];
  let dur = h.durationDays == null ? null : (L.DURATION_PRESETS.includes(h.durationDays) ? h.durationDays : 'custom');
  let freqDays = h.frequency?.kind === 'weekdays' ? [...h.frequency.days] : [];
  const wsOrder = Array.from({ length: 7 }, (_, i) => (weekStart() + i) % 7);
  const { el, close } = sheet(`
    <h2>${existing ? (extend ? 'تمديد التحدي' : 'تعديل العادة') : 'عادة جديدة'}</h2>
    <form id="hf" novalidate>
      <div class="field"><label for="hf-name">اسم العادة</label>
        <input class="input" id="hf-name" maxlength="60" required value="${esc(h.name)}" placeholder="مثال: قراءة 10 صفحات" autocomplete="off" ${extend ? '' : 'autofocus'}>
        <div class="error-text" id="hf-err" hidden>اكتب اسمًا للعادة.</div></div>
      <div class="field"><span class="label">نوع العادة</span>
        <div class="seg two" id="hf-type">
          <button type="button" data-v="build" aria-pressed="${h.type === 'build'}">بناء عادة إيجابية</button>
          <button type="button" data-v="quit" aria-pressed="${h.type === 'quit'}">التخلص من عادة سلبية</button></div>
        <div class="field-hint" id="hf-type-hint"></div></div>
      <div class="field"><label for="hf-start">تاريخ البداية</label>
        <input class="input" type="date" id="hf-start" value="${h.startDate}" max="${L.addDays(app.today, 365)}"></div>
      <div class="field"><span class="label">مدة التحدي</span>
        <div class="seg" id="hf-dur">${presets.map(([v, t]) => `<button type="button" data-v="${v}" aria-pressed="${String(dur) === String(v)}">${t}</button>`).join('')}</div>
        <div id="hf-custom" ${dur === 'custom' ? '' : 'hidden'} style="margin-top:8px"><div class="row"><input class="input" type="number" inputmode="numeric" min="1" max="3650" id="hf-days" value="${dur === 'custom' ? h.durationDays : ''}" placeholder="عدد الأيام"><span class="muted small" style="flex:none">يومًا</span></div></div>
        <div class="field-hint" id="hf-end"></div></div>
      <div class="field"><span class="label">التكرار</span>
        <div class="seg two" id="hf-freq">
          <button type="button" data-v="daily" aria-pressed="${h.frequency.kind === 'daily'}">يوميًا</button>
          <button type="button" data-v="weekdays" aria-pressed="${h.frequency.kind === 'weekdays'}">أيام محددة</button></div>
        <div class="days-pick" id="hf-days-pick" ${h.frequency.kind === 'weekdays' ? '' : 'hidden'}>${wsOrder.map(d => `<button type="button" data-d="${d}" aria-pressed="${freqDays.includes(d)}">${WD_SHORT[d]}</button>`).join('')}</div>
        <div class="error-text" id="hf-days-err" hidden>اختر يومًا واحدًا على الأقل.</div>
        ${existing ? `<div class="field-hint">تعديل التكرار أو تاريخ البداية يعيد حساب الإحصائيات وفق الجدول الجديد، ولا يحذف أي سجل.</div>` : ''}</div>
      <div class="sheet-actions"><button type="button" class="btn" data-x>إلغاء</button><button type="submit" class="btn primary">${existing ? 'حفظ' : 'إضافة العادة'}</button></div>
    </form>`);
  const $f = s => el.querySelector(s);
  const seg = (id, fn) => $f(id).addEventListener('click', e => {
    const b = e.target.closest('button[data-v]'); if (!b) return;
    $f(id).querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); fn(b.dataset.v);
  });
  const typeHint = () => { $f('#hf-type-hint').textContent = h.type === 'quit' ? 'في هذا النوع، «تم الإنجاز» يعني أنك نجحت في الامتناع عنها ذلك اليوم.' : ''; };
  const endHint = () => {
    const start = $f('#hf-start').value || app.today;
    let n = dur === 'custom' ? parseInt($f('#hf-days').value, 10) : dur;
    $f('#hf-end').textContent = n ? `ينتهي التحدي في ${fmtDate(L.addDays(start, n - 1))}` : dur === null ? 'دون تاريخ انتهاء؛ تستمر العادة حتى تقرر أرشفتها.' : '';
  };
  seg('#hf-type', v => { h.type = v; typeHint(); });
  seg('#hf-dur', v => { dur = v === 'null' ? null : v === 'custom' ? 'custom' : Number(v); $f('#hf-custom').hidden = dur !== 'custom'; if (dur === 'custom') $f('#hf-days').focus(); endHint(); });
  seg('#hf-freq', v => { h.frequency.kind = v; $f('#hf-days-pick').hidden = v !== 'weekdays'; });
  $f('#hf-days-pick').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'); });
  $f('#hf-start').addEventListener('input', endHint); $f('#hf-days').addEventListener('input', endHint);
  typeHint(); endHint();
  if (extend) setTimeout(() => $f('#hf-dur').scrollIntoView({ block: 'center' }), 80);
  el.querySelector('[data-x]').addEventListener('click', close);
  $f('#hf').addEventListener('submit', async e => {
    e.preventDefault();
    const name = $f('#hf-name').value.trim();
    $f('#hf-err').hidden = !!name;
    const sel = [...el.querySelectorAll('#hf-days-pick button[aria-pressed="true"]')].map(b => Number(b.dataset.d));
    const daysErr = h.frequency.kind === 'weekdays' && !sel.length;
    $f('#hf-days-err').hidden = !daysErr;
    let n = dur === 'custom' ? parseInt($f('#hf-days').value, 10) : dur;
    if (dur === 'custom' && !(n >= 1 && n <= 3650)) { $f('#hf-end').textContent = 'أدخل عدد أيام بين 1 و3650.'; return; }
    const start = L.isValidKey($f('#hf-start').value) ? $f('#hf-start').value : app.today;
    if (!name || daysErr) return;
    if (sel.length === 7) h.frequency = { kind: 'daily' };
    const target = existing ? habit(existing.id) : { id: db.uid(), status: 'active', pauses: [], order: Date.now() };
    target.name = name; target.type = h.type; target.startDate = start; target.durationDays = n ?? null;
    target.frequency = h.frequency.kind === 'weekdays' && sel.length < 7 ? { kind: 'weekdays', days: sel.sort() } : { kind: 'daily' };
    await db.saveHabit(target);
    if (!db.getKV('firstUseAt')) await db.setKV('firstUseAt', new Date().toISOString());
    invalidate();
    if (existing) {
      // تمديد تحدٍ مكتمل: نعيد إتاحة الاحتفاء بالإتمام الجديد
      const cel = db.getKV('celebrated', {});
      if (cel[target.id] && !statsFor(target).challengeComplete) { cel[target.id] = cel[target.id].filter(x => x !== 'challenge'); await db.setKV('celebrated', cel); }
    }
    close();
    toast(existing ? 'حُفظت التعديلات.' : 'أُضيفت العادة. بالتوفيق!');
    app.rerender();
  });
}

// ———————————————————— محرر اليوم ————————————————————
export function openDayEditor(hid, date, after) {
  const h = habit(hid); if (!h) return;
  const en = entries(hid);
  const e = en.get(date) || { status: null, note: '', tags: [] };
  let status = e.status || null;
  const req = L.isRequired(h, date, en);
  const future = date > app.today;
  const editable = req && !future;
  const tagsFor = st => st === 'missed' ? TAGS_MISSED : TAGS_DONE;
  let tags = [...(e.tags || [])];
  const { el, close } = sheet(`
    <h2>${fmtDMW(date)} <span class="muted small">${date.slice(0, 4)}</span></h2>
    <p class="muted small" style="margin:-8px 0 14px">${esc(h.name)}</p>
    ${!editable ? `<p class="insufficient">${future ? 'هذا اليوم لم يأتِ بعد.' : date < h.startDate ? 'هذا اليوم قبل بداية العادة.' : 'هذا اليوم ليس من الأيام المطلوبة لهذه العادة (غير مجدول أو ضمن فترة إيقاف).'}</p>
      ${e.note ? `<div class="note-item"><div class="body">${esc(e.note)}</div></div>` : ''}<div class="sheet-actions"><button class="btn" data-x>إغلاق</button></div>` : `
    <div class="field"><span class="label">حالة اليوم</span>
      <div class="seg" id="de-st">
        <button type="button" data-v="done" aria-pressed="${status === 'done'}">${icon('check', 'sm')} تم الإنجاز</button>
        <button type="button" data-v="missed" aria-pressed="${status === 'missed'}">${icon('x', 'sm')} لم أنجز</button>
        <button type="button" data-v="" aria-pressed="${!status}">غير مسجل</button></div></div>
    <div class="field"><label for="de-note" id="de-q"></label>
      <textarea class="input" id="de-note" rows="3" maxlength="1000" placeholder="ملاحظة اختيارية">${esc(e.note || '')}</textarea>
      <div class="tags" id="de-tags"></div></div>
    <div class="sheet-actions"><button class="btn" data-x>إلغاء</button><button class="btn primary" data-save>حفظ</button></div>`}`);
  el.querySelector('[data-x]').addEventListener('click', close);
  if (!editable) return;
  const q = el.querySelector('#de-q'), tagsBox = el.querySelector('#de-tags');
  const paint = () => {
    q.innerHTML = (status === 'done' ? 'ما الذي ساعدك على الإنجاز؟' : status === 'missed' ? 'ما الذي حال دون الإنجاز؟' : 'ملاحظة') + ' <span class="muted xsmall">(اختياري)</span>';
    tagsBox.innerHTML = status ? tagsFor(status).map(t => `<button type="button" class="tag-btn ${status === 'missed' ? 'miss' : ''}" data-tag="${esc(t)}" aria-pressed="${tags.includes(t)}">${esc(t)}</button>`).join('') : '';
  };
  paint();
  el.querySelector('#de-st').addEventListener('click', ev => {
    const b = ev.target.closest('button'); if (!b) return;
    el.querySelectorAll('#de-st button').forEach(x => x.setAttribute('aria-pressed', x === b));
    const ns = b.dataset.v || null;
    if (ns !== status) tags = tags.filter(t => tagsFor(ns).includes(t));
    status = ns; paint();
  });
  tagsBox.addEventListener('click', ev => {
    const b = ev.target.closest('.tag-btn'); if (!b) return;
    const t = b.dataset.tag; tags = tags.includes(t) ? tags.filter(x => x !== t) : [...tags, t];
    b.setAttribute('aria-pressed', tags.includes(t));
  });
  el.querySelector('[data-save]').addEventListener('click', async () => {
    await db.setEntry(hid, date, { status, note: el.querySelector('#de-note').value.trim(), tags: status ? tags : [] });
    invalidate();
    const res = status ? await checkMilestones(hid) : null;
    close(); toast('حُفظ اليوم.');
    after && after();
    if (res) celebrate(res);
  });
}

// ———————————————————— صفحة العادة ————————————————————
const detailState = { month: null, noteFilter: 'all', notesShown: 15 };

export function renderHabitDetail(id) {
  const h = habit(id);
  if (!h) { view().innerHTML = `<div class="empty"><h3>العادة غير موجودة</h3><p>ربما حُذفت.</p><a class="btn primary" href="#/habits">العودة إلى عاداتي</a></div>`; return; }
  if (!detailState.month || detailState.id !== id) { detailState.month = L.startOfMonth(app.today); detailState.id = id; detailState.noteFilter = 'all'; detailState.notesShown = 15; }
  const s = statsFor(h);
  const en = entries(id);
  const statusChip = h.status === 'paused' ? '<span class="chip">متوقفة مؤقتًا</span>' : h.status === 'archived' ? '<span class="chip">مؤرشفة</span>' : s.challengeComplete ? '<span class="chip build">تحدٍ مكتمل</span>' : '';
  view().innerHTML = `
    <header class="topbar"><button class="back-btn" data-act="back">${icon('prev', 'sm')} عاداتي</button>
      <div class="row" style="flex:none;gap:2px">
        <button class="icon-btn" data-act="edit" aria-label="تعديل" title="تعديل">${icon('edit')}</button>
        ${h.status === 'archived' ? '' : h.status === 'paused' ? `<button class="icon-btn" data-act="resume" aria-label="استئناف" title="استئناف">${icon('play')}</button>` : `<button class="icon-btn" data-act="pause" aria-label="إيقاف مؤقت" title="إيقاف مؤقت">${icon('pause')}</button>`}
        <button class="icon-btn" data-act="${h.status === 'archived' ? 'unarchive' : 'archive'}" aria-label="${h.status === 'archived' ? 'إلغاء الأرشفة' : 'أرشفة'}" title="${h.status === 'archived' ? 'إلغاء الأرشفة' : 'أرشفة'}">${icon('archive')}</button>
        <button class="icon-btn" data-act="delete" aria-label="حذف" title="حذف" style="color:var(--red-600)">${icon('trash')}</button></div></header>
    <h1 class="page-title">${esc(h.name)}</h1>
    <div class="habit-meta" style="margin:6px 0 14px"><span class="chip ${h.type}">${TYPE_LONG[h.type]}</span>${statusChip}<span>بدأت ${fmtDate(h.startDate)}</span><span>${esc(freqText(h))}</span></div>
    ${h.type === 'quit' ? `<p class="muted small" style="margin-top:-6px">الإنجاز هنا يعني نجاحك في الامتناع عنها خلال اليوم.</p>` : ''}

    <section class="card">
      <div class="row" style="justify-content:space-between"><strong>${h.durationDays ? 'تقدم التحدي' : 'مدة مفتوحة'}</strong>
        <span class="muted small">${h.durationDays ? `${durationText(h)} · ينتهي ${fmtDate(s.end)}` : `اليوم ${s.elapsedDays} منذ البداية`}</span></div>
      ${h.durationDays ? `<div class="progress" style="margin:10px 0 6px"><i style="width:${Math.round((s.progress || 0) * 100)}%"></i></div>
      <div class="row small muted" style="justify-content:space-between"><span>${s.notStarted ? 'لم يبدأ بعد' : `مضى ${days(s.elapsedDays)} (${Math.round((s.progress || 0) * 100)}%)`}</span><span>${s.challengeComplete ? 'اكتمل التحدي' : `متبقٍ ${days(s.remainingDays)}`}</span></div>` : ''}
    </section>

    <div class="kpis k3" style="margin-top:12px">
      <div class="kpi"><div class="v num">${s.currentStreak}</div><div class="k">السلسلة الحالية</div></div>
      <div class="kpi"><div class="v num">${s.longestStreak}</div><div class="k">أطول سلسلة</div></div>
      <div class="kpi"><div class="v num">${pct(s.rate)}</div><div class="k">نسبة الالتزام</div></div>
      <div class="kpi good"><div class="v num">${s.done}</div><div class="k">أيام الإنجاز</div></div>
      <div class="kpi bad"><div class="v num">${s.missed}</div><div class="k">أيام الإخفاق</div></div>
      <div class="kpi"><div class="v num" style="color:var(--muted)">${s.unrecorded}</div><div class="k">أيام غير مسجلة</div></div>
    </div>
    ${s.unrecorded ? `<p class="muted xsmall" style="margin:6px 2px 0">الأيام غير المسجلة لا تُعدّ إخفاقًا ولا تدخل في النسبة، لكنها توقف السلسلة المتصلة. اضغط أي يوم في التقويم لتسجيله.</p>` : ''}

    <div class="section-title"><span>التقويم</span></div>
    <section class="card" id="cal-card">${calendar(h)}</section>

    <div class="section-title"><span>تطور الالتزام</span><span class="hint">${trendHint(h)}</span></div>
    <section class="card">${habitTrend(h)}</section>

    <div class="section-title"><span>العودة بعد التعثر</span></div>
    <section class="card">${recoveryBlock(s)}</section>

    <div class="section-title"><span>محطات الإنجاز</span></div>
    <section class="card">${milestonesGrid(h, s)}</section>

    <div class="section-title"><span>أسباب النجاح والإخفاق</span></div>
    <section class="card">${reasonsBlock([...en.values()])}</section>

    <div class="section-title"><span>سجل الملاحظات</span></div>
    <section class="card" id="notes-card">${notesLog(h)}</section>`;
  bindCharts(view());
  view().onclick = async (ev) => {
    const b = ev.target.closest('[data-act]'); if (!b) return;
    const act = b.dataset.act;
    if (act === 'back') return history.length > 1 ? history.back() : (location.hash = '#/habits');
    if (act === 'edit') return openHabitForm(h);
    if (act === 'pause') { await pauseHabit(h); toast('أوقفت العادة مؤقتًا؛ لن تُحتسب أيام الإيقاف.'); return app.rerender(); }
    if (act === 'resume') { await resumeHabit(h); toast('مرحبًا بعودتك! استُؤنفت العادة.'); return app.rerender(); }
    if (act === 'archive') {
      if (await confirmDialog({ title: 'أرشفة العادة؟', message: 'ستختفي من قائمة اليوم، ويبقى سجلها كاملًا ضمن الإحصائيات. يمكنك إلغاء الأرشفة لاحقًا.', ok: 'أرشفة' })) {
        await archiveHabit(h); toast('أُرشفت العادة.'); app.rerender();
      } return;
    }
    if (act === 'unarchive') { await unarchiveHabit(h); toast('عادت العادة إلى قائمتك.'); return app.rerender(); }
    if (act === 'delete') {
      if (await confirmDialog({ title: 'حذف العادة نهائيًا؟', message: `سيُحذف «${esc(h.name)}» وجميع سجلاته وملاحظاته (${days(en.size)}) ولا يمكن التراجع. إن أردت الاحتفاظ بالسجل فاختر الأرشفة بدلًا من الحذف.`, ok: 'حذف نهائي', danger: true })) {
        await db.deleteHabit(h.id); invalidate(); toast('حُذفت العادة.'); location.hash = '#/habits';
      } return;
    }
    if (act === 'cal-prev' || act === 'cal-next') { detailState.month = L.addMonths(detailState.month, act === 'cal-prev' ? -1 : 1); return paintCal(h); }
    if (act === 'cal-py' || act === 'cal-ny') { detailState.month = L.addMonths(detailState.month, act === 'cal-py' ? -12 : 12); return paintCal(h); }
    if (act === 'cal-today') { detailState.month = L.startOfMonth(app.today); return paintCal(h); }
    if (act === 'day') return openDayEditor(h.id, b.dataset.d, () => app.rerender());
    if (act === 'more-notes') { detailState.notesShown += 30; document.getElementById('notes-card').innerHTML = notesLog(h); return; }
    if (act === 'nf') { detailState.noteFilter = b.dataset.v; detailState.notesShown = 15; document.getElementById('notes-card').innerHTML = notesLog(h); }
  };
}
function paintCal(h) { document.getElementById('cal-card').innerHTML = calendar(h); }

function calendar(h) {
  const m0 = detailState.month, m1 = L.endOfMonth(m0);
  const en = entries(h.id);
  const ws = weekStart();
  const lead = (L.weekday(m0) - ws + 7) % 7;
  let cells = Array.from({ length: 7 }, (_, i) => `<div class="dow">${WD_MIN[(ws + i) % 7]}</div>`).join('');
  for (let i = 0; i < lead; i++) cells += `<div class="c blank"></div>`;
  for (const k of L.eachDay(m0, m1)) {
    const req = L.isRequired(h, k, en);
    const e = en.get(k);
    let cls;
    if (k > app.today) cls = req ? 'future' : 'off';
    else if (!req) cls = 'off';
    else cls = e?.status || (k === app.today ? 'pending' : 'unrec');
    const note = e && (e.note || (e.tags && e.tags.length)) ? 'has-note' : '';
    const lbl = { done: 'تم الإنجاز', missed: 'لم يُنجز', unrec: 'غير مسجل', pending: 'لم يُسجل بعد', off: 'غير مطلوب', future: 'قادم' }[cls];
    cells += `<button class="c ${cls === 'pending' ? 'unrec' : cls} ${k === app.today ? 'today' : ''} ${note}" data-act="day" data-d="${k}" aria-label="${fmtDM(k)}: ${lbl}" title="${lbl}">${Number(k.slice(8))}</button>`;
  }
  const canPrev = m0 > L.startOfMonth(h.startDate);
  return `<div class="cal-head">
      <div class="row" style="flex:none;gap:0"><button class="icon-btn" data-act="cal-py" aria-label="السنة السابقة" title="السنة السابقة">${icon('prev', 'sm')}${icon('prev', 'sm')}</button>
      <button class="icon-btn" data-act="cal-prev" aria-label="الشهر السابق" ${canPrev ? '' : 'style="opacity:.35"'}>${icon('prev')}</button></div>
      <button class="btn ghost sm t" data-act="cal-today" title="العودة إلى الشهر الحالي">${fmtMonthYear(m0)}</button>
      <div class="row" style="flex:none;gap:0"><button class="icon-btn" data-act="cal-next" aria-label="الشهر التالي">${icon('next')}</button>
      <button class="icon-btn" data-act="cal-ny" aria-label="السنة التالية" title="السنة التالية">${icon('next', 'sm')}${icon('next', 'sm')}</button></div></div>
    <div class="cal">${cells}</div>
    <div class="legend"><span><i class="lg-done"></i>تم الإنجاز</span><span><i class="lg-missed"></i>لم يُنجز</span><span><i class="lg-unrec"></i>غير مسجل</span><span><i class="lg-off"></i>غير مطلوب</span></div>`;
}

function trendHint(h) {
  const len = L.diffDays(h.startDate, app.today) + 1;
  return len <= 31 ? 'يوميًا' : len <= 120 ? 'أسبوعيًا' : 'شهريًا';
}
function habitTrend(h) {
  if (h.startDate > app.today) return `<p class="insufficient">لم تبدأ العادة بعد.</p>`;
  const to = h.status === 'archived' && h.archivedOn ? L.minKey(app.today, h.archivedOn) : app.today;
  const from = L.diffDays(h.startDate, to) < 6 ? L.addDays(to, -6) : h.startDate;
  const bs = L.buckets(from, to);
  const en = entries(h.id);
  const pts = bs.map(b => {
    const c = L.rangeCounts(h, en, b.from, b.to, app.today);
    const r = L.rateOf(c);
    const label = b.unit === 'day' ? fmtDM(b.from).split(' ')[0] : b.unit === 'week' ? fmtDM(b.from) : fmtMonthShort(b.from);
    return { label, value: r, tip: `${b.unit === 'month' ? fmtMonthYear(b.from) : b.unit === 'week' ? 'أسبوع ' + fmtDM(b.from) : fmtDMW(b.from)}: ${r == null ? 'لا تسجيل' : pct(r)} (${c.done} إنجاز، ${c.missed} إخفاق)` };
  });
  return lineChart(pts, { emptyMsg: 'سجّل بضعة أيام ليظهر تطور الالتزام هنا.' });
}

function recoveryBlock(s) {
  if (!s.lapses) return `<div class="insight"><span class="badge-ic">${icon('return')}</span><div><h4>لا تعثرات مسجلة</h4><p>لم تسجل أي يوم إخفاق حتى الآن. عندما يحدث، سنقيس هنا سرعة عودتك، فالعودة أهم من الكمال.</p></div></div>`;
  const nextDay = s.recoveryGaps.filter(g => g === 1).length;
  return `<div class="kpis k3">
      <div class="kpi"><div class="v num">${s.lapses}</div><div class="k">مرات الانقطاع</div></div>
      <div class="kpi good"><div class="v num">${s.recoveries}</div><div class="k">مرات العودة</div></div>
      <div class="kpi"><div class="v num">${s.avgRecovery == null ? '—' : fmt1(s.avgRecovery)}</div><div class="k">متوسط العودة (بالأيام المطلوبة)</div></div></div>
    <p class="small" style="margin:10px 2px 0;color:var(--ink-2)">${s.recoveries ? `عدت بعد ${pct(s.recoveries / s.lapses)} من التعثرات${nextDay ? `، منها ${times(nextDay)} في اليوم المطلوب التالي مباشرة` : ''}.` : 'لم تُسجَّل عودة بعد التعثر حتى الآن.'}
    ${s.inLapse ? ' آخر تسجيل كان تعثرًا؛ خطوة واحدة تكفي لتعود.' : ''}</p>`;
}

export function milestonesGrid(h, s) {
  const got = new Map(s.milestones.map(m => [m.n, m.date]));
  let html = `<div class="ms-grid">${L.MILESTONES.map(n => `<div class="ms ${got.has(n) ? 'got' : ''}"><div class="n num">${n}</div><div class="d">${got.has(n) ? fmtDate(got.get(n)) : 'يومًا متتاليًا'}</div></div>`).join('')}</div>`;
  if (h.durationDays) html += `<div class="banner ${s.challengeComplete ? 'complete' : ''}" style="margin:10px 0 0">${icon('flag')}<div class="grow">${s.challengeComplete ? `أتممت تحدي ${durationText(h)} في ${fmtDate(s.challengeCompletedOn)}.` : `إتمام التحدي (${durationText(h)}) — متبقٍ ${days(s.remainingDays)}.`}</div></div>`;
  return html;
}

export function reasonsBlock(list) {
  const ok = reasonsAnalysis(list, 'done'), bad = reasonsAnalysis(list, 'missed');
  const block = (r, title, cls) => {
    const items = [...r.tags, ...r.phrases, ...r.words];
    const max = Math.max(1, ...items.map(i => i.count));
    return `<h4 style="margin:0 0 4px;font-size:.9rem">${title}</h4>${!r.total ? `<p class="insufficient">لا توجد ملاحظات مسجلة بعد.</p>`
      : !r.enough ? `<p class="insufficient">عدد الملاحظات المسجلة: ${r.total}. لا يظهر سبب متكرر بعد؛ نعدّ السبب متكررًا إذا ورد مرتين على الأقل.</p>`
      : `<ul class="reason-list ${cls}">${items.slice(0, 7).map(i => `<li><span class="lbl">${esc(i.label)}</span><span class="bar"><i style="width:${i.count / max * 100}%"></i></span><span class="cnt num">${i.count}×</span></li>`).join('')}</ul>`}`;
  };
  return block(ok, 'ما ساعدك على الإنجاز', '') + '<hr class="sep">' + block(bad, 'ما حال دون الإنجاز', 'miss');
}

function notesLog(h) {
  const f = detailState.noteFilter;
  const list = [...entries(h.id).values()].filter(e => (e.note || (e.tags && e.tags.length)) && (f === 'all' || e.status === f)).sort((a, b) => b.date.localeCompare(a.date));
  const tabs = `<div class="filters">${[['all', 'الكل'], ['done', 'عند الإنجاز'], ['missed', 'عند الإخفاق']].map(([v, t]) => `<button data-act="nf" data-v="${v}" aria-pressed="${f === v}">${t}</button>`).join('')}</div>`;
  if (!list.length) return tabs + `<p class="insufficient">لا توجد ملاحظات${f !== 'all' ? ' في هذا التصنيف' : ''}. الملاحظات اختيارية، وتساعدك على فهم ما ينجح معك.</p>`;
  const more = list.length > detailState.notesShown;
  return tabs + `<p class="xsmall muted" style="margin:0 0 4px">${list.length} ملاحظة</p>` + list.slice(0, detailState.notesShown).map(e => `<div class="note-item" role="button" data-act="day" data-d="${e.date}" style="cursor:pointer">
    <div class="when"><span class="dot ${e.status || 'unrec'}"></span>${fmtDMW(e.date)} ${e.date.slice(0, 4)}</div>
    ${e.note ? `<div class="body">${esc(e.note)}</div>` : ''}${e.tags?.length ? `<div class="tags" style="margin-top:4px">${e.tags.map(t => `<span class="chip">${esc(t)}</span>`).join('')}</div>` : ''}</div>`).join('') + (more ? `<button class="btn ghost block" data-act="more-notes">عرض المزيد</button>` : '');
}
