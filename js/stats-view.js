// الإحصائيات: نظرة عامة، فهم السلوك، المراجعة الأسبوعية، المحطات
import * as db from './db.js';
import * as L from './logic.js';
import { app, allHabits, habit, entries, entriesByHabit, statsFor, weekStart, earliestStart, TYPE_LABEL } from './core.js';
import { esc, icon, days, times, pct, fmt1, fmtDate, fmtDM, fmtDMW, fmtMonthYear, fmtMonthShort, toast, habitsN } from './ui.js';
import { lineChart, heatmap, barList, bindCharts } from './charts.js';
import { weekdayAnalysis, recoveryAnalysis, WEEKDAYS } from './insights.js';
import { reasonsBlock, durationText } from './views.js';

const view = () => document.getElementById('view');
export const statsState = { tab: 'overview', period: 'month', habitId: 'all', from: null, to: null, year: null, reviewWeek: null };

const TABS = [['overview', 'نظرة عامة'], ['insights', 'فهم السلوك'], ['review', 'المراجعة'], ['milestones', 'المحطات']];
const PERIODS = [['week', 'الأسبوع'], ['month', 'الشهر'], ['quarter', 'الربع'], ['year', 'السنة'], ['all', 'كل الفترات'], ['custom', 'مخصصة']];

export function renderStats(sub) {
  if (sub && TABS.some(t => t[0] === sub)) statsState.tab = sub;
  const hs = allHabits();
  view().innerHTML = `<header class="topbar"><h1 class="page-title">الإحصائيات</h1></header>
    <div class="tabs" role="tablist">${TABS.map(([k, t]) => `<button role="tab" data-tab="${k}" aria-selected="${statsState.tab === k}">${t}</button>`).join('')}</div>
    <div id="stats-body"></div>`;
  view().querySelector('.tabs').onclick = (e) => {
    const b = e.target.closest('[data-tab]'); if (!b) return;
    statsState.tab = b.dataset.tab;
    history.replaceState(null, '', '#/stats/' + b.dataset.tab);
    renderStats();
  };
  const body = document.getElementById('stats-body');
  if (!hs.length && statsState.tab !== 'review') {
    body.innerHTML = `<div class="card empty"><img src="assets/icons/logo-mark.svg" alt=""><h3>لا توجد بيانات بعد</h3><p>تظهر الإحصائيات بعد إضافة عادة وتسجيل أيامها. لا نعرض أرقامًا تجريبية.</p><a class="btn primary" href="#/today">ابدأ من صفحة اليوم</a></div>`;
    return;
  }
  ({ overview, insights, review, milestones })[statsState.tab](body);
  bindCharts(body);
}

function habitFilterSelect(includeAll = true) {
  const hs = allHabits();
  return `<select class="input" id="f-habit" aria-label="تصفية حسب العادة">
    ${includeAll ? `<option value="all">جميع العادات</option>` : ''}
    ${hs.map(h => `<option value="${h.id}" ${statsState.habitId === h.id ? 'selected' : ''}>${esc(h.name)}${h.status === 'archived' ? ' (مؤرشفة)' : h.status === 'paused' ? ' (متوقفة)' : ''}</option>`).join('')}</select>`;
}

function currentRange() {
  const p = statsState.period;
  if (p === 'custom') {
    if (!statsState.from) { statsState.from = L.addDays(app.today, -29); statsState.to = app.today; }
    return { from: statsState.from, to: statsState.to };
  }
  return L.periodRange(p, app.today, { weekStart: weekStart(), earliest: earliestStart() || app.today });
}

function selectedHabits() {
  const hs = allHabits();
  if (statsState.habitId !== 'all') { const h = habit(statsState.habitId); if (h) return [h]; statsState.habitId = 'all'; }
  return hs;
}

function aggregate(hs, range) {
  const per = hs.map(h => ({ h, c: L.rangeCounts(h, entries(h.id), range.from, range.to, app.today) }));
  return { per, total: L.sumCounts(per.map(x => x.c)) };
}

// ————————————— نظرة عامة —————————————
function overview(body) {
  const range = currentRange();
  const hs = selectedHabits();
  const { per, total } = aggregate(hs, range);
  const rate = L.rateOf(total);
  // نقارن الفترة الجارية بالعدد نفسه من الأيام في بداية الفترة السابقة حتى تكون المقارنة عادلة
  let prevR = L.previousRange(statsState.period, range);
  let partial = false;
  if (prevR && range.to > app.today && range.from <= app.today) {
    const cut = L.addDays(prevR.from, L.diffDays(range.from, app.today));
    if (cut < prevR.to) { prevR = { from: prevR.from, to: cut }; partial = true; }
  }
  const prev = prevR ? aggregate(hs, prevR).total : null;
  const prevRate = prev ? L.rateOf(prev) : null;
  const activeN = allHabits().filter(h => h.status === 'active').length;
  const completed = hs.filter(h => { const s = statsFor(h); return s.challengeComplete && s.challengeCompletedOn >= range.from && s.challengeCompletedOn <= range.to; }).length;
  const completedAll = allHabits().filter(h => statsFor(h).challengeComplete).length;
  const delta = (a, b, isRate) => {
    if (a == null || b == null) return `<span class="delta flat">لا مقارنة</span>`;
    const d = isRate ? Math.round((a - b) * 100) : a - b;
    if (d === 0) return `<span class="delta flat">كما في الفترة السابقة</span>`;
    return `<span class="delta ${d > 0 ? 'up' : 'down'}">${d > 0 ? '▲' : '▼'} ${Math.abs(d)}${isRate ? ' نقطة' : ''} عن السابقة</span>`;
  };
  const ranked = per.map(x => ({ ...x, r: L.rateOf(x.c), n: x.c.done + x.c.missed })).filter(x => x.n >= 3);
  const top = [...ranked].sort((a, b) => b.r - a.r || b.n - a.n).filter(x => x.r >= .6).slice(0, 3);
  const attention = per.map(x => {
    const r = L.rateOf(x.c), n = x.c.done + x.c.missed;
    const s = statsFor(x.h);
    const reasons = [];
    if (n >= 3 && r < .6) reasons.push(`الالتزام ${pct(r)}`);
    if (x.c.unrecorded >= 3 && x.c.unrecorded / Math.max(1, x.c.required - x.c.pending) > .3) reasons.push(`${days(x.c.unrecorded)} غير مسجلة`);
    if (x.h.status === 'active' && s.inLapse) reasons.push('آخر تسجيل كان تعثرًا');
    return { ...x, reasons, r };
  }).filter(x => x.reasons.length && x.h.status !== 'archived').slice(0, 4);
  const year = statsState.year || Number(app.today.slice(0, 4));
  const firstYear = Number((earliestStart() || app.today).slice(0, 4));

  body.innerHTML = `
    <div class="filters" role="group" aria-label="الفترة">${PERIODS.map(([k, t]) => `<button data-period="${k}" aria-pressed="${statsState.period === k}">${t}</button>`).join('')}</div>
    ${statsState.period === 'custom' ? `<div class="row" style="margin-bottom:8px"><label class="small">من<input class="input" type="date" id="f-from" value="${range.from}" max="${app.today}"></label><label class="small">إلى<input class="input" type="date" id="f-to" value="${range.to}"></label></div>` : ''}
    <div class="filter-row">${habitFilterSelect()}</div>
    <div class="range-label">${fmtDate(range.from)} — ${fmtDate(L.minKey(range.to, app.today))}${range.to > app.today ? ' (حتى اليوم)' : ''}</div>

    <div class="kpis k3">
      <div class="kpi"><div class="v num">${pct(rate)}</div><div class="k">نسبة الالتزام</div>${prevR ? delta(rate, prevRate, true) : ''}</div>
      <div class="kpi good"><div class="v num">${total.done}</div><div class="k">أيام الإنجاز</div>${prevR ? delta(total.done, prev.done) : ''}</div>
      <div class="kpi bad"><div class="v num">${total.missed}</div><div class="k">أيام الإخفاق</div></div>
      <div class="kpi"><div class="v num" style="color:var(--muted)">${total.unrecorded}</div><div class="k">غير مسجلة (لا تدخل في النسبة)</div></div>
      <div class="kpi"><div class="v num">${activeN}</div><div class="k">العادات النشطة</div></div>
      <div class="kpi"><div class="v num">${completed}<small> / ${completedAll} إجمالًا</small></div><div class="k">تحديات مكتملة في الفترة</div></div>
    </div>
    <details class="explain" style="margin-top:10px"><summary>${icon('info', 'sm')} كيف نحسب نسبة الالتزام؟</summary>
      <ul><li><strong>نسبة الالتزام = أيام الإنجاز ÷ (أيام الإنجاز + أيام الإخفاق)</strong> ضمن الأيام المطلوبة فقط.</li>
      <li>تُستبعد الأيام غير المطلوبة (خارج أيام العادة المحددة، أو قبل بدايتها، أو بعد انتهاء التحدي، أو أثناء الإيقاف المؤقت أو بعد الأرشفة).</li>
      <li>تُستبعد الأيام المستقبلية. واليوم الجاري لا يُحتسب إلا إذا سجلته.</li>
      <li>الأيام الماضية غير المسجلة تُعرض مستقلة ولا تُعامل كإخفاق، حتى لا تكون النسبة مضللة.</li>
      ${prevR ? `<li>المقارنة مع الفترة السابقة${partial ? ' بالعدد نفسه من الأيام' : ' المماثلة'}: ${fmtDate(prevR.from)} — ${fmtDate(prevR.to)}${prevRate == null ? ' (لا بيانات مسجلة فيها)' : ` (الالتزام فيها ${pct(prevRate)})`}.</li>` : ''}</ul></details>

    <div class="section-title"><span>تطور نسبة الالتزام</span></div>
    <section class="card">${trendChart(hs, range)}</section>

    ${prevR ? `<div class="section-title"><span>مقارنة بالفترة السابقة</span><span class="hint">${fmtDM(prevR.from)} — ${fmtDM(prevR.to)}${partial ? ' (المدة نفسها)' : ''}</span></div>
    <section class="card"><div class="table-scroll"><table class="data"><thead><tr><th></th><th>الحالية</th><th>السابقة</th></tr></thead><tbody>
      <tr><td>نسبة الالتزام</td><td class="num">${pct(rate)}</td><td class="num">${pct(prevRate)}</td></tr>
      <tr><td>أيام الإنجاز</td><td class="num">${total.done}</td><td class="num">${prev.done}</td></tr>
      <tr><td>أيام الإخفاق</td><td class="num">${total.missed}</td><td class="num">${prev.missed}</td></tr>
      <tr><td>غير مسجلة</td><td class="num">${total.unrecorded}</td><td class="num">${prev.unrecorded}</td></tr></tbody></table></div></section>` : ''}

    ${hs.length > 1 ? `<div class="section-title"><span>الأكثر التزامًا</span></div>
    <section class="card">${top.length ? top.map(x => `<a class="list-item" href="#/habit/${x.h.id}" style="border:0;padding:6px 0"><div class="grow"><div class="title">${esc(x.h.name)}</div><div class="mini-bar"><i style="width:${x.r * 100}%"></i></div></div><span class="num" style="font-weight:700;color:var(--green-700)">${pct(x.r)}</span></a>`).join('')
      : `<p class="insufficient">لا توجد بعد عادة بنسبة التزام 60% فأكثر مع 3 أيام مسجلة على الأقل في هذه الفترة.</p>`}</section>
    <div class="section-title"><span>تحتاج إلى اهتمام</span></div>
    <section class="card">${attention.length ? attention.map(x => `<a class="list-item" href="#/habit/${x.h.id}" style="border:0;padding:6px 0"><div class="grow"><div class="title">${esc(x.h.name)}</div><div class="sub">${x.reasons.join(' · ')}</div></div>${icon('next', 'sm')}</a>`).join('')
      : `<p class="small muted" style="margin:0">لا توجد عادة تستدعي القلق في هذه الفترة. أحسنت.</p>`}</section>` : ''}

    <div class="section-title"><span>الخريطة الحرارية</span>
      <span class="row" style="flex:none;gap:0"><button class="icon-btn" data-year="${year - 1}" ${year <= firstYear ? 'disabled style="opacity:.3"' : ''} aria-label="السنة السابقة">${icon('prev', 'sm')}</button><strong class="num">${year}</strong><button class="icon-btn" data-year="${year + 1}" ${year >= Number(app.today.slice(0, 4)) ? 'disabled style="opacity:.3"' : ''} aria-label="السنة التالية">${icon('next', 'sm')}</button></span></div>
    <section class="card">${heatmap(year, app.today, dayAgg(hs), weekStart())}</section>

    <div class="section-title"><span>تفاصيل العادات في الفترة</span></div>
    <section class="card"><div class="table-scroll"><table class="data"><thead><tr><th>العادة</th><th>إنجاز</th><th>إخفاق</th><th>غير مسجل</th><th>الالتزام</th></tr></thead>
    <tbody>${per.map(x => `<tr><td><a href="#/habit/${x.h.id}">${esc(x.h.name)}</a></td><td class="num">${x.c.done}</td><td class="num">${x.c.missed}</td><td class="num">${x.c.unrecorded}</td><td class="num">${pct(L.rateOf(x.c))}</td></tr>`).join('')}</tbody></table></div></section>`;

  body.onclick = (e) => {
    const p = e.target.closest('[data-period]');
    if (p) { statsState.period = p.dataset.period; return renderStats(); }
    const y = e.target.closest('[data-year]');
    if (y && !y.disabled) { statsState.year = Number(y.dataset.year); return renderStats(); }
  };
  body.querySelector('#f-habit').onchange = (e) => { statsState.habitId = e.target.value; renderStats(); };
  const f = body.querySelector('#f-from'), t = body.querySelector('#f-to');
  if (f) {
    const upd = () => {
      if (!L.isValidKey(f.value) || !L.isValidKey(t.value)) return;
      if (f.value > t.value) { toast('تاريخ البداية بعد تاريخ النهاية.'); return; }
      statsState.from = f.value; statsState.to = t.value; renderStats();
    };
    f.onchange = upd; t.onchange = upd;
  }
}

function dayAgg(hs) {
  const ens = hs.map(h => [h, entries(h.id)]);
  return (k) => {
    let done = 0, missed = 0, required = 0;
    for (const [h, en] of ens) {
      if (!L.isRequired(h, k, en)) continue;
      required++;
      const st = L.statusOf(en, k);
      if (st === 'done') done++; else if (st === 'missed') missed++;
    }
    return required ? { done, missed, required } : null;
  };
}

function trendChart(hs, range) {
  const to = L.minKey(range.to, app.today);
  if (range.from > to) return `<p class="insufficient">الفترة في المستقبل.</p>`;
  const bs = L.buckets(range.from, range.to).filter(b => b.from <= app.today);
  const pts = bs.map(b => {
    const t = L.sumCounts(hs.map(h => L.rangeCounts(h, entries(h.id), b.from, b.to, app.today)));
    const r = L.rateOf(t);
    const label = b.unit === 'day' ? String(Number(b.from.slice(8))) : b.unit === 'week' ? fmtDM(b.from) : fmtMonthShort(b.from);
    const name = b.unit === 'month' ? fmtMonthYear(b.from) : b.unit === 'week' ? `أسبوع ${fmtDM(b.from)}` : fmtDMW(b.from);
    return { label, value: r, tip: `${name}: ${r == null ? 'لا تسجيل' : pct(r)} — ${t.done} إنجاز، ${t.missed} إخفاق${t.unrecorded ? `، ${t.unrecorded} غير مسجل` : ''}` };
  });
  return lineChart(pts) + `<p class="xsmall muted" style="margin:6px 0 0">${bs[0]?.unit === 'day' ? 'كل نقطة يوم' : bs[0]?.unit === 'week' ? 'كل نقطة أسبوع' : 'كل نقطة شهر'}، والزمن يتقدم من اليمين إلى اليسار. الفجوات تعني عدم وجود أيام مسجلة.</p>`;
}

// ————————————— فهم السلوك —————————————
function insights(body) {
  const hs = selectedHabits();
  const from = earliestStart() || app.today;
  const ebh = entriesByHabit();
  const wd = weekdayAnalysis(hs, ebh, from, app.today, app.today);
  const rec = recoveryAnalysis(hs, ebh, app.today);
  const allEntries = hs.flatMap(h => [...entries(h.id).values()]);
  const notes = allEntries.filter(e => e.note).sort((a, b) => b.date.localeCompare(a.date) || (b.updatedAt || '').localeCompare(a.updatedAt || '')).slice(0, 12);
  const pastChallenges = hs.filter(h => statsFor(h).challengeComplete || h.status === 'archived');
  const ws = weekStart();
  const order = Array.from({ length: 7 }, (_, i) => (ws + i) % 7);

  body.innerHTML = `
    <div class="filter-row">${habitFilterSelect()}</div>
    <p class="small muted" style="margin:-4px 2px 12px">تحليلات مبنية على ما سجلته فعلًا منذ ${fmtDate(from)}. لا نستنتج نمطًا إذا كانت البيانات غير كافية.</p>

    <div class="section-title"><span>أيام الأسبوع</span></div>
    <section class="card">
      ${wd.best ? `<div class="insight"><span class="badge-ic">${icon('streak')}</span><div><h4>أكثر الأيام التزامًا: ${wd.best.name}</h4><p>التزمت فيه بنسبة ${pct(wd.best.rate)} من ${days(wd.best.n)} مسجلة.</p></div></div>
        <div class="insight" style="margin-top:12px"><span class="badge-ic warm">${icon('info')}</span><div><h4>أقل الأيام التزامًا: ${wd.worst.name}</h4><p>بنسبة ${pct(wd.worst.rate)} من ${days(wd.worst.n)} مسجلة. قد يستحق هذا اليوم تخطيطًا مسبقًا أو تذكيرًا خاصًا.</p></div></div>`
        : `<p class="insufficient">${wd.reason}</p>`}
      ${wd.rows.some(r => r.n) ? `<div style="margin-top:12px">${barList(order.map(i => wd.rows[i]).map(r => ({ label: r.name, value: r.rate, n: r.n, tip: `${r.done} إنجاز، ${r.missed} إخفاق` })))}</div><p class="xsmall muted" style="margin:6px 0 0">بين القوسين: عدد الأيام المسجلة.</p>` : ''}
    </section>

    <div class="section-title"><span>العودة بعد التعثر</span></div>
    <section class="card">${!rec.lapses ? `<p class="insufficient">لم تسجل أي يوم إخفاق بعد، فلا يمكن قياس معدل العودة.</p>` : `
      <div class="kpis k3">
        <div class="kpi"><div class="v num">${pct(rec.rate)}</div><div class="k">معدل العودة</div></div>
        <div class="kpi"><div class="v num">${rec.avg == null ? '—' : fmt1(rec.avg)}</div><div class="k">متوسط أيام العودة</div></div>
        <div class="kpi good"><div class="v num">${rec.nextDay}</div><div class="k">عودة في اليوم التالي</div></div></div>
      <p class="small" style="margin:10px 2px 0;color:var(--ink-2)">عدد مرات الانقطاع: ${rec.lapses}، وعدد مرات العودة: ${rec.recoveries}.${rec.ongoing ? ` آخر تسجيل في ${habitsN(rec.ongoing)} كان تعثرًا.` : ''} يُقاس زمن العودة بعدد الأيام المطلوبة من أول إخفاق حتى أول إنجاز بعده.</p>`}</section>

    <div class="section-title"><span>الأسباب المتكررة</span></div>
    <section class="card">${reasonsBlock(allEntries)}</section>

    <div class="section-title"><span>ملاحظاتك الأخيرة</span></div>
    <section class="card">${notes.length ? notes.map(e => `<div class="note-item"><div class="when"><span class="dot ${e.status || 'unrec'}"></span>${esc(habit(e.habitId)?.name || '')} · ${fmtDMW(e.date)}</div><div class="body">${esc(e.note)}</div></div>`).join('') : `<p class="insufficient">لا توجد ملاحظات مكتوبة بعد.</p>`}</section>

    <div class="section-title"><span>التحديات السابقة</span></div>
    <section class="card">${pastChallenges.length ? pastChallenges.map(h => { const s = statsFor(h); return `<a class="list-item" href="#/habit/${h.id}" style="border:0;padding:6px 0"><div class="grow"><div class="title">${esc(h.name)}</div><div class="sub">${h.status === 'archived' ? 'مؤرشفة' : 'تحدٍ مكتمل'} · ${durationText(h)} · الالتزام ${pct(s.rate)} · أطول سلسلة ${days(s.longestStreak)}</div></div>${icon('next', 'sm')}</a>`; }).join('') : `<p class="insufficient">لا توجد تحديات مكتملة أو عادات مؤرشفة بعد.</p>`}</section>`;
  body.querySelector('#f-habit').onchange = (e) => { statsState.habitId = e.target.value; renderStats(); };
}

// ————————————— المراجعة الأسبوعية —————————————
const QUESTIONS = [['helped', 'ما الذي ساعدني على الالتزام هذا الأسبوع؟'], ['challenges', 'ما أبرز التحديات التي واجهتني؟'], ['change', 'ما الذي سأغيره في الأسبوع القادم؟']];

function review(body) {
  const ws = weekStart();
  const cur = L.startOfWeek(app.today, ws);
  const wk = statsState.reviewWeek || cur;
  const wkEnd = L.addDays(wk, 6);
  const hs = allHabits();
  const per = hs.map(h => ({ h, c: L.rangeCounts(h, entries(h.id), wk, wkEnd, app.today) })).filter(x => x.c.required);
  const t = L.sumCounts(per.map(x => x.c));
  const r = db.cache.reviews.get(wk) || { id: wk, weekStart: wk, answers: {} };
  const saved = [...db.cache.reviews.values()].filter(x => Object.values(x.answers || {}).some(Boolean)).sort((a, b) => b.weekStart.localeCompare(a.weekStart));
  const earliest = earliestStart();
  const canPrev = earliest ? L.addDays(wk, -7) >= L.startOfWeek(earliest, ws) || saved.some(s => s.weekStart < wk) : false;

  body.innerHTML = `
    <section class="card">
      <div class="cal-head"><button class="icon-btn" data-wk="${L.addDays(wk, -7)}" ${canPrev ? '' : 'disabled style="opacity:.3"'} aria-label="الأسبوع السابق">${icon('prev')}</button>
        <div style="text-align:center"><div class="t">${wk === cur ? 'هذا الأسبوع' : 'أسبوع ' + fmtDM(wk)}</div><div class="xsmall muted">${fmtDate(wk)} — ${fmtDate(wkEnd)}</div></div>
        <button class="icon-btn" data-wk="${L.addDays(wk, 7)}" ${wk >= cur ? 'disabled style="opacity:.3"' : ''} aria-label="الأسبوع التالي">${icon('next')}</button></div>
      <div class="kpis k4" style="margin-top:6px">
        <div class="kpi"><div class="v num">${pct(L.rateOf(t))}</div><div class="k">الالتزام</div></div>
        <div class="kpi good"><div class="v num">${t.done}</div><div class="k">إنجاز</div></div>
        <div class="kpi bad"><div class="v num">${t.missed}</div><div class="k">إخفاق</div></div>
        <div class="kpi"><div class="v num" style="color:var(--muted)">${t.unrecorded + t.pending}</div><div class="k">غير مسجل</div></div></div>
      ${per.length ? `<div style="margin-top:12px">${barList(per.map(x => ({ label: x.h.name, value: L.rateOf(x.c), n: x.c.done + x.c.missed })), { highlightMax: false })}</div>` : `<p class="insufficient" style="margin-top:10px">لا توجد عادات مطلوبة في هذا الأسبوع.</p>`}
    </section>

    <div class="section-title"><span>${icon('review', 'sm')} أسئلة المراجعة</span><span class="hint">اختيارية · تُحفظ تلقائيًا</span></div>
    <section class="card" id="rv-form">
      ${QUESTIONS.map(([k, q]) => `<div class="field"><label for="rv-${k}">${q}</label><textarea class="input" id="rv-${k}" data-k="${k}" rows="3" maxlength="2000">${esc(r.answers?.[k] || '')}</textarea></div>`).join('')}
      <div class="saved-hint" id="rv-hint">${r.updatedAt ? 'محفوظة' : ''}</div>
    </section>

    <div class="section-title"><span>المراجعات السابقة</span><span class="hint num">${saved.length}</span></div>
    <section class="card">${saved.length ? saved.map(s => `<button class="list-item" data-wk="${s.weekStart}" style="border:0;padding:8px 0;background:none"><div class="grow"><div class="title">أسبوع ${fmtDM(s.weekStart)} ${s.weekStart.slice(0, 4)}</div>
      <div class="sub">${esc((s.answers.helped || s.answers.challenges || s.answers.change || '').slice(0, 90))}</div></div>${icon('next', 'sm')}</button>`).join('') : `<p class="insufficient">لم تحفظ أي مراجعة بعد. اكتب ولو سطرًا واحدًا هذا الأسبوع.</p>`}</section>`;

  body.onclick = (e) => {
    const b = e.target.closest('[data-wk]'); if (!b || b.disabled) return;
    statsState.reviewWeek = b.dataset.wk; renderStats(); window.scrollTo({ top: 0 });
  };
  let timer;
  const hint = body.querySelector('#rv-hint');
  const save = async () => {
    const answers = {};
    body.querySelectorAll('#rv-form textarea').forEach(t => { answers[t.dataset.k] = t.value.trim(); });
    const rec = db.cache.reviews.get(wk) || { id: wk, weekStart: wk };
    rec.answers = answers;
    await db.saveReview(rec);
    hint.textContent = 'حُفظت المراجعة';
  };
  body.querySelectorAll('#rv-form textarea').forEach(t => {
    t.addEventListener('input', () => { hint.textContent = ''; clearTimeout(timer); timer = setTimeout(save, 500); });
    t.addEventListener('blur', () => { if (timer) { clearTimeout(timer); timer = null; save(); } });
  });
}

// ————————————— المحطات —————————————
function milestones(body) {
  const items = [];
  for (const h of allHabits()) {
    const s = statsFor(h);
    for (const m of s.milestones) items.push({ h, date: m.date, label: `${days(m.n)} متتالية`, n: m.n, kind: 'streak' });
    if (s.challengeComplete) items.push({ h, date: s.challengeCompletedOn, label: `إتمام تحدي ${durationText(h)}`, kind: 'challenge' });
  }
  items.sort((a, b) => b.date.localeCompare(a.date) || (b.n || 999) - (a.n || 999));
  body.innerHTML = `<p class="small muted" style="margin:0 2px 12px">محطات الاستمرارية: ${L.MILESTONES.join('، ')} يومًا متتاليًا، وإتمام كل تحدٍ تحدده مهما كانت مدته.</p>
    <section class="card">${items.length ? items.map(i => `<a class="list-item" href="#/habit/${i.h.id}" style="border:0;padding:8px 0">
      <span class="badge-ic" style="width:42px;height:42px;border-radius:50%;display:grid;place-items:center;background:${i.kind === 'challenge' ? 'var(--beige-100)' : 'var(--green-50)'};color:var(--green-700);font-weight:700;flex:none" class="num">${i.kind === 'challenge' ? icon('flag', 'sm') : i.n}</span>
      <div class="grow"><div class="title">${esc(i.label)}</div><div class="sub">${esc(i.h.name)} · ${fmtDate(i.date)}</div></div></a>`).join('')
      : `<div class="empty" style="padding:16px"><h3>أول محطة على بُعد 3 أيام</h3><p>حافظ على عادة ثلاثة أيام مطلوبة متتالية لتظهر محطتك الأولى هنا.</p></div>`}</section>`;
}
