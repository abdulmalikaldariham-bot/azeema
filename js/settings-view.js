// الإعدادات: النسخ الاحتياطي، التصدير، التفضيلات، التثبيت، حذف البيانات
import * as db from './db.js';
import { app, invalidate, markAllCelebrated, allHabits } from './core.js';
import { esc, icon, toast, confirmDialog, download, sheet, fmtDate, days } from './ui.js';
import { entriesCSV, summaryCSV } from './csv.js';

const view = () => document.getElementById('view');
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export async function renderSettings() {
  const last = db.getKV('lastBackupAt', null);
  const ws = db.getKV('weekStart', 6);
  let persisted = null, estimate = null;
  try { persisted = navigator.storage?.persisted ? await navigator.storage.persisted() : null; } catch {}
  try { estimate = navigator.storage?.estimate ? await navigator.storage.estimate() : null; } catch {}
  let nEntries = 0; for (const m of db.cache.entries.values()) nEntries += m.size;

  view().innerHTML = `
    <header class="topbar"><h1 class="page-title">الإعدادات</h1></header>
    ${!db.persistentAvailable ? `<div class="banner" style="background:var(--red-100);border-color:#EBD3CF">${icon('info')}<div class="grow">تعذر الوصول إلى التخزين المحلي في هذا المتصفح (ربما وضع التصفح الخاص). لن تُحفظ البيانات بعد إغلاق الصفحة.</div></div>` : ''}

    <div class="section-title"><span>النسخ الاحتياطي والاستعادة</span></div>
    <section class="card">
      <p class="small" style="margin:0 0 10px;color:var(--ink-2)">${last ? `آخر نسخة احتياطية: <strong>${fmtDate(new Date(last).toISOString().slice(0, 10))}</strong>` : '<strong>لم تحفظ نسخة احتياطية بعد.</strong>'}
        <br>بياناتك محفوظة على هذا الجهاز فقط. مسح بيانات المتصفح أو حذف التطبيق قد يؤدي إلى فقدانها، فاحفظ نسخة دورية (أسبوعيًا مثلًا) في ملفاتك أو في iCloud.</p>
      <div class="stack">
        <button class="btn primary block" data-act="export-json">${icon('download')} تصدير نسخة احتياطية كاملة (JSON)</button>
        <button class="btn block" data-act="import-json">${icon('upload')} استيراد نسخة احتياطية</button>
        <input type="file" id="import-file" accept="application/json,.json" hidden>
      </div>
      <p class="xsmall muted" style="margin:10px 0 0">لديك ${allHabits().length} عادات و${nEntries} سجلًا يوميًا و${db.cache.reviews.size} مراجعات.${estimate?.usage ? ` المساحة المستخدمة تقريبًا: ${(estimate.usage / 1024).toFixed(0)} ك.ب.` : ''}</p>
    </section>

    <div class="section-title"><span>تصدير جداول (CSV)</span></div>
    <section class="card"><div class="stack">
      <button class="btn block" data-act="csv-entries">${icon('download')} سجل الأيام والملاحظات</button>
      <button class="btn block" data-act="csv-summary">${icon('download')} ملخص الإحصائيات لكل عادة</button></div>
      <p class="xsmall muted" style="margin:10px 0 0">تفتح في Excel أو Numbers أو Google Sheets.</p></section>

    <div class="section-title"><span>التفضيلات</span></div>
    <section class="card"><div class="field" style="margin:0"><span class="label">بداية الأسبوع</span>
      <div class="seg" id="ws">${[[6, 'السبت'], [0, 'الأحد'], [1, 'الاثنين']].map(([v, t]) => `<button data-v="${v}" aria-pressed="${ws === v}">${t}</button>`).join('')}</div>
      <div class="field-hint">يؤثر في السجل الأسبوعي المصغر والتقويم والمراجعة الأسبوعية وفترة «الأسبوع» في الإحصائيات.</div></div></section>

    <div class="section-title"><span>التثبيت على الشاشة الرئيسية</span>${isStandalone() ? '<span class="chip build">مثبّت</span>' : ''}</div>
    <section class="card">
      <strong>على الآيفون والآيباد (Safari)</strong>
      <ol class="steps"><li>افتح رابط عزيمة في متصفح <strong>Safari</strong>.</li><li>اضغط زر المشاركة ${icon('share', 'xs')} أسفل الشاشة.</li>
      <li>اختر <strong>«إضافة إلى الشاشة الرئيسية»</strong>، ثم <strong>«إضافة»</strong>.</li><li>افتح عزيمة من أيقونتها؛ ستعمل كتطبيق مستقل ودون إنترنت.</li></ol>
      <strong>على أندرويد (Chrome)</strong>
      <ol class="steps"><li>افتح القائمة ⋮ ثم اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».</li></ol>
      <p class="xsmall muted" style="margin:6px 0 0">ملاحظة: على iOS تكون بيانات التطبيق المثبّت منفصلة عن بيانات Safari. إن بدأت الاستخدام في Safari ثم ثبّت التطبيق، انقل بياناتك بالتصدير ثم الاستيراد.</p>
      ${!isIOS() && window.__installPrompt ? `<button class="btn primary block" style="margin-top:10px" data-act="install">تثبيت الآن</button>` : ''}
    </section>

    <div class="section-title"><span>الخصوصية</span></div>
    <section class="card small" style="color:var(--ink-2)">
      <p style="margin:0 0 8px">عزيمة تعمل بالكامل على جهازك: لا حساب، ولا خوادم، ولا تتبع، ولا تُرسل بياناتك إلى أي جهة.</p>
      <p style="margin:0">حماية التخزين من الحذف التلقائي: <strong>${persisted === true ? 'مفعّلة' : persisted === false ? 'غير مفعّلة' : 'غير متاحة في هذا المتصفح'}</strong>
      ${persisted === false ? `<button class="btn sm soft" style="margin-inline-start:6px" data-act="persist">طلب التفعيل</button>` : ''}</p>
    </section>

    <div class="section-title"><span>منطقة الخطر</span></div>
    <section class="card"><button class="btn danger block" data-act="wipe">${icon('trash')} حذف جميع البيانات</button>
      <p class="xsmall muted" style="margin:8px 0 0">يحذف كل العادات والسجلات والمراجعات من هذا الجهاز نهائيًا. صدّر نسخة احتياطية أولًا.</p></section>

    <p class="xsmall muted" style="text-align:center;margin-top:24px">عزيمة — الإصدار ${app.version}<br>خطوات صغيرة، أثر تراكمي.</p>`;

  const v = view();
  v.querySelector('#ws').onclick = async e => {
    const b = e.target.closest('button'); if (!b) return;
    await db.setKV('weekStart', Number(b.dataset.v)); invalidate(); toast('حُفظ التفضيل.'); renderSettings();
  };
  v.querySelector('#import-file').onchange = e => handleImport(e.target.files[0], e.target);
  v.onclick = async e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const act = b.dataset.act;
    const stamp = app.today;
    if (act === 'export-json') {
      download(`azeema-backup-${stamp}.json`, JSON.stringify(db.exportAll(), null, 2), 'application/json');
      await db.setKV('lastBackupAt', new Date().toISOString());
      toast('صُدّرت النسخة الاحتياطية. احفظها في مكان آمن.');
      renderSettings();
    }
    if (act === 'import-json') v.querySelector('#import-file').click();
    if (act === 'csv-entries') download(`azeema-records-${stamp}.csv`, entriesCSV(), 'text/csv;charset=utf-8');
    if (act === 'csv-summary') download(`azeema-summary-${stamp}.csv`, summaryCSV(), 'text/csv;charset=utf-8');
    if (act === 'persist') { const ok = await navigator.storage.persist(); toast(ok ? 'فُعّلت حماية التخزين.' : 'لم يوافق المتصفح على الطلب. ثبّت التطبيق على الشاشة الرئيسية ليتحسن ذلك.'); renderSettings(); }
    if (act === 'install' && window.__installPrompt) { window.__installPrompt.prompt(); window.__installPrompt = null; }
    if (act === 'wipe') {
      const ok = await confirmDialog({ title: 'حذف جميع البيانات؟', message: 'ستُحذف كل العادات والسجلات والملاحظات والمراجعات من هذا الجهاز نهائيًا، ولا يمكن التراجع.', ok: 'حذف الكل', danger: true, requireText: 'حذف' });
      if (ok) { await db.wipeAll(); invalidate(); toast('حُذفت جميع البيانات.'); location.hash = '#/today'; }
    }
  };
}

async function handleImport(file, input) {
  if (!file) return;
  input.value = '';
  let obj;
  try { obj = JSON.parse(await file.text()); db.validateBackup(obj); }
  catch (err) { toast(err instanceof SyntaxError ? 'تعذرت قراءة الملف: ليس ملف JSON صالحًا.' : err.message); return; }
  const d = obj.data;
  const { el, close } = sheet(`<h2>استيراد نسخة احتياطية</h2>
    <p class="small" style="color:var(--ink-2)">الملف يحتوي على ${d.habits.length} عادات و${d.entries.length} سجلًا يوميًا و${(d.reviews || []).length} مراجعات، صُدّر في ${esc(fmtDate(String(obj.exportedAt || '').slice(0, 10) || app.today))}.</p>
    <div class="stack">
      <button class="btn primary block" data-m="merge">دمج مع بياناتي الحالية</button>
      <p class="xsmall muted" style="margin:4px 2px 8px">يضيف الجديد، ويحتفظ بالنسخة الأحدث من كل سجل.</p>
      <button class="btn danger block" data-m="replace">استبدال كل بياناتي الحالية</button>
      <p class="xsmall muted" style="margin:4px 2px 8px">يحذف البيانات الحالية ويضع محتوى الملف مكانها.</p>
      <button class="btn block" data-m="">إلغاء</button></div>`);
  el.onclick = async e => {
    const b = e.target.closest('[data-m]'); if (!b) return;
    const mode = b.dataset.m;
    if (!mode) return close();
    if (mode === 'replace' && !(await confirmDialog({ title: 'استبدال البيانات؟', message: 'ستُحذف بياناتك الحالية وتحل محلها بيانات الملف.', ok: 'استبدال', danger: true }))) return;
    try {
      await db.importBackup(obj, mode);
      invalidate(); await markAllCelebrated();
      close(); toast('اكتملت الاستعادة بنجاح.'); app.rerender();
    } catch (err) { toast('فشل الاستيراد: ' + err.message); }
  };
}
