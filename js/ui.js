// أدوات الواجهة المشتركة
import { parseKey } from './logic.js';

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
export const icon = (name, cls = '') => `<svg class="ic ${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;

// ——— الأرقام والتمييز العددي بالعربية ———
export function plural(n, f) {
  // f: { one, two, few, many, zero? } مثال: يوم: {one:'يوم واحد', two:'يومان', few:'أيام', many:'يومًا', unit:'يوم'}
  if (n === 0) return f.zero ?? `0 ${f.unit}`;
  if (n === 1) return f.one;
  if (n === 2) return f.two;
  const m = n % 100;
  if (m >= 3 && m <= 10) return `${n} ${f.few}`;
  if (m >= 11) return `${n} ${f.many}`;
  return `${n} ${f.unit}`;
}
export const days = n => plural(n, { one: 'يوم واحد', two: 'يومان', few: 'أيام', many: 'يومًا', unit: 'يوم' });
export const daysShort = n => n === 1 ? '1 يوم' : n === 2 ? '2 يوم' : plural(n, { one: '', two: '', few: 'أيام', many: 'يومًا', unit: 'يوم' });
export const times = n => plural(n, { one: 'مرة واحدة', two: 'مرتان', few: 'مرات', many: 'مرة', unit: 'مرة', zero: 'لا مرات' });
export const habitsN = n => plural(n, { one: 'عادة واحدة', two: 'عادتان', few: 'عادات', many: 'عادة', unit: 'عادة', zero: 'لا عادات' });

export const pct = r => r == null ? '—' : Math.round(r * 100) + '%';
export const fmt1 = x => (Math.round(x * 10) / 10).toString();

// ——— التواريخ ———
const fGreg = new Intl.DateTimeFormat('ar-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const fGregShort = new Intl.DateTimeFormat('ar-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const fDM = new Intl.DateTimeFormat('ar-u-nu-latn', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const fDMW = new Intl.DateTimeFormat('ar-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const fMonthY = new Intl.DateTimeFormat('ar-u-nu-latn', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const fMonth = new Intl.DateTimeFormat('ar-u-nu-latn', { month: 'short', timeZone: 'UTC' });
let fHijri = null;
try { fHijri = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }); } catch { /* غير مدعوم */ }

const D = k => new Date(parseKey(k));
export const fmtLong = k => fGreg.format(D(k));
export const fmtDate = k => fGregShort.format(D(k));
export const fmtDM = k => fDM.format(D(k));
export const fmtDMW = k => fDMW.format(D(k));
export const fmtMonthYear = k => fMonthY.format(D(k));
export const fmtMonthShort = k => fMonth.format(D(k));
export const fmtHijri = k => fHijri ? fHijri.format(D(k)).replace(/\s?هـ$/, '') + ' هـ' : '';
export const WD_SHORT = ['أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];
export const WD_MIN = ['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س'];
export const WD_LONG = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

// ——— الطبقات ———
const layer = () => document.getElementById('layer');
let openStack = [];

export function sheet(html, { onClose, className = '' } = {}) {
  const wrap = document.createElement('div');
  wrap.innerHTML = `<div class="backdrop"></div><section class="sheet ${className}" role="dialog" aria-modal="true"><div class="grab"></div>${html}</section>`;
  layer().appendChild(wrap);
  const el = wrap.querySelector('.sheet');
  const close = () => {
    if (!wrap.isConnected) return;
    wrap.remove(); openStack = openStack.filter(x => x !== close);
    document.body.style.overflow = openStack.length ? 'hidden' : '';
    onClose && onClose();
  };
  wrap.querySelector('.backdrop').addEventListener('click', close);
  openStack.push(close);
  document.body.style.overflow = 'hidden';
  setTimeout(() => { const f = el.querySelector('[autofocus]'); if (f && matchMedia('(hover:hover)').matches) f.focus(); }, 60);
  return { el, close };
}

export function closeAllLayers() { [...openStack].reverse().forEach(c => c()); }

export function confirmDialog({ title, message, ok = 'تأكيد', cancel = 'إلغاء', danger = false, requireText = null }) {
  return new Promise(resolve => {
    const wrap = document.createElement('div');
    wrap.innerHTML = `<div class="backdrop top"></div><div class="dialog" role="alertdialog" aria-modal="true">
      <h3>${esc(title)}</h3><p>${message}</p>
      ${requireText ? `<input class="input" id="confirm-text" placeholder="اكتب «${esc(requireText)}» للتأكيد" autocomplete="off">` : ''}
      <div class="row"><button class="btn" data-r="0">${esc(cancel)}</button><button class="btn ${danger ? 'danger solid' : 'primary'}" data-r="1" ${requireText ? 'disabled' : ''}>${esc(ok)}</button></div></div>`;
    layer().appendChild(wrap);
    const okBtn = wrap.querySelector('[data-r="1"]');
    if (requireText) {
      const inp = wrap.querySelector('#confirm-text');
      inp.addEventListener('input', () => { okBtn.disabled = inp.value.trim() !== requireText; });
      setTimeout(() => inp.focus(), 50);
    }
    const done = v => { wrap.remove(); resolve(v); };
    wrap.querySelector('.backdrop').addEventListener('click', () => done(false));
    wrap.querySelector('[data-r="0"]').addEventListener('click', () => done(false));
    okBtn.addEventListener('click', () => done(true));
  });
}

export function toast(msg, { action, onAction, ms = 2600 } = {}) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.innerHTML = `<span>${esc(msg)}</span>${action ? `<button>${esc(action)}</button>` : ''}`;
  document.getElementById('toasts').appendChild(t);
  if (action) t.querySelector('button').addEventListener('click', () => { onAction && onAction(); t.remove(); });
  setTimeout(() => t.remove(), action ? Math.max(ms, 5000) : ms);
}

export function download(filename, content, type) {
  const blob = content instanceof Blob ? content : new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function ring(ratio, size = 74, stroke = 8) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, ratio || 0));
  return `<svg viewBox="0 0 ${size} ${size}" aria-hidden="true">
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--beige-200)" stroke-width="${stroke}"/>
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--green-500)" stroke-width="${stroke}" stroke-linecap="round"
      stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - v)}" style="transition:stroke-dashoffset .5s ease"/></svg>`;
}
