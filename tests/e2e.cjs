// اختبار شامل للواجهة عبر Playwright مع تحريك الزمن يومًا بيوم.
// التشغيل: python3 -m http.server 8080  ثم  node tests/e2e.cjs
const { chromium, devices } = require('playwright');
const assert = require('assert/strict');
const fs = require('fs');
const BASE = process.env.BASE || 'http://localhost:8080/';
const OUT = process.env.OUT || null;
const day = (d) => new Date(`2026-11-${String(d).padStart(2, '0')}T09:00:00`);

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1, acceptDownloads: true });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await p.clock.install({ time: day(2) }); // الاثنين 2 نوفمبر 2026
  await p.goto(BASE + '#/today');
  await p.waitForSelector('.topbar');

  // إضافة عادتين
  const addHabit = async (name, fn) => {
    await p.click('[data-act="add"] >> nth=0'); await p.fill('#hf-name', name); if (fn) await fn();
    await p.click('#hf button[type=submit]'); await p.waitForSelector(`.toast`);
  };
  await addHabit('رياضة', async () => { await p.click('#hf-dur [data-v="30"]'); });
  await addHabit('ترك التدخين', async () => {
    await p.click('#hf-type [data-v="quit"]'); await p.click('#hf-dur [data-v="null"]');
    await p.click('#hf-freq [data-v="weekdays"]'); await p.click('#hf-days-pick [data-d="1"]'); await p.click('#hf-days-pick [data-d="4"]');
  });
  const card = n => p.locator('.habit', { hasText: n });

  // تسجيل 12 يومًا: رياضة تُنجز إلا يوم 6 (إخفاق) ويوم 9 (بلا تسجيل)
  const quotes = [];
  for (let d = 2; d <= 13; d++) {
    if (d > 2) { await p.clock.setSystemTime(day(d)); await p.evaluate(() => window.dispatchEvent(new Event('focus'))); await p.waitForTimeout(150); }
    quotes.push((await p.textContent('.zad')).trim());
    if (d === 3) { await p.reload(); await p.waitForSelector('.zad'); assert.equal((await p.textContent('.zad')).trim(), quotes[1], 'العبارة ثابتة بعد التحديث'); }
    if (d !== 9) await card('رياضة').locator(d === 6 ? '[data-act="miss"]' : '[data-act="done"]').click();
    if (await card('ترك التدخين').count()) await card('ترك التدخين').locator('[data-act="done"]').click();
    await p.waitForTimeout(80);
    const cel = await p.$('.celebrate'); if (cel) { await p.click('.celebrate [data-x]'); }
  }
  assert.equal(new Set(quotes).size, quotes.length, 'لا تكرار للعبارات');

  // اليوم 13: سلسلة الرياضة = 10،11،12،13 = 4، الأطول = 3 (2..5) ثم 7،8 = 2
  const streakText = async n => (await card(n).locator('.streak .num').textContent()).trim();
  assert.equal(await streakText('رياضة'), '4');
  // ترك التدخين: الاثنين والخميس: 2،5،9،12 = 4 (اليوم جمعة فليست مطلوبة)
  assert.match(await p.locator('.list-item', { hasText: 'ترك التدخين' }).textContent(), /سلسلة 4 أيام/);

  // صفحة العادة
  await p.goto(BASE + '#/habits'); await p.click('.list-item >> text=رياضة');
  await p.waitForSelector('.kpis');
  const kpi = async label => (await p.locator('.kpi', { hasText: label }).first().locator('.v').textContent()).trim();
  assert.equal(await kpi('السلسلة الحالية'), '4');
  assert.equal(await kpi('أطول سلسلة'), '4');
  assert.equal(await kpi('أيام الإنجاز'), '10');
  assert.equal(await kpi('أيام الإخفاق'), '1');
  assert.equal(await kpi('أيام غير مسجلة'), '1');
  assert.equal(await kpi('نسبة الالتزام'), '91%');
  assert.equal(await kpi('مرات الانقطاع'), '1');
  if (OUT) await p.screenshot({ path: OUT + 'detail.png', fullPage: true });

  // تعديل يوم سابق: تسجيل يوم 9 كإنجاز يصل السلسلة
  await p.click('.cal .c[data-d="2026-11-09"]');
  await p.click('#de-st [data-v="done"]'); await p.fill('#de-note', 'استيقظت مبكرًا'); await p.click('[data-save]');
  await p.waitForTimeout(200);
  const c = await p.$('.celebrate'); if (c) await p.click('.celebrate [data-x]');
  assert.equal(await kpi('السلسلة الحالية'), '7'); // 7..13
  assert.equal(await kpi('أيام غير مسجلة'), '0');
  // الانتقال بين الأشهر
  await p.click('[data-act="cal-prev"]'); assert.match(await p.textContent('.cal-head .t'), /أكتوبر/);
  await p.click('[data-act="cal-ny"]'); assert.match(await p.textContent('.cal-head .t'), /2027/);

  // الإحصائيات
  await p.goto(BASE + '#/stats/overview'); await p.waitForSelector('.kpis');
  await p.click('[data-period="month"]');
  const ov = (await p.locator('.kpi', { hasText: 'نسبة الالتزام' }).first().textContent());
  assert.match(ov, /9[0-9]%/);
  await p.click('[data-period="custom"]'); await p.waitForSelector('#f-from');
  await p.click('[data-period="all"]');
  await p.selectOption('#f-habit', { label: 'ترك التدخين' });
  assert.match(await p.locator('.kpi', { hasText: 'أيام الإنجاز' }).first().textContent(), /4/);
  await p.goto(BASE + '#/stats/milestones'); await p.waitForSelector('.card');
  assert.match(await p.textContent('#stats-body'), /7 أيام متتالية/);
  await p.goto(BASE + '#/stats/review'); await p.fill('#rv-helped', 'الالتزام بوقت ثابت'); await p.waitForTimeout(700);
  await p.reload(); await p.waitForSelector('#rv-helped');
  assert.equal(await p.inputValue('#rv-helped'), 'الالتزام بوقت ثابت');

  // التصدير والاستيراد
  await p.goto(BASE + '#/settings'); await p.waitForSelector('[data-act="export-json"]');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-act="export-json"]')]);
  const backupPath = await dl.path(); const backup = JSON.parse(fs.readFileSync(backupPath, 'utf8'));
  assert.equal(backup.data.habits.length, 2);
  const [csv] = await Promise.all([p.waitForEvent('download'), p.click('[data-act="csv-entries"]')]);
  const csvText = fs.readFileSync(await csv.path(), 'utf8');
  assert.ok(csvText.startsWith('\uFEFF') && csvText.includes('استيقظت مبكرًا'));
  const [csv2] = await Promise.all([p.waitForEvent('download'), p.click('[data-act="csv-summary"]')]);
  assert.ok(fs.readFileSync(await csv2.path(), 'utf8').includes('رياضة'));
  // حذف الكل
  await p.click('[data-act="wipe"]'); await p.fill('#confirm-text', 'حذف'); await p.click('.dialog [data-r="1"]');
  await p.waitForSelector('.empty');
  // استيراد
  await p.goto(BASE + '#/settings'); await p.setInputFiles('#import-file', backupPath);
  await p.click('[data-m="replace"]'); await p.click('.dialog [data-r="1"]'); await p.waitForTimeout(300);
  await p.goto(BASE + '#/today'); await p.waitForSelector('.habit');
  assert.equal(await streakText('رياضة'), '7');

  // تجاوز منتصف الليل: اليوم الجاري غير مسجل لا يُعدّ إخفاقًا
  await p.clock.setSystemTime(day(14)); await p.evaluate(() => window.dispatchEvent(new Event('focus'))); await p.waitForTimeout(150);
  assert.equal(await streakText('رياضة'), '7');
  assert.match(await p.textContent('.date-block'), /14 نوفمبر/);

  // دون اتصال
  await p.reload(); await p.waitForTimeout(800);
  await ctx.setOffline(true);
  await p.reload(); await p.waitForSelector('.habit');
  await card('رياضة').locator('[data-act="done"]').click(); await p.waitForTimeout(100);
  await p.reload(); await p.waitForSelector('.habit');
  assert.equal(await card('رياضة').locator('[data-act="done"]').getAttribute('aria-pressed'), 'true');
  assert.equal(await streakText('رياضة'), '8');
  await ctx.setOffline(false);

  assert.deepEqual(errors, []);
  console.log('E2E OK');
  await browser.close();
})().catch(e => { console.error('E2E FAILED:', e.message); process.exit(1); });
