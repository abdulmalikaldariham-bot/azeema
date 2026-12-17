// تصدير CSV (بترميز UTF-8 مع BOM ليفتح بالعربية في Excel)
import * as L from './logic.js';
import { allHabits, entries, statsFor, app, TYPE_LONG } from './core.js';
import { freqText, durationText } from './views.js';

const cell = v => {
  const s = v == null ? '' : String(v);
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};
const toCSV = rows => '\uFEFF' + rows.map(r => r.map(cell).join(',')).join('\r\n');
const ST = { done: 'تم الإنجاز', missed: 'لم يُنجز' };
const STATUS = { active: 'نشطة', paused: 'متوقفة مؤقتًا', archived: 'مؤرشفة' };

/** سجل يومي كامل: كل يوم مطلوب حتى اليوم، بما فيها غير المسجلة. */
export function entriesCSV() {
  const rows = [['التاريخ', 'اليوم', 'العادة', 'النوع', 'الحالة', 'يوم مطلوب', 'الملاحظة', 'الوسوم']];
  const wd = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  for (const h of allHabits()) {
    const en = entries(h.id);
    const keys = new Set([...en.keys()]);
    const last = L.habitLastDay(h, en);
    const upto = last ? L.minKey(app.today, last) : app.today;
    if (h.startDate <= upto) for (const k of L.eachDay(h.startDate, upto)) if (L.isRequired(h, k, en)) keys.add(k);
    for (const k of [...keys].sort()) {
      const e = en.get(k);
      const req = L.isRequired(h, k, en);
      rows.push([k, wd[L.weekday(k)], h.name, TYPE_LONG[h.type], e?.status ? ST[e.status] : (k === app.today ? 'لم يُسجل بعد' : 'غير مسجل'), req ? 'نعم' : 'لا', e?.note || '', (e?.tags || []).join('، ')]);
    }
  }
  return toCSV(rows);
}

export function summaryCSV() {
  const rows = [['العادة', 'النوع', 'الحالة', 'تاريخ البداية', 'مدة التحدي', 'التكرار', 'السلسلة الحالية', 'أطول سلسلة', 'أيام الإنجاز', 'أيام الإخفاق', 'أيام غير مسجلة', 'نسبة الالتزام %', 'التقدم في التحدي %', 'الأيام المتبقية', 'مرات الانقطاع', 'مرات العودة', 'متوسط أيام العودة', 'المحطات المحققة']];
  for (const h of allHabits()) {
    const s = statsFor(h);
    rows.push([h.name, TYPE_LONG[h.type], STATUS[h.status], h.startDate, durationText(h), freqText(h), s.currentStreak, s.longestStreak, s.done, s.missed, s.unrecorded,
      s.rate == null ? '' : Math.round(s.rate * 1000) / 10, s.progress == null ? '' : Math.round(s.progress * 1000) / 10, s.remainingDays ?? '',
      s.lapses, s.recoveries, s.avgRecovery == null ? '' : Math.round(s.avgRecovery * 10) / 10, s.milestones.map(m => `${m.n} (${m.date})`).join(' | ')]);
  }
  return toCSV(rows);
}
