// Names and how-to-earn hints for every badge, in English and Persian.
// The server decides who has earned what (backend/rewards.py); keep the ids in step.

export const FAMILIES = ['streak', 'accuracy', 'speed', 'review', 'rescue']

export const FAMILY_NAMES = {
  en: { streak: 'Every day', accuracy: 'Few mistakes', speed: 'Speed', review: 'Review', rescue: 'Comebacks' },
  fa: { streak: 'هر روز', accuracy: 'کم‌اشتباه', speed: 'سرعت', review: 'مرور', rescue: 'بازگشت' },
}

// id: [English name, Japanese label, English hint, Persian name, Persian hint]
const B = {
  warm_paws:         ['Warm Paws', 'あたたかい手', 'Study 3 days in a row.', 'پنجه‌های گرم', '۳ روز پیاپی بخوانید.'],
  one_week:          ['One-Week Neko', 'いっしゅうかん', 'Study 7 days in a row.', 'گربهٔ یک‌هفته‌ای', '۷ روز پیاپی بخوانید.'],
  monthly_master:    ['Monthly Master', 'ひとつき', 'Study 30 days in a row.', 'استاد یک‌ماهه', '۳۰ روز پیاپی بخوانید.'],
  hundred_days:      ['Hundred-Day Cat', 'ひゃくにち', 'Study 100 days in a row.', 'گربهٔ صدروزه', '۱۰۰ روز پیاپی بخوانید.'],
  year_cat:          ['Year of the Cat', 'いちねん', 'Study 365 days in a row.', 'سال گربه', '۳۶۵ روز پیاپی بخوانید.'],
  sharp_whiskers:    ['Sharp Whiskers', 'するどいひげ', 'Get 80% or more in a quiz of 10+ questions.', 'سبیل‌های تیز', 'در یک آزمونک ۱۰ سؤالی یا بیشتر، ۸۰٪ یا بیشتر بگیرید.'],
  perfect_pounce:    ['Perfect Pounce', 'かんぺき', 'Get 100% in a quiz of 10+ questions.', 'پرش بی‌نقص', 'در یک آزمونک ۱۰ سؤالی یا بیشتر، ۱۰۰٪ بگیرید.'],
  clean_paws:        ['Clean Paws', 'きれいな手', 'Get 100% in 5 quizzes of 10+ questions.', 'پنجه‌های تمیز', 'در ۵ آزمونک ۱۰ سؤالی یا بیشتر، ۱۰۰٪ بگیرید.'],
  unbroken_thread:   ['Unbroken Thread', '一本の糸', 'Answer 50 quiz questions right in a row, across quizzes.', 'نخ پاره‌نشده', '۵۰ سؤال آزمونک را پشت سر هم درست جواب دهید (در چند آزمونک).'],
  comeback_cat:      ['Comeback Cat', 'ふっかつ', 'In quizzes, get 20 words right that you had missed before.', 'گربهٔ بازگشته', 'در آزمونک‌ها ۲۰ واژه‌ای را که قبلاً اشتباه زده بودید درست جواب دهید.'],
  quick_kitten:      ['Quick Kitten', 'すばやい子猫', 'Get 80% or more in Flash Mode (10+ questions).', 'بچه‌گربهٔ چابک', 'در حالت برق (۱۰ سؤال یا بیشتر) ۸۰٪ یا بیشتر بگیرید.'],
  cheetah_cub:       ['Cheetah Cub', 'チーターの子', 'In Flash Mode, 90% or more, answering in under 3 s on average.', 'توله‌یوز', 'در حالت برق ۹۰٪ یا بیشتر، با میانگین کمتر از ۳ ثانیه برای هر جواب.'],
  cheetah:           ['Cheetah', 'チーター', 'In Flash Mode, 100%, answering in under 2.5 s on average.', 'یوزپلنگ', 'در حالت برق ۱۰۰٪، با میانگین کمتر از ۲٫۵ ثانیه برای هر جواب.'],
  lightning_cheetah: ['Lightning Cheetah', 'いなずまチーター', 'Do the Cheetah run 10 times.', 'یوز صاعقه', 'شرط یوزپلنگ را ۱۰ بار انجام دهید.'],
  inbox_zero:        ['Inbox Zero', 'からっぽ', "Finish all of a day's reviews and new words.", 'کاسهٔ خالی', 'همهٔ مرورها و واژه‌های تازهٔ یک روز را تمام کنید.'],
  clean_week:        ['Clean Week', 'きれいな一週間', 'Inbox Zero 7 days in a row.', 'هفتهٔ تمیز', '۷ روز پیاپی، کاسهٔ خالی.'],
  long_memory:       ['Long Memory', 'ながいきおく', 'Know 100 words (next review 3+ weeks away).', 'حافظهٔ بلند', '۱۰۰ واژه را بلد باشید (مرور بعدی ۳ هفته یا بیشتر بعد).'],
  elephant_cat:      ['Elephant Cat', 'ぞうねこ', 'Know 1,000 words.', 'گربهٔ فیل', '۱٬۰۰۰ واژه را بلد باشید.'],
  old_friend:        ['Old Friend', 'ふるいともだち', 'Get a word right that you started learning 6+ months ago.', 'دوست قدیمی', 'واژه‌ای را که ۶ ماه یا بیشتر پیش شروع کرده‌اید درست جواب دهید.'],
  phoenix_cat:       ['Phoenix Cat', 'ふしちょう', 'Save a streak by playing its rescue challenge. Levels at 1, 3, 10 and 25 rescues.', 'گربهٔ ققنوس', 'با انجام چالش نجات، روزهای پیاپی را نجات دهید. سطح‌ها: ۱، ۳، ۱۰ و ۲۵ نجات.'],
  dragon_cat:        ['Dragon Cat', 'りゅうねこ', 'Pass the Dragon Gate rescue (for streaks of 100+ days).', 'گربهٔ اژدها', 'چالش دروازهٔ اژدها را رد کنید (برای ۱۰۰ روز پیاپی یا بیشتر).'],
  never_give_up:     ['Never Give Up', 'あきらめない', 'Save a streak, then make it your longest ever on a later day.', 'هرگز تسلیم نشو', 'روزهای پیاپی را نجات دهید و بعد، روزی دیگر، به بهترین رکوردتان برسانید.'],
  iron_paws:         ['Iron Paws', 'てつのて', 'Study 100 days in a row with no Nap Day or rescue.', 'پنجه‌های آهنی', '۱۰۰ روز پیاپی بخوانید، بدون روز چرت یا نجات.'],
}

// Tier of each badge (backend BADGES) and the paw points it gives
export const TIER = {
  warm_paws: 'bronze', one_week: 'silver', monthly_master: 'gold', hundred_days: 'sakura', year_cat: 'sakura',
  sharp_whiskers: 'bronze', perfect_pounce: 'silver', clean_paws: 'gold', unbroken_thread: 'sakura', comeback_cat: 'silver',
  quick_kitten: 'bronze', cheetah_cub: 'silver', cheetah: 'gold', lightning_cheetah: 'sakura',
  inbox_zero: 'bronze', clean_week: 'silver', long_memory: 'silver', elephant_cat: 'gold', old_friend: 'gold',
  phoenix_cat: 'silver', dragon_cat: 'sakura', never_give_up: 'gold', iron_paws: 'gold',
  nap_day: 'gold', rescued: 'sakura', nap_used: 'silver',
}
export const TIER_POINTS = { bronze: 10, silver: 25, gold: 50, sakura: 100 }

export function badgeText(id, lang) {
  const b = B[id]
  if (!b) return { name: id, jp: '', hint: '' }
  return lang === 'fa' ? { name: b[3], jp: b[1], hint: b[4] } : { name: b[0], jp: b[1], hint: b[2] }
}

export const BADGE_IDS = Object.keys(B)

// Timer settings have names. The glyph is drawn by BadgeArt's Glyph.
export const TIMER_MODES = [
  { secs: 0,  id: 'nap',    glyph: 'mode_nap',    en: ['Nap Mode', 'No timer: take your time'],           fa: ['حالت چرت', 'بدون زمان‌سنج، با خیال راحت'],  jp: 'ひるね' },
  { secs: 30, id: 'stroll', glyph: 'mode_stroll', en: ['Stroll Mode', '30 seconds a question'],               fa: ['حالت گردش', '۳۰ ثانیه برای هر سؤال'],          jp: 'さんぽ' },
  { secs: 20, id: 'chase',  glyph: 'mode_chase',  en: ['Chase Mode', '20 seconds a question'],                fa: ['حالت تعقیب', '۲۰ ثانیه برای هر سؤال'],         jp: 'おいかけっこ' },
  { secs: 10, id: 'speed',  glyph: 'mode_speed',  en: ['Speed Mode', '10 seconds a question'],                fa: ['حالت سرعت', '۱۰ ثانیه برای هر سؤال'],          jp: 'スピード' },
  { secs: 5,  id: 'flash',  glyph: 'mode_flash',  en: ['Flash Mode', '5 seconds a question, with panic music'], fa: ['حالت برق', '۵ ثانیه برای هر سؤال، با موسیقی پرهیجان'], jp: 'いなずま' },
]

export function timerMode(secs, lang) {
  const m = TIMER_MODES.find(x => x.secs === secs) || TIMER_MODES[0]
  const [name, sub] = lang === 'fa' ? m.fa : m.en
  return { ...m, name, sub }
}

// Rescue challenges (backend RESCUES)
export const RESCUE_NAMES = {
  quick:  { en: 'Quick Fix', fa: 'تعمیر سریع', jp: 'すぐなおす' },
  flash:  { en: 'Flash Rescue', fa: 'نجات برق‌آسا', jp: 'いなずまレスキュー' },
  triple: { en: 'Triple Trial', fa: 'آزمون سه‌گانه', jp: 'みっつのしれん' },
  dragon: { en: 'Dragon Gate', fa: 'دروازهٔ اژدها', jp: 'りゅうもん' },
}
