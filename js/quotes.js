// مكتبة «زاد اليوم».
// type: verse (بيت شعر: lines = [صدر، عجز]) | hadith | saying
// روجعت الأبيات ونسبتها؛ وما لم تثبت نسبته عُرض دون نسبة.
export const QUOTES = [
  // أبيات من الأدب العربي
  { id: 'v1', type: 'verse', lines: ['وما نيلُ المطالبِ بالتمنّي', 'ولكنْ تُؤخذُ الدنيا غِلابا'], by: 'أحمد شوقي' },
  { id: 'v2', type: 'verse', lines: ['على قدرِ أهلِ العزمِ تأتي العزائمُ', 'وتأتي على قدرِ الكرامِ المكارمُ'], by: 'المتنبي' },
  { id: 'v3', type: 'verse', lines: ['ومن يتهيّبْ صعودَ الجبالِ', 'يعشْ أبدَ الدهرِ بين الحُفَرْ'], by: 'أبو القاسم الشابي' },
  // الرواية المشهورة في ديوان المتنبي: «شيئًا» لا «عيبًا»
  { id: 'v4', type: 'verse', lines: ['ولم أرَ في عيوبِ الناسِ شيئًا', 'كنقصِ القادرينَ على التمامِ'], by: 'المتنبي' },
  // بيت سائر لم نتحقق من نسبته إلى قائل بعينه؛ لذا يُعرض دون نسبة
  { id: 'v5', type: 'verse', lines: ['لأستسهلنَّ الصعبَ أو أدركَ المنى', 'فما انقادتِ الآمالُ إلا لصابرِ'], by: '' },
  { id: 'v6', type: 'verse', lines: ['وإذا كانتِ النفوسُ كبارًا', 'تعبتْ في مرادِها الأجسامُ'], by: 'المتنبي' },

  // الاستمرارية
  { id: 's1', type: 'saying', text: 'قليلٌ دائم خيرٌ من كثيرٍ منقطع.' },
  { id: 's2', type: 'saying', text: 'ما تكرره اليوم يصنع شخصيتك غدًا.' },
  { id: 's3', type: 'saying', text: 'عظمة الإنجاز في دوام السعي.' },
  { id: 's4', type: 'saying', text: 'لا تستهن بخطوة صغيرة تتكرر كل يوم.' },
  { id: 's5', type: 'saying', text: 'الاستمرار أهم من الاندفاع.' },
  { id: 's6', type: 'saying', text: 'ما تزرعه كل يوم تحصده ذات يوم.' },
  // الانضباط والإرادة
  { id: 'd1', type: 'saying', text: 'أنت حصيلة ما تفعله باستمرار.' },
  { id: 'd2', type: 'saying', text: 'لا تنتظر الحماس لتبدأ.' },
  { id: 'd3', type: 'saying', text: 'انتصارك على نفسك أعظم انتصاراتك.' },
  { id: 'd4', type: 'saying', text: 'كل التزام صغير يعمّق ثقتك بنفسك.' },
  { id: 'd5', type: 'saying', text: 'قراراتك الصغيرة ترسم ملامح مستقبلك.' },
  { id: 'd6', type: 'saying', text: 'اجعل أفعالك شاهدة على ما تطمح إليه.' },
  // التعثر والعودة
  { id: 'r1', type: 'saying', text: 'العبرة ليست بألا تتعثر، بل بأن تعود.' },
  { id: 'r2', type: 'saying', text: 'لا تجعل تعثّر يومٍ يهدم بناء أيام.' },
  { id: 'r3', type: 'saying', text: 'لا تبدأ من الصفر، بل من الخبرة.' },
  { id: 'r4', type: 'saying', text: 'فوات خطوة لا يعني نهاية الطريق.' },
  { id: 'r5', type: 'saying', text: 'العودة إلى الطريق إنجاز بحد ذاته.' },
  // الصبر والتدرج
  { id: 'p1', type: 'saying', text: 'كن صبورًا مع النتائج، ملتزمًا بالعمل.' },
  { id: 'p2', type: 'saying', text: 'الأشياء العظيمة تنمو في صمت.' },
  { id: 'p3', type: 'saying', text: 'لا تستعجل ثمرة ما زرعته بالأمس.' },
  { id: 'p4', type: 'saying', text: 'ما تبنيه على مهلٍ قد يبقى طويلًا.' },
  { id: 'p5', type: 'saying', text: 'لكل يوم نصيبه من البناء.' },
  // من الهدي النبوي
  { id: 'h1', type: 'hadith', text: 'أحبُّ الأعمالِ إلى الله أدومُها وإن قلّ.', by: 'النبي ﷺ', source: 'متفق عليه: البخاري (6465)، ومسلم (783)، من حديث عائشة رضي الله عنها' },
  { id: 'h2', type: 'hadith', text: 'احرصْ على ما ينفعُك، واستعنْ بالله، ولا تعجزْ.', by: 'النبي ﷺ', source: 'رواه مسلم (2664) من حديث أبي هريرة رضي الله عنه' },
  { id: 'h3', type: 'hadith', text: 'إنما العلمُ بالتعلّم، وإنما الحِلمُ بالتحلّم.', by: 'النبي ﷺ', source: 'رواه الطبراني في المعجم الأوسط والخطيب البغدادي، وحسّنه الألباني، وضعّفه آخرون ورجّحوا وقفه' },
  // بروح أدبية
  { id: 'l1', type: 'saying', text: 'أنت تنحت نفسك بأفعالك اليومية.' },
  { id: 'l2', type: 'saying', text: 'كل يوم تفي فيه بوعدك لنفسك، تبني شيئًا أعمق من العادة.' },
  { id: 'l3', type: 'saying', text: 'بين ما أنت عليه وما تطمح إليه، أيام صغيرة من الالتزام.' },
  { id: 'l4', type: 'saying', text: 'لا تقِس يومك بما حصدت، بل بما زرعت.' },
  { id: 'l5', type: 'saying', text: 'إنما تُبنى النفس بالمجاهدة، وتنضج بالمداومة.' },
  { id: 'l6', type: 'saying', text: 'ما كان بالأمس مجاهدة، قد يصبح غدًا سجية.' },
  { id: 'l7', type: 'saying', text: 'ليست الغاية أن تكسب يومًا، بل أن تبني إنسانًا.' },
];

/**
 * يختار عبارة اليوم.
 * state: { date, current, seen: [ids] } — تُحفظ محليًا فتبقى العبارة ثابتة طوال اليوم.
 * لا تتكرر عبارة حتى تُعرض جميع العبارات الأخرى.
 */
export function pickDailyQuote(state, today, quotes = QUOTES, rng = Math.random) {
  const ids = quotes.map(q => q.id);
  if (state && state.date === today && ids.includes(state.current)) {
    return { state, quote: quotes.find(q => q.id === state.current), changed: false };
  }
  let seen = (state && Array.isArray(state.seen) ? state.seen : []).filter(id => ids.includes(id));
  let candidates = ids.filter(id => !seen.includes(id));
  if (candidates.length === 0) {
    // اكتملت الدورة: نبدأ دورة جديدة دون تكرار عبارة الأمس مباشرة
    seen = [];
    candidates = ids.filter(id => id !== (state && state.current));
    if (!candidates.length) candidates = ids;
  }
  const current = candidates[Math.floor(rng() * candidates.length)];
  const next = { date: today, current, seen: [...seen, current] };
  return { state: next, quote: quotes.find(q => q.id === current), changed: true };
}
