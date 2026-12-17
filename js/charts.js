// رسوم بيانية SVG خفيفة. الزمن يجري من اليمين إلى اليسار انسجامًا مع اتجاه القراءة العربية.
import { esc, pct } from './ui.js';
import { addDays, startOfWeek } from './logic.js';

/**
 * رسم خطي لسلسلة واحدة (نسبة الالتزام 0..1). points: [{label, value|null, tip}]
 */
export function lineChart(points, { height = 190, emptyMsg = 'لا توجد بيانات مسجلة في هذه الفترة.' } = {}) {
  const known = points.filter(p => p.value != null);
  if (!known.length) return `<p class="insufficient">${emptyMsg}</p>`;
  if (known.length < 2) return `<p class="insufficient">نقطة واحدة مسجلة حتى الآن (${esc(known[0].tip || pct(known[0].value))}). يظهر الرسم عند تسجيل فترتين على الأقل.</p>`;
  const W = 600, H = height, padT = 14, padB = 26, padR = 36, padL = 10;
  const iw = W - padR - padL, ih = H - padT - padB;
  const n = points.length;
  // اليمين = الأقدم
  const x = i => n === 1 ? padL + iw / 2 : (W - padR) - (i * iw) / (n - 1);
  const y = v => padT + ih * (1 - v);
  let grid = '';
  for (const g of [0, .5, 1]) {
    grid += `<line class="grid" x1="${padL}" x2="${W - padR}" y1="${y(g)}" y2="${y(g)}"/>`;
    grid += `<text x="${W - padR + 6}" y="${y(g) + 4}" text-anchor="start">${Math.round(g * 100)}%</text>`;
  }
  // مقاطع الخط مع فجوات عند القيم المفقودة
  let path = '', pen = false, dots = '';
  points.forEach((p, i) => {
    if (p.value == null) { pen = false; return; }
    path += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`;
    pen = true;
    const lonely = (i === 0 || points[i - 1].value == null) && (i === n - 1 || points[i + 1].value == null);
    if (lonely || n <= 14) dots += `<circle cx="${x(i)}" cy="${y(p.value)}" r="${n <= 14 ? 3.5 : 3}" fill="var(--green-600)" stroke="#fff" stroke-width="2"/>`;
  });
  // مساحة تحت الخط
  let labels = '';
  const step = Math.ceil(n / 6);
  points.forEach((p, i) => { if (i % step === 0 || (i === n - 1 && (n - 1) % step >= step / 2)) labels += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${esc(p.label)}</text>`; });
  const tips = points.map((p, i) => ({ x: x(i) / W, y: p.value == null ? null : y(p.value) / H, t: p.tip || `${p.label}: ${pct(p.value)}` }));
  return `<div class="chart-wrap" data-tips='${esc(JSON.stringify(tips))}'>
    <svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="رسم بياني لتطور نسبة الالتزام">
      ${grid}<path d="${path}" fill="none" stroke="var(--green-600)" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>${dots}
      <line class="cross" x1="0" x2="0" y1="${padT}" y2="${H - padB}" stroke="var(--green-300)" stroke-dasharray="3 3" style="display:none"/>
      ${labels}
    </svg></div>`;
}

/** أعمدة أفقية بسيطة (للأيام). rows: [{label, value(0..1)|null, n, tip}] */
export function barList(rows, { highlightMax = true } = {}) {
  const max = Math.max(...rows.map(r => r.value ?? 0));
  return `<ul class="reason-list">${rows.map(r => `
    <li title="${esc(r.tip || '')}"><span class="lbl">${esc(r.label)}</span>
    <span class="bar"><i style="width:${r.value == null ? 0 : Math.max(2, r.value * 100)}%;${highlightMax && r.value === max && max > 0 ? '' : 'opacity:.6'}"></i></span>
    <span class="cnt num" style="width:64px">${r.value == null ? '—' : pct(r.value)}${r.n != null ? ` <span class="xsmall">(${r.n})</span>` : ''}</span></li>`).join('')}</ul>`;
}

/**
 * خريطة حرارية سنوية. dayData(k) -> {done, missed, required, unrec} أو null إن لم يكن هناك يوم مطلوب.
 */
export function heatmap(year, today, dayData, weekStart = 6) {
  const from = `${year}-01-01`, to = `${year}-12-31`;
  const gridStart = startOfWeek(from, weekStart);
  let cells = '', months = '', col = 0, lastMonth = '';
  let k = gridStart;
  const tipsData = [];
  while (k <= to) {
    // عمود = أسبوع
    let monthLabel = '';
    for (let r = 0; r < 7; r++) {
      const d = addDays(k, r);
      if (d < from || d > to) { cells += `<i></i>`; continue; }
      if (d.slice(8) === '01' || (d === from)) monthLabel = d.slice(5, 7);
      let cls = 'na', tip = '';
      if (d <= today) {
        const v = dayData(d);
        if (v && v.required) {
          const rec = v.done + v.missed;
          if (!rec) { cls = 'l0'; tip = 'غير مسجل'; }
          else if (!v.done) { cls = 'lm'; tip = `لم يُنجز (${v.missed})`; }
          else {
            const r2 = v.done / v.required;
            cls = r2 >= 1 ? 'l4' : r2 >= .66 ? 'l3' : r2 >= .33 ? 'l2' : 'l1';
            tip = `${v.done} من ${v.required} منجزة`;
          }
        }
      }
      cells += `<i class="${cls}${d === today ? ' is-today' : ''}" data-d="${d}" title="${d}${tip ? ' — ' + tip : ''}"></i>`;
    }
    months += `<span>${monthLabel && monthLabel !== lastMonth ? MONTHS_SHORT[Number(monthLabel) - 1] : ''}</span>`;
    if (monthLabel) lastMonth = monthLabel;
    k = addDays(k, 7); col++;
  }
  return `<div class="heat-scroll"><div class="heat-months">${months}</div><div class="heat">${cells}</div></div>
  <div class="legend"><span><i class="lg-unrec"></i>غير مسجل</span><span><i class="lg-missed"></i>لم يُنجز</span>
  <span><i style="background:#CFE6D7"></i>جزئي</span><span><i style="background:#4F9A72"></i>أغلبها</span><span><i style="background:#1F5640"></i>كلها</span></div>`;
}
const MONTHS_SHORT = ['ينا', 'فبر', 'مار', 'أبر', 'ماي', 'يون', 'يول', 'أغس', 'سبت', 'أكت', 'نوف', 'ديس'];

/** تفعيل التلميحات لكل الرسوم داخل عنصر. */
export function bindCharts(root) {
  for (const hs of root.querySelectorAll('.heat-scroll')) {
    const t = hs.querySelector('.is-today') || [...hs.querySelectorAll('.heat i[data-d]')].filter(i => !i.classList.contains('na')).pop();
    if (t) hs.scrollLeft = t.offsetLeft - hs.clientWidth / 2;
  }
  for (const wrap of root.querySelectorAll('.chart-wrap[data-tips]')) {
    const tips = JSON.parse(wrap.dataset.tips);
    const svg = wrap.querySelector('svg');
    const cross = svg.querySelector('.cross');
    let tipEl = null;
    const show = (ev) => {
      const rect = svg.getBoundingClientRect();
      const px = (ev.clientX - rect.left) / rect.width;
      let best = 0, bd = 9;
      tips.forEach((t, i) => { const d = Math.abs(t.x - px); if (d < bd) { bd = d; best = i; } });
      const t = tips[best];
      if (!tipEl) { tipEl = document.createElement('div'); tipEl.className = 'tip'; wrap.appendChild(tipEl); }
      tipEl.textContent = t.t;
      const left = t.x * rect.width;
      tipEl.style.left = Math.min(rect.width - 10, Math.max(70, left)) + 'px';
      tipEl.style.right = 'auto';
      tipEl.style.transform = 'translate(-50%, -100%)';
      tipEl.style.top = ((t.y ?? .5) * rect.height - 8) + 'px';
      cross.style.display = ''; cross.setAttribute('x1', t.x * 600); cross.setAttribute('x2', t.x * 600);
    };
    const hide = () => { if (tipEl) { tipEl.remove(); tipEl = null; } cross.style.display = 'none'; };
    svg.addEventListener('pointermove', show);
    svg.addEventListener('pointerdown', show);
    svg.addEventListener('pointerleave', hide);
  }
}
