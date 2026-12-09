// Names and how-to-earn hints for every badge, in English and Persian.
// The server decides who has earned what (backend/rewards.py); keep the ids in step.

export const FAMILIES = ['legend', 'streak', 'accuracy', 'speed', 'review', 'rescue', 'challenge', 'topics', 'goals', 'combo', 'seasonal', 'fun', 'secret']

export const FAMILY_NAMES = {
  en: { legend: 'Legend', streak: 'Every day', accuracy: 'Few mistakes', speed: 'Speed', review: 'Review', rescue: 'Comebacks',
        challenge: 'Challenges', topics: 'Topics', goals: 'Goals', combo: 'Combos', seasonal: 'Seasons', fun: 'Fun', secret: 'Secret' },
  fa: { legend: 'افسانه', streak: 'هر روز', accuracy: 'کم‌اشتباه', speed: 'سرعت', review: 'مرور', rescue: 'بازگشت',
        challenge: 'چالش‌ها', topics: 'موضوع‌ها', goals: 'هدف‌ها', combo: 'ترکیبی', seasonal: 'فصل‌ها', fun: 'سرگرمی', secret: 'مخفی' },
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
  iron_paws:         ['Iron Paws', 'てつのて', 'Study 100 days in a row with no Nap Day or rescue. Level 2 at 200 days.', 'پنجه‌های آهنی', '۱۰۰ روز پیاپی بخوانید، بدون روز چرت یا نجات. سطح ۲ در ۲۰۰ روز.'],
  // ── wave 3 ──
  grad_n5:           ['N5 Graduate', 'ごうかく N5', 'Get 90% or more in a 20-question N5 quiz.', 'فارغ‌التحصیل N5', 'در یک آزمونک ۲۰ سؤالی N5، ۹۰٪ یا بیشتر بگیرید.'],
  grad_n4:           ['N4 Graduate', 'ごうかく N4', 'Get 90% or more in a 20-question N4 quiz.', 'فارغ‌التحصیل N4', 'در یک آزمونک ۲۰ سؤالی N4، ۹۰٪ یا بیشتر بگیرید.'],
  grad_n3:           ['N3 Graduate', 'ごうかく N3', 'Get 90% or more in a 20-question N3 quiz.', 'فارغ‌التحصیل N3', 'در یک آزمونک ۲۰ سؤالی N3، ۹۰٪ یا بیشتر بگیرید.'],
  grad_n2:           ['N2 Graduate', 'ごうかく N2', 'Get 90% or more in a 20-question N2 quiz.', 'فارغ‌التحصیل N2', 'در یک آزمونک ۲۰ سؤالی N2، ۹۰٪ یا بیشتر بگیرید.'],
  grad_n1:           ['N1 Graduate', 'ごうかく N1', 'Get 90% or more in a 20-question N1 quiz.', 'فارغ‌التحصیل N1', 'در یک آزمونک ۲۰ سؤالی N1، ۹۰٪ یا بیشتر بگیرید.'],
  calm_under_fire:   ['Calm Under Fire', 'れいせい', 'Get 100% in Flash Mode (10+ questions).', 'آرام زیر آتش', 'در حالت برق (۱۰ سؤال یا بیشتر) ۱۰۰٪ بگیرید.'],
  four_seasons:      ['Four Seasons', 'しき', 'Get 80% or more in all four quiz types (10+ questions each).', 'چهار فصل', 'در هر چهار نوع آزمونک (هر کدام ۱۰ سؤال یا بیشتر) ۸۰٪ یا بیشتر بگیرید.'],
  kanji_hunter:      ['Kanji Hunter', 'かんじハンター', 'Get 80% or more in a Reading quiz at N3, N2 or N1.', 'شکارچی کانجی', 'در آزمونک خواندن در سطح N3، N2 یا N1، ۸۰٪ یا بیشتر بگیرید.'],
  topic_explorer:    ['Topic Explorer', 'たんけん', 'Study words from 10 different topics.', 'کاوشگر موضوع‌ها', 'واژه‌هایی از ۱۰ موضوع مختلف بخوانید.'],
  topic_master:      ['Topic Master', 'マスター', 'Answer every word of one topic right at least once.', 'استاد موضوع', 'همهٔ واژه‌های یک موضوع را دست‌کم یک بار درست جواب دهید.'],
  foodie_cat:        ['Foodie Cat', 'くいしんぼう', 'Master 3 food topics (food, eating, café, restaurants).', 'گربهٔ شکمو', '۳ موضوع خوراکی را کامل کنید (غذا، خوردن، کافه، رستوران).'],
  traveller_cat:     ['Traveller Cat', 'たびねこ', 'Master 3 travel topics (travel, sightseeing, stations, cities).', 'گربهٔ مسافر', '۳ موضوع سفر را کامل کنید (سفر، گردش، ایستگاه، شهر).'],
  curious_cat:       ['Curious Cat', 'こうきしん', 'Open 100 example sentences in the word list.', 'گربهٔ کنجکاو', '۱۰۰ جملهٔ نمونه را در فهرست واژه‌ها باز کنید.'],
  goal_setter:       ['Goal Setter', 'もくひょう', 'Set your JLPT date in Settings.', 'هدف‌گذار', 'تاریخ آزمون JLPT خود را در تنظیمات بگذارید.'],
  countdown_cat:     ['Countdown Cat', 'カウントダウン', 'Study every day for the 30 days before your JLPT date.', 'گربهٔ شمارش معکوس', 'در ۳۰ روز پیش از آزمون JLPT، هر روز بخوانید.'],
  exam_ready:        ['Exam Ready', 'じゅんびOK', 'Meet every word of your level.', 'آمادهٔ آزمون', 'همهٔ واژه‌های سطح خود را ببینید.'],
  ninja_cat:         ['Ninja Cat', '忍者ねこ', 'Own Cheetah, Perfect Pounce and Monthly Master.', 'گربهٔ نینجا', 'یوزپلنگ، پرش بی‌نقص و استاد یک‌ماهه را داشته باشید.'],
  samurai_cat:       ['Samurai Cat', '侍ねこ', 'Own Unbroken Thread, Calm Under Fire and N3 Graduate.', 'گربهٔ سامورایی', 'نخ پاره‌نشده، آرام زیر آتش و فارغ‌التحصیل N3 را داشته باشید.'],
  scholar_cat:       ['Scholar Cat', '学者ねこ', 'Own Four Seasons, Kanji Hunter and Word Collector level 3.', 'گربهٔ دانشمند', 'چهار فصل، شکارچی کانجی و سطح ۳ کلکسیونر واژه را داشته باشید.'],
  phoenix_master:    ['Phoenix Master', '不死鳥の王', 'Own Phoenix Cat level 3, Never Give Up and Dragon Cat.', 'استاد ققنوس', 'سطح ۳ گربهٔ ققنوس، هرگز تسلیم نشو و گربهٔ اژدها را داشته باشید.'],
  shadow_cat:        ['Shadow Cat', '影ねこ', 'Own Night Owl, Early Bird and Hundred-Day Cat.', 'گربهٔ سایه', 'شب‌بیدار، سحرخیز و گربهٔ صدروزه را داشته باشید.'],
  sensei_cat:        ['Sensei Cat', '先生ねこ', 'Own Elephant Cat, Topic Master and Scholar Cat.', 'گربهٔ استاد', 'گربهٔ فیل، استاد موضوع و گربهٔ دانشمند را داشته باشید.'],
  festival_cat:      ['Festival Cat', 'まつりねこ', 'Earn 4 season badges in one year.', 'گربهٔ جشن', 'در یک سال ۴ نشان فصلی بگیرید.'],
  trickster_cat:     ['Trickster Cat', 'いたずらねこ', 'Own three secret badges, all about mischief.', 'گربهٔ شیطون', 'سه نشان مخفیِ شیطنت را داشته باشید.'],
  night_king:        ['Night King', 'よるのおう', 'Own three secret badges of the night.', 'پادشاه شب', 'سه نشان مخفیِ شب را داشته باشید.'],
  lucky_charm:       ['Lucky Charm', 'おまもり', 'Own three secret badges of luck.', 'طلسم شانس', 'سه نشان مخفیِ شانس را داشته باشید.'],

  // ── wave 4 ──
  new_year_cat:      ['New Year Cat', 'おしょうがつ', 'Study on January 1.', 'گربهٔ سال نو', 'در اول ژانویه بخوانید.'],
  sakura_season:     ['Sakura Season', 'はなみ', 'Study every day for 7 days in a row in early April (1–14).', 'فصل شکوفه', 'در اوایل آوریل (۱ تا ۱۴)، ۷ روز پیاپی بخوانید.'],
  summer_festival:   ['Summer Festival', 'なつまつり', 'Study during Obon (August 13–16).', 'جشن تابستان', 'در جشن اوبون (۱۳ تا ۱۶ اوت) بخوانید.'],
  tsukimi_cat:       ['Tsukimi Cat', 'つきみ', 'Study on the night of the harvest moon (mid-autumn).', 'گربهٔ ماه‌تماشا', 'در شب ماه کامل پاییزی بخوانید.'],
  weekend_warrior:   ['Weekend Warrior', 'しゅうまつ', 'Study every Saturday and Sunday for 4 weeks in a row.', 'جنگجوی آخر هفته', '۴ هفتهٔ پیاپی، هر شنبه و یکشنبه بخوانید.'],
  jlpt_day:          ['JLPT Day', 'しけんの日', 'Open the app on a JLPT exam day.', 'روز آزمون', 'در روز آزمون JLPT برنامه را باز کنید.'],
  first_step:        ['First Step', 'はじめのいっぽ', 'Answer your first question.', 'قدم اول', 'به اولین سؤال جواب دهید.'],
  word_collector:    ['Word Collector', 'コレクター', 'Meet words: levels at 100, 500, 1,000 and 5,000.', 'کلکسیونر واژه', 'واژه ببینید: سطح‌ها در ۱۰۰، ۵۰۰، ۱٬۰۰۰ و ۵٬۰۰۰.'],
  night_owl:         ['Night Owl', 'よふかし', 'Study after 11 pm.', 'شب‌بیدار', 'بعد از ساعت ۱۱ شب بخوانید.'],
  early_bird:        ['Early Bird', 'はやおき', 'Study between 4 and 7 am.', 'سحرخیز', 'بین ساعت ۴ تا ۷ صبح بخوانید.'],
  butterfingers:     ['Butterfingers', 'うっかり', 'Got 3 easy N5 words wrong in a row.', 'دست‌وپاچلفتی', '۳ واژهٔ آسان N5 را پشت سر هم اشتباه زدید.'],
  lucky_cat:         ['Lucky Cat', 'ラッキー', 'Answered right with under half a second left.', 'گربهٔ خوش‌شانس', 'با کمتر از نیم ثانیه وقت، درست جواب دادید.'],
  dj_cat:            ['DJ Cat', 'DJねこ', 'Heard all 24 quiz tracks.', 'گربهٔ دی‌جی', 'هر ۲۴ آهنگ آزمونک را شنیدید.'],
  night_marathon:    ['Night Marathon', 'よなかのマラソン', 'Studied after midnight on 5 different days.', 'ماراتن شبانه', 'در ۵ روز مختلف بعد از نیمه‌شب خواندید.'],
  comeback_kid:      ['Comeback Kid', 'ぎゃくてん', "Got 0–2 right in a quiz's first half, then all right in the second.", 'برگشت قهرمانانه', 'در نیمهٔ اول آزمونک ۰ تا ۲ درست، و در نیمهٔ دوم همه درست.'],
  midnight_cat:      ['Midnight Cat', 'まよなか', 'Finished a quiz at exactly midnight.', 'گربهٔ نیمه‌شب', 'یک آزمونک را درست ساعت ۱۲ شب تمام کردید.'],
  lunch_break:       ['Lunch Break', 'ひるやすみ', 'Studied at lunchtime (12–1 pm) on 5 days.', 'وقت ناهار', 'در ۵ روز، وقت ناهار (۱۲ تا ۱) خواندید.'],
  friday_13:         ['Friday the 13th', 'ふきつ', 'Studied on a Friday the 13th.', 'جمعهٔ سیزدهم', 'در یک جمعهٔ سیزدهم خواندید.'],
  cat_day:           ['Cat Day', 'ねこの日', "Studied on February 22, Japan's Cat Day.", 'روز گربه', 'در ۲۲ فوریه، روز گربه در ژاپن، خواندید.'],
  birthday_cat:      ['Birthday Cat', 'たんじょうび', "Studied on the app's birthday, April 30.", 'گربهٔ تولد', 'در روز تولد برنامه، ۳۰ آوریل، خواندید.'],
  lucky_seven:       ['Lucky Seven', 'ラッキーセブン', 'Got exactly 7 out of 10, seven times.', 'هفت خوش‌شانس', 'هفت بار، دقیقاً ۷ از ۱۰ گرفتید.'],
  same_again:        ['Same Again', 'デジャヴ', 'Got the same score in 5 quizzes in a row.', 'باز هم همان', 'در ۵ آزمونک پیاپی همان نمره را گرفتید.'],
  zero_hero:         ['Zero Hero', 'ゼロ', 'Got 0 in a quiz. It happens!', 'قهرمان صفر', 'در یک آزمونک صفر گرفتید. پیش می‌آید!'],
  phoenix_quiz:      ['Phoenix Quiz', 'よみがえり', 'Went from 0% to 100% in the next quiz.', 'آزمونک ققنوس', 'از ۰٪ به ۱۰۰٪ در آزمونک بعدی رسیدید.'],
  photo_finish:      ['Photo Finish', 'ギリギリ', 'Got every answer right with under 1 s left.', 'لحظهٔ آخر', 'همهٔ جواب‌ها را با کمتر از ۱ ثانیه وقت درست دادید.'],
  lightning_paws:    ['Lightning Paws', 'でんこう', 'Answered right in under half a second.', 'پنجه‌های صاعقه', 'در کمتر از نیم ثانیه درست جواب دادید.'],
  overthinker:       ['Overthinker', 'かんがえすぎ', 'Used nearly all the time in Stroll or Chase Mode, and still got it right.', 'زیادی فکر', 'در حالت گردش یا تعقیب تقریباً همهٔ وقت را گذاشتید و درست جواب دادید.'],
  hat_trick:         ['Hat Trick', 'ハットトリック', 'Got 100% in three quizzes in one day.', 'هت‌تریک', 'در یک روز، سه آزمونک ۱۰۰٪ گرفتید.'],
  marathon_cat:      ['Marathon Cat', 'マラソン', 'Answered 500 questions in one day.', 'گربهٔ ماراتنی', 'در یک روز به ۵۰۰ سؤال جواب دادید.'],
  cat_lover:         ['Cat Lover', 'ねこずき', 'Saw 50 different result cats.', 'عاشق گربه', '۵۰ گربهٔ نتیجهٔ مختلف دیدید.'],
  crazy_cat_lover:   ['Crazy Cat Lover', 'ねこまみれ', 'Saw 200 different result cats.', 'دیوانهٔ گربه', '۲۰۰ گربهٔ نتیجهٔ مختلف دیدید.'],
  silent_study:      ['Silent Study', 'しずか', 'Finished 20 quizzes with the sound off.', 'مطالعهٔ بی‌صدا', '۲۰ آزمونک را با صدای خاموش تمام کردید.'],
  panic_lover:       ['Panic Lover', 'ドキドキ', 'Heard all 6 panic tracks in Flash Mode.', 'عاشق هیجان', 'هر ۶ آهنگ پرهیجان حالت برق را شنیدید.'],
  pet_the_cat:       ['Pet the Cat', 'なでなで', 'Tapped the home cat 10 times.', 'نوازش گربه', 'گربهٔ صفحهٔ خانه را ۱۰ بار لمس کردید.'],
  annoyed_cat:       ['Annoyed Cat', 'おこった', 'Tapped the home cat 50 times.', 'گربهٔ کلافه', 'گربهٔ صفحهٔ خانه را ۵۰ بار لمس کردید.'],
  detective:         ['Detective', 'たんてい', 'Searched the word list 50 times.', 'کارآگاه', '۵۰ بار در فهرست واژه‌ها جستجو کردید.'],
  night_mode:        ['Night Mode', 'よる', 'Used dark mode on 7 days.', 'حالت شب', 'در ۷ روز از حالت تیره استفاده کردید.'],
  explorer:          ['Explorer', 'たんけんか', 'Opened every screen of the app in one day.', 'جهانگرد', 'در یک روز همهٔ صفحه‌های برنامه را باز کردید.'],
  analyst:           ['Analyst', 'ぶんせき', 'Opened the result analysis 30 times.', 'تحلیلگر', '۳۰ بار تحلیل نتیجه را باز کردید.'],
  rewind:            ['Rewind', 'まきもどし', 'Tapped the time chart 10 times.', 'عقب‌گرد', '۱۰ بار روی نمودار زمان زدید.'],
  same_mistake:      ['Same Mistake', 'またか', 'Got the same word wrong 5 times.', 'باز همان اشتباه', 'یک واژه را ۵ بار اشتباه زدید.'],
  nemesis:           ['Nemesis', 'ライバル', "Got right a word you'd missed 10 times.", 'رقیب قدیمی', 'واژه‌ای را که ۱۰ بار اشتباه زده بودید درست جواب دادید.'],
  quitter_not:       ['Quitter… Not!', 'もどってきた', 'Stopped 3 quizzes early, then finished a 20-question quiz.', 'تسلیم… نه!', '۳ آزمونک را نیمه‌کاره رها کردید و بعد یک آزمونک ۲۰ سؤالی را تمام کردید.'],
  sleepy_brain:      ['Sleepy Brain', 'ねむい', 'Scored under 50% between 1 and 5 am. Go to sleep!', 'مغز خواب‌آلود', 'بین ساعت ۱ تا ۵ صبح زیر ۵۰٪ گرفتید. بروید بخوابید!'],
  regular:           ['Regular', 'じょうれん', 'Opened the app 100 times.', 'مشتری همیشگی', '۱۰۰ بار برنامه را باز کردید.'],
  habit_cat:         ['Habit Cat', 'しゅうかん', 'Started studying at the same hour 7 days in a row.', 'گربهٔ عادت', '۷ روز پیاپی در یک ساعت ثابت شروع به خواندن کردید.'],
  first_anniversary: ['First Anniversary', 'いっしゅうねん', 'Used the app for a whole year.', 'اولین سالگرد', 'یک سال کامل با برنامه بودید.'],
  maneki_legend:     ['Maneki Legend', '招き猫の伝説', 'Own every combo badge, Lightning Cheetah, Unbroken Thread, Year of the Cat, N1 Graduate and Iron Paws level 2. Then pass the Final Trial: 100 N1 questions in Flash Mode with 95% or more. One try a month.', 'افسانهٔ مانکی', 'همهٔ نشان‌های ترکیبی، یوز صاعقه، نخ پاره‌نشده، سال گربه، فارغ‌التحصیل N1 و سطح ۲ پنجه‌های آهنی را داشته باشید. بعد آزمون نهایی را رد کنید: ۱۰۰ سؤال N1 در حالت برق با ۹۵٪ یا بیشتر. ماهی یک بار.'],
}

// Locked secret badges show "???" and a riddle instead of their name and hint
export const SECRET_RIDDLE = {
  butterfingers: ['Oops…', 'اوه…'], lucky_cat: ['Just in time…', 'درست به‌موقع…'], dj_cat: ['Every beat…', 'همهٔ ضرب‌ها…'],
  night_marathon: ['When the town sleeps…', 'وقتی شهر خواب است…'], comeback_kid: ['Slow start, strong finish…', 'شروع آرام، پایان قوی…'],
  midnight_cat: ['When the clock sleeps…', 'وقتی ساعت می‌خوابد…'], lunch_break: ['Eat, then learn…', 'بخور، بعد یاد بگیر…'],
  friday_13: ['An unlucky day?', 'روز بدشانسی؟'], cat_day: ['にゃん にゃん にゃん', 'にゃん にゃん にゃん'], birthday_cat: ['Happy birthday to…', 'تولدت مبارک…'],
  lucky_seven: ['7 7 7', '۷ ۷ ۷'], same_again: ["Haven't we met?", 'قبلاً همدیگر را ندیده‌ایم؟'], zero_hero: ['Everyone starts somewhere…', 'هر کسی از جایی شروع می‌کند…'],
  phoenix_quiz: ['From the ashes…', 'از دل خاکستر…'], photo_finish: ['Every time, just in time…', 'هر بار، درست لحظهٔ آخر…'],
  lightning_paws: ['Faster than thought…', 'سریع‌تر از فکر…'], overthinker: ['Take your time…', 'با حوصله…'], hat_trick: ['Three in a row…', 'سه تا پشت سر هم…'],
  marathon_cat: ['Do you ever stop?', 'اصلاً خسته نمی‌شوی؟'], cat_lover: ['So many cats…', 'این‌همه گربه…'], crazy_cat_lover: ['You need more cats…', 'باز هم گربه…'],
  silent_study: ['Shh…', 'هیس…'], panic_lover: ['Heart beating fast…', 'قلب تندتند می‌زند…'], pet_the_cat: ['It wants attention…', 'توجه می‌خواهد…'],
  annoyed_cat: ["Okay, that's enough…", 'دیگر بس است…'], detective: ['Looking for something?', 'دنبال چیزی هستی؟'], night_mode: ['Into the dark…', 'به سوی تاریکی…'],
  explorer: ['Have you seen everything?', 'همه‌جا را دیده‌ای؟'], analyst: ['Numbers tell stories…', 'عددها قصه می‌گویند…'], rewind: ['Go back in time…', 'برگرد به گذشته…'],
  same_mistake: ['Again?!', 'باز هم؟!'], nemesis: ['Finally defeated!', 'بالاخره شکست خورد!'], quitter_not: ['Come back!', 'برگرد!'],
  sleepy_brain: ['Go to sleep!', 'برو بخواب!'], regular: ['Welcome back, again…', 'باز هم خوش آمدی…'], habit_cat: ['Like clockwork…', 'مثل ساعت…'],
  first_anniversary: ['Has it been a year?', 'یک سال گذشت؟'],
}

// Ranks by how many badges you own
export const RANKS = {
  kitten:     { en: 'Kitten', fa: 'بچه‌گربه', jp: '子猫' },
  street_cat: { en: 'Street Cat', fa: 'گربهٔ کوچه', jp: 'のらねこ' },
  house_cat:  { en: 'House Cat', fa: 'گربهٔ خانگی', jp: 'いえねこ' },
  ninja:      { en: 'Ninja Cat', fa: 'گربهٔ نینجا', jp: '忍者ねこ' },
  shogun:     { en: 'Shogun Cat', fa: 'گربهٔ شوگان', jp: '将軍ねこ' },
  legend:     { en: 'Legend', fa: 'افسانه', jp: '伝説' },
}


// Tier of each badge (backend BADGES) and the paw points it gives
export const TIER = {
  warm_paws: 'bronze', one_week: 'silver', monthly_master: 'gold', hundred_days: 'sakura', year_cat: 'sakura',
  sharp_whiskers: 'bronze', perfect_pounce: 'silver', clean_paws: 'gold', unbroken_thread: 'sakura', comeback_cat: 'silver',
  quick_kitten: 'bronze', cheetah_cub: 'silver', cheetah: 'gold', lightning_cheetah: 'sakura',
  inbox_zero: 'bronze', clean_week: 'silver', long_memory: 'silver', elephant_cat: 'gold', old_friend: 'gold',
  phoenix_cat: 'silver', dragon_cat: 'sakura', never_give_up: 'gold', iron_paws: 'gold',
  nap_day: 'gold', rescued: 'sakura', nap_used: 'silver', levels_open: 'sakura',
  grad_n5: 'bronze',
  grad_n4: 'silver',
  grad_n3: 'gold',
  grad_n2: 'gold',
  grad_n1: 'sakura',
  calm_under_fire: 'gold',
  four_seasons: 'gold',
  kanji_hunter: 'silver',
  topic_explorer: 'bronze',
  topic_master: 'silver',
  foodie_cat: 'gold',
  traveller_cat: 'gold',
  curious_cat: 'bronze',
  goal_setter: 'bronze',
  countdown_cat: 'gold',
  exam_ready: 'sakura',
  ninja_cat: 'sakura',
  samurai_cat: 'sakura',
  scholar_cat: 'sakura',
  phoenix_master: 'sakura',
  shadow_cat: 'sakura',
  sensei_cat: 'sakura',
  festival_cat: 'sakura',
  trickster_cat: 'sakura',
  night_king: 'sakura',
  lucky_charm: 'sakura',
  new_year_cat: 'silver',
  sakura_season: 'gold',
  summer_festival: 'silver',
  tsukimi_cat: 'silver',
  weekend_warrior: 'gold',
  jlpt_day: 'silver',
  first_step: 'bronze',
  word_collector: 'silver',
  night_owl: 'bronze',
  early_bird: 'bronze',
  butterfingers: 'bronze',
  lucky_cat: 'silver',
  dj_cat: 'gold',
  night_marathon: 'bronze',
  comeback_kid: 'gold',
  midnight_cat: 'silver',
  lunch_break: 'bronze',
  friday_13: 'silver',
  cat_day: 'silver',
  birthday_cat: 'silver',
  lucky_seven: 'silver',
  same_again: 'silver',
  zero_hero: 'bronze',
  phoenix_quiz: 'gold',
  photo_finish: 'gold',
  lightning_paws: 'silver',
  overthinker: 'bronze',
  hat_trick: 'gold',
  marathon_cat: 'sakura',
  cat_lover: 'bronze',
  crazy_cat_lover: 'gold',
  silent_study: 'bronze',
  panic_lover: 'silver',
  pet_the_cat: 'bronze',
  annoyed_cat: 'bronze',
  detective: 'bronze',
  night_mode: 'bronze',
  explorer: 'bronze',
  analyst: 'silver',
  rewind: 'bronze',
  same_mistake: 'bronze',
  nemesis: 'gold',
  quitter_not: 'silver',
  sleepy_brain: 'bronze',
  regular: 'silver',
  habit_cat: 'gold',
  first_anniversary: 'sakura',
  maneki_legend: 'sakura',
}
// points that differ from the tier (backend POINTS)
export const POINTS = { maneki_legend: 1000, zero_hero: 0, sleepy_brain: 0, night_marathon: 0, butterfingers: 0, same_mistake: 0,
  ninja_cat: 150, samurai_cat: 150, scholar_cat: 150, phoenix_master: 150, shadow_cat: 150, sensei_cat: 150, festival_cat: 150,
  trickster_cat: 150, night_king: 150, lucky_charm: 150 }
export const TIER_POINTS = { bronze: 10, silver: 25, gold: 50, sakura: 100 }

// `hidden`: a secret badge not earned yet shows only its riddle
export function badgeText(id, lang, hidden = false) {
  const b = B[id]
  if (!b) return { name: id, jp: '', hint: '' }
  if (hidden && SECRET_RIDDLE[id]) return { name: '???', jp: '', hint: SECRET_RIDDLE[id][lang === 'fa' ? 1 : 0] }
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
