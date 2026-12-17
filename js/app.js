// نقطة الدخول: التهيئة، والتوجيه، ومتابعة تغيّر اليوم
import * as db from './db.js';
import { app, invalidate } from './core.js';
import { todayKey } from './logic.js';
import { renderToday, renderHabits, renderHabitDetail } from './views.js';
import { renderStats } from './stats-view.js';
import { renderSettings } from './settings-view.js';
import { closeAllLayers, toast } from './ui.js';

function parseRoute() {
  const h = location.hash.replace(/^#\/?/, '');
  const [name, arg] = h.split('/');
  return { name: name || 'today', arg };
}

let lastRoute = '';
async function render() {
  const r = parseRoute();
  const tab = r.name === 'habit' ? 'habits' : r.name;
  document.querySelectorAll('.tabbar a').forEach(a => {
    const on = a.dataset.tab === tab;
    a.classList.toggle('active', on);
    on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  });
  const key = r.name + '/' + (r.arg || '');
  const y = window.scrollY;
  try {
    switch (r.name) {
      case 'habits': renderHabits(); break;
      case 'habit': renderHabitDetail(r.arg); break;
      case 'stats': renderStats(r.arg); break;
      case 'settings': await renderSettings(); break;
      default: await renderToday();
    }
  } catch (e) {
    console.error(e);
    document.getElementById('view').innerHTML = `<div class="empty"><h3>حدث خطأ غير متوقع</h3><p>${String(e.message || e)}</p><a class="btn primary" href="#/today">العودة</a></div>`;
  }
  // الحفاظ على موضع التمرير عند إعادة رسم الصفحة نفسها
  if (key === lastRoute) window.scrollTo(0, y); else window.scrollTo(0, 0);
  lastRoute = key;
}
app.rerender = render;

function checkDayChange() {
  const t = todayKey();
  if (t !== app.today) {
    app.today = t; invalidate();
    // لا نعيد الرسم إن كان المستخدم يكتب في نموذج مفتوح
    if (!document.querySelector('#layer .sheet')) render();
  }
}

async function boot() {
  await db.init();
  if (navigator.storage?.persist) navigator.storage.persisted().then(p => { if (!p) navigator.storage.persist().catch(() => {}); }).catch(() => {});
  window.addEventListener('hashchange', () => { closeAllLayers(); render(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkDayChange(); });
  window.addEventListener('focus', checkDayChange);
  setInterval(checkDayChange, 30000);
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); window.__installPrompt = e; });
  await render();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('./sw.js').then(reg => {
      // التحقق من وجود تحديث عند العودة إلى التطبيق
      document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
    }).catch(err => console.warn('SW registration failed', err));
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController) toast('يتوفر إصدار أحدث من عزيمة.', { action: 'تحديث', onAction: () => location.reload(), ms: 10000 });
    });
  }
}
boot();
