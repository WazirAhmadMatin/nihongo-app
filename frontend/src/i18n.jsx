// Interface text in English and Persian. The user picks the language in Settings
// (or on the home screen); in Persian the whole app runs right-to-left in Vazirmatn.
import { createContext, useContext, useEffect } from 'react'

export const LANGS = { en: 'English', fa: 'فارسی' }

// n may arrive already formatted ("1", "1,000"), so compare as text
const enPlural = (n, word, many = word + 's') => `${n} ${String(n) === '1' ? word : many}`

// Strings are plain text or functions of (n, …). `num` formats numbers for the language.
const STR = {
  en: {
    loading: 'Loading…',
    home: 'Home',
    titles: { review: 'Review', quiz: 'Quiz', words: 'Word list', stats: 'Progress', settings: 'Settings' },
    crashed: 'Something went wrong.', reload: 'Reload',
    noConnection: 'No connection. Check your internet and try again.',

    // home
    greet: ['こんばんは', 'おはよう', 'こんにちは'],
    loadingDay: 'Loading your day…',
    openFromTelegram: 'Open this app from the bot in Telegram to see your words.',
    loadFailed: e => `Couldn't load your words: ${e}`,
    todayTodo: (due, nw) => [due && enPlural(due, 'review'), nw && enPlural(nw, 'new word')].filter(Boolean).join(' and ') + ' today.',
    doneToday: n => `Done for today: ${enPlural(n, 'answer')}. New words come tomorrow.`,
    nothingToReview: 'Nothing to review right now.',
    streakLine: (n, today) => `${enPlural(n, 'day')} in a row${today ? '' : ', study today to keep it'}`,
    examToday: 'JLPT is today. 頑張って!',
    examIn: n => `JLPT in ${enPlural(n, 'day')}`,
    startReviewing: 'Start reviewing', allCaughtUp: 'All caught up',
    practice: 'Practice', you: 'You',
    quizSub: 'Meanings, readings and fill-in-the-blank',
    wordsSub: 'All 9,205 words, by level and topic',
    statsSub: "Streak, calendar and this week's ranking",
    settingsSub: 'Language, level, new words per day, my words',
    language: 'Language',
    buddyGo: "Let's study!", buddyDone: 'Great work today!', buddyRest: 'All quiet. Nap time…', buddyOops: 'Hmm…',
    streakChip: n => `${n}-day streak`, streakStart: 'Start a streak today',
    takeQuiz: 'Take a quiz instead', switchLang: 'فارسی',
    musicOn: 'Turn music on', musicOff: 'Turn music off',
    heartsLeft: (h, m) => `${h} of ${m} hearts`, hm: (h, m) => `${h} h ${m} min`, mins: m => `${m} min`,
    heartsFull: 'Hearts full', nextHeartIn: w => `Next heart in ${w}`,
    outOfHearts: 'Out of hearts', outOfHeartsEnded: 'Out of hearts: the quiz stopped here',
    reviewForHearts: 'Review cards to earn hearts', refillFor: n => `Refill all for ${n} 🐾`, youHavePaw: n => `(you have ${n})`,
    heartsHow: 'Each wrong quiz answer costs a heart. One comes back every 4 hours, all of them each new day, and every 10 reviews earn one. Reviews are always free.',
    heartEarned: 'Your reviews earned a heart',
    pv_overview: 'Overview', pv_badges: 'Badges', pv_words: 'Words',
    journey: 'Your level journey', lockedLevelsRow: lv => `${lv}: locked. Earn medals to open them.`,
    noMissedYet: 'No missed words yet. Nice!',
    shareScore: 'Share my score',
    shareText: (c, n, p) => `I got ${c} of ${n} right (${p}%) in my Japanese quiz 🐱 Can you beat me?`,
    myWordsEmpty: 'No words of your own yet. Add one below: from class, work or anime.',
    leaveQuiz: 'Leave this quiz? The questions you answered are saved, but the quiz ends.',
    pathTitle: lv => `${lv} is locked`,
    pathSub: (n, from, next) => `Earn ${n} of the 4 ${from} medals to open ${next}.`,
    pathFar: (next, lv) => `Open ${next} first, then its medals open the levels after it, up to ${lv}.`,
    pathCount: (a, b) => `${a} of ${b} medals`,
    pathGot: 'Earned ✓',
    pathCompact: from => `Earn 3 of the 4 ${from} medals (see Progress) to open the next level.`,
    lockedLevel: 'Locked',
    levelsOpenKicker: 'New level!', levelsOpen: lv => `${lv} is open`, levelsOpenSub: 'You earned the medals. Choose the new level in a quiz or in Settings.',
    romajiSetting: 'Rōmaji for N5 words', romajiSettingSub: 'Show the Latin letters under N5 words, options and sentences.',
    answerFailed: "Your answer couldn't be saved. Check your connection and start the quiz again.",

    // levels
    all: 'All', mine: 'Mine', myWord: 'My word',

    // quiz setup
    modes: {
      meaning: ['Meaning', 'See the word, choose the English'],
      reverse: ['Reverse', 'See the English, choose the word'],
      reading: ['Reading', 'See the kanji, choose the hiragana, like the JLPT'],
      cloze:   ['Fill in the blank', 'Choose the missing word in a sentence'],
    },
    type: 'Type', level: 'Level', words: 'Words', allWords: 'All words', onlyMissed: "Only words I've missed",
    topic: 'Topic', anyTopic: 'Any topic',
    toFix: n => `${n} words to fix in this set.`,
    metAll: n => `You've met all ${n} words here. Now the ones you saw longest ago come first.`,
    metSome: (a, b) => `You've met ${a} of ${b} words here. New ones come first, with a word you missed every fifth question.`,
    questions: 'Questions', timePerQ: 'Time per question', noLimit: 'No limit', secs: n => `${n} s`,
    timeoutNote: 'If time runs out, the question counts as wrong.',
    whenWrong: 'When I answer wrong', showAnswer: 'Show me the answer', tryAgain: 'Let me try again',
    tryAgainSub: 'Only your first answer counts toward your score',
    starting: 'Starting…', startQuiz: 'Start quiz',

    // badges, paw points, Nap Days
    badgesTitle: 'Badges', badgesCount: (n, total) => `${n} of ${total}`,
    pawPoints: 'Paw points', napDays: 'Nap Days', spinTip: 'Drag or tap the medal to spin it.', notYet: 'not earned yet', close: 'Close',
    walletHelp: 'Badges give paw points. Spend them to save a streak. You get a Nap Day for every 7 days in a row (up to 2); if you miss a day, it keeps your streak.',
    newBadge: 'New badge!', levelUp: n => `Level ${n}!`, levelN: n => `Level ${n}`, plusPaw: n => `+${n} paw points`,
    nice: 'Nice!', nextBadge: n => `Next (${n} more)`,
    earnedOn: d => `Earned ${d}`, progressOf: (v, g) => `${v} of ${g}`, needsFirst: names => `First earn: ${names}.`,
    napEarnedKicker: 'Nap Day earned!', napEarned: 'Nap Day', napEarnedSub: 'If you miss a day, this keeps your streak safe. You can hold up to 2.',
    napUsedKicker: 'Streak safe', napUsed: 'Nap Day used', napUsedSub: 'You missed yesterday, so a Nap Day kept your streak going.',
    rescuedKicker: 'Streak saved!', rescued: 'Welcome back', rescuedSub: 'Yesterday counts again. Keep it going today!',
    pawChipLabel: n => `${n} paw points`,
    petHint: 'Tap the cat to pet it, or the coin to spin it.', watchAgain: '▶ Watch the cat again', yourBadge: 'Your badge',
    secretFound: 'Secret badge found!', secretMore: 'More secrets are hiding in the app…',
    almostThere: 'Almost there', collections: 'Collections', walletHow: 'How do paw points and Nap Days work?',
    legendReady: (n, g) => `${n} of ${g} badges ready for the Final Trial`,
    rankLabel: 'Your rank', rankNext: (name, n) => `${n} more badges to ${name}`, rankTop: 'The highest rank there is.',
    secretCount: n => `${n} found`, secretHelp: 'You found these by surprise. More are hiding: keep exploring.',
    trialTitle: 'The Final Trial', trialRules: '100 N1 questions in Flash Mode (5 seconds each). Get 95% or more to become a Maneki Legend.',
    trialStart: 'Start the Final Trial', trialLocked: 'Opens once you own every badge above.', trialTried: 'You tried this month. It opens again on the 1st.',
    trialWon: 'You are a Maneki Legend.', trialConfirm: 'One try a month. Ready for 100 N1 questions at 5 seconds each?',
    // streak at risk and rescue
    streakRisk: n => `Study today to keep your ${n}-day streak!`,
    napReady: n => String(n) === '1' ? 'A Nap Day is ready if you miss a day.' : `${n} Nap Days ready if you miss a day.`,
    rescueTitle: n => `Save your ${n}-day streak`,
    rescueMissed: 'You missed yesterday. Today you can win it back:',
    rescueQuizzes: (need, mode, q, pct) => `${need === '1' ? '1 quiz' : `${need} quizzes`} in ${mode}, ${q} questions each, ${pct}% or more.`,
    rescueModes: 'Each in a different quiz type.', rescueReviews: "Then clear today's reviews.",
    rescueProgress: (d, n) => `${d} of ${n} done`, rescueReviewsLeft: n => `Now clear today's reviews (${n} left).`,
    startChallenge: 'Start challenge quiz', nextChallenge: 'Next challenge quiz', finishReviews: 'Clear reviews',
    payPoints: n => `Pay ${n}`, payConfirm: n => `Spend ${n} paw points to save your streak?`,
    youHave: n => `You have ${n} paw points.`, notEnough: (have, cost) => `You have ${have} paw points; paying needs ${cost}.`,
    stepOf: (a, b) => `Step ${a} of ${b}`, next: 'Next', back: 'Back',
    qWhat: 'What do you want to practice?', qLevel: 'Which level?', qWords: 'Which words?', qSession: 'How many, and how fast?',
    lastTime: 'Same as last time', nQuestions: n => `${n} questions`, nWords: n => `${n} words`,
    levelDesc: { all: 'Every level mixed', N5: 'Beginner', N4: 'Elementary', N3: 'Intermediate', N2: 'Upper intermediate', N1: 'Advanced' },

    // quiz question
    of: (a, b) => `${a} of ${b}`, endQuiz: 'End quiz',
    ask: { meaning: 'What does it mean?', reverse: 'Which word is it?', reading: 'How is it read?', cloze: 'Which word fills the blank?' },
    notThat: 'Not that one.', again: 'Try again.',
    timesUp: "Time's up.", continue: 'Continue', answerIs: 'The answer is', right: 'Right.',
    gotItOnTry: n => `Got it on try ${n}.`, stillMiss: 'It still counts as a miss.',
    secondsLeft: n => `${n} seconds left`,

    // quiz end
    ofRight: (c, t, p) => `of ${t} right (${p}%)`,
    cat_proud: 'Nailed it. Smug cat approves.', cat_unsure: 'Hmm… almost.', cat_cry: 'Why is Japanese like this…',
    showAnalysis: 'Show result analysis', hideAnalysis: 'Hide result analysis', wordsMet: 'Words met in this level',
    verdictGood: 'Very good.', verdictOk: 'Not bad. Keep going.', verdictBad: 'These need more practice.',
    avgPace: s => `${s} s per question on average`, ranOut: n => `${n} ran out of time`,
    metEvery: n => `You've met every word in this set (${n}).`,
    metOf: (a, b, c) => `${a} of ${b} words met. ${c} to go.`,
    timeChart: 'Time per question', tapBar: 'Tap a bar to see that question below.',
    sameAgain: 'Same quiz again', changeSettings: 'Change settings',
    review: 'Review', mistakes: n => `Mistakes (${n})`, allN: n => `All (${n})`,
    noMistakes: 'No mistakes. Every answer was right.',
    missedComeBack: 'Words you missed come up more often in your next quizzes.',
    rightL: 'Right', wrongL: 'Wrong', outOfTime: 'Out of time',
    correctAnswer: 'correct answer', yourAnswer: 'your answer', correctYours: 'correct answer, your answer',
    limitS: n => `limit ${n}s`,
    avgTime: 'Avg time', sUnit: ' s', wordsMetShort: 'Words met',
    youPicked: 'You picked', noAnswer: 'No answer',

    // review
    grades: ['Again', 'Hard', 'Good', 'Easy'],
    nextToday: 'today', nextTomorrow: 'tomorrow', nextDays: n => `${n} days`, nextMonths: n => `${n} mo`, nextYears: n => `${n} yr`,
    loadingCards: 'Loading your cards…', cardsFailed: e => `Couldn't load your cards: ${e}`, retry: 'Try again',
    allDone: (n, a) => `That's everything for today: ${enPlural(n, 'answer')}${a ? `, ${a} to look at again` : ''}.`,
    nothingDue: 'Nothing is due right now.',
    moreToday: 'New words arrive tomorrow. For more today, raise "New words per day" in Settings or take a quiz.',
    backHome: 'Back to home', newWord: 'New word', reviewL: 'Review', left: n => `${n} left`,
    sayIt: 'Say the reading and meaning, then tap the card.', showAnswerBtn: 'Show answer',

    // words
    searchPh: '財布, さいふ, saifu or wallet', searchLabel: 'Search words',
    wordCount: n => `${n} ${n === 1 ? 'word' : 'words'}. Tap one for its example.`,
    wordsFailed: e => `Couldn't load words: ${e}`,
    noMyWords: 'No words of your own yet. Add them in Settings, or send /add to the bot.',
    noMatch: 'No word matches that. Try the reading in hiragana or the English meaning.',
    showMore: n => `Show more (${n} left)`,
    inReviews: 'In your reviews', addToReviews: 'Add to reviews',

    // stats
    dayStreak: 'day streak', bestStreak: 'best streak', answers: 'answers', correct: 'correct',
    examIsToday: 'Your JLPT is today. 頑張って!', examIsIn: (n, d) => `Your JLPT is in ${enPlural(n, 'day')} (${d}).`,
    lastWeeks: n => `Last ${n} weeks`, calNote: 'Each square is a day. Darker means more answers.',
    byLevel: 'Words by level', knownOf: (k, l, t) => `${k} known, ${l} learning, of ${t}`,
    knownNote: 'A word counts as known once its next review is three weeks or more away.',
    missMost: 'Words you miss most', quizMe: 'Quiz me on these',
    thisWeek: 'This week', youMark: ' (you)', nAnswers: n => enPlural(n, 'answer'),
    nobody: 'Nobody has joined the ranking yet.',
    hiddenRank: "You're hidden from the ranking. Add a display name in Settings to join.",
    resetBtn: 'Reset my progress', resetConfirm: "Delete all your progress: reviews, streak and stats? This can't be undone.",
    statsFailed: e => `Couldn't load your progress: ${e}`,

    // settings
    study: 'Study', myLevel: 'My level', myLevelSub: 'New words come from this level',
    perDay: 'New words per day', examDate: 'JLPT date',
    ranking: 'Weekly ranking', displayName: 'Display name', hidden: 'Hidden',
    rankingNote: 'Leave it empty to stay out of the ranking.',
    saving: 'Saving…', saved: 'Saved', save: 'Save settings',
    myWords: 'My words', word: 'Word', reading: 'Reading', meaning: 'Meaning',
    meaningPh: "can't handle hot food", addWord: 'Add word',
    myWordsNote: 'Words from class, work or anime. They go straight into your reviews.',
    del: 'Delete', delConfirm: w => `Delete ${w}?`,
    settingsFailed: e => `Couldn't load your settings: ${e}`,
    langNote: 'Meanings, sentences and all the menus switch to this language. The bot follows too.',
  },

  fa: {
    loading: 'در حال بارگذاری…',
    home: 'خانه',
    titles: { review: 'مرور', quiz: 'آزمونک', words: 'فهرست واژه‌ها', stats: 'پیشرفت', settings: 'تنظیمات' },
    crashed: 'مشکلی پیش آمد.', reload: 'بارگذاری دوباره',
    noConnection: 'اتصال برقرار نیست. اینترنت را بررسی کنید و دوباره امتحان کنید.',

    greet: ['こんばんは', 'おはよう', 'こんにちは'],
    loadingDay: 'در حال آماده کردن برنامه امروز…',
    openFromTelegram: 'برای دیدن واژه‌هایتان، این برنامه را از ربات در تلگرام باز کنید.',
    loadFailed: e => `واژه‌ها بارگذاری نشدند: ${e}`,
    todayTodo: (due, nw) => [due && `${due} مرور`, nw && `${nw} واژه تازه`].filter(Boolean).join(' و ') + ' برای امروز.',
    doneToday: n => `کار امروز تمام شد: ${n} پاسخ. واژه‌های تازه فردا می‌آیند.`,
    nothingToReview: 'فعلاً چیزی برای مرور نیست.',
    streakLine: (n, today) => `${n} روز پشت سر هم${today ? '' : '؛ امروز هم بخوانید تا قطع نشود'}`,
    examToday: 'آزمون JLPT امروز است. 頑張って!',
    examIn: n => `${n} روز تا آزمون JLPT`,
    startReviewing: 'شروع مرور', allCaughtUp: 'همه را مرور کرده‌اید',
    practice: 'تمرین', you: 'شما',
    quizSub: 'معنی، خوانش و جای خالی',
    wordsSub: 'همه ۹٬۲۰۵ واژه، بر اساس سطح و موضوع',
    statsSub: 'روزهای پیاپی، تقویم و رتبه‌بندی این هفته',
    settingsSub: 'زبان، سطح، واژه تازه در روز، واژه‌های من',
    language: 'زبان',
    buddyGo: 'بیا درس بخوانیم!', buddyDone: 'امروز عالی بودی!', buddyRest: 'خبری نیست. وقت چرت است…', buddyOops: 'هوم…',
    streakChip: n => `${n} روز پیاپی`, streakStart: 'زنجیره را از امروز شروع کنید',
    takeQuiz: 'به‌جایش آزمونک بدهید', switchLang: 'English',
    musicOn: 'روشن کردن موسیقی', musicOff: 'خاموش کردن موسیقی',
    heartsLeft: (h, m) => `${h} از ${m} قلب`, hm: (h, m) => `${h} ساعت و ${m} دقیقه`, mins: m => `${m} دقیقه`,
    heartsFull: 'قلب‌ها پر است', nextHeartIn: w => `قلب بعدی تا ${w} دیگر`,
    outOfHearts: 'قلب تمام شد', outOfHeartsEnded: 'قلب تمام شد: آزمونک همین‌جا ایستاد',
    reviewForHearts: 'با مرور کارت‌ها قلب بگیرید', refillFor: n => `پر کردن همه با ${n} 🐾`, youHavePaw: n => `(شما ${n} دارید)`,
    heartsHow: 'هر پاسخ نادرست در آزمونک یک قلب کم می‌کند. هر ۴ ساعت یکی برمی‌گردد، هر روز تازه همه برمی‌گردند، و هر ۱۰ مرور یک قلب می‌دهد. مرور همیشه رایگان است.',
    heartEarned: 'مرورهایتان یک قلب آورد',
    pv_overview: 'خلاصه', pv_badges: 'مدال‌ها', pv_words: 'واژه‌ها',
    journey: 'مسیر سطح‌های شما', lockedLevelsRow: lv => `${lv}: قفل. با گرفتن مدال باز می‌شوند.`,
    noMissedYet: 'هنوز واژه اشتباهی ندارید. آفرین!',
    shareScore: 'اشتراک امتیازم',
    shareText: (c, n, p) => `در آزمونک ژاپنی ${c} از ${n} را درست جواب دادم (${p}٪) 🐱 تو می‌توانی بهتر بزنی؟`,
    myWordsEmpty: 'هنوز واژهٔ خودتان را اضافه نکرده‌اید. پایین یکی اضافه کنید: از کلاس، کار یا انیمه.',
    leaveQuiz: 'از این آزمونک خارج می‌شوید؟ پاسخ‌هایتان ذخیره شده‌اند، ولی آزمونک تمام می‌شود.',
    pathTitle: lv => `${lv} قفل است`,
    pathSub: (n, from, next) => `${n} تا از ۴ مدال ${from} را بگیرید تا ${next} باز شود.`,
    pathFar: (next, lv) => `اول ${next} را باز کنید؛ بعد مدال‌های آن سطح‌های بعدی را تا ${lv} باز می‌کنند.`,
    pathCount: (a, b) => `${a} از ${b} مدال`,
    pathGot: 'گرفتید ✓',
    pathCompact: from => `۳ تا از ۴ مدال ${from} را بگیرید (در بخش پیشرفت) تا سطح بعدی باز شود.`,
    lockedLevel: 'قفل',
    levelsOpenKicker: 'سطح تازه!', levelsOpen: lv => `${lv} باز شد`, levelsOpenSub: 'مدال‌ها را گرفتید. سطح تازه را در آزمونک یا تنظیمات انتخاب کنید.',
    romajiSetting: 'روماجی برای واژه‌های N5', romajiSettingSub: 'حروف لاتین را زیر واژه‌ها، گزینه‌ها و جمله‌های N5 نشان بده.',
    answerFailed: 'پاسخ شما ذخیره نشد. اتصال اینترنت را بررسی کنید و آزمونک را دوباره شروع کنید.',

    all: 'همه', mine: 'مال من', myWord: 'واژه من',

    modes: {
      meaning: ['معنی', 'واژه را ببینید، معنی فارسی را انتخاب کنید'],
      reverse: ['برعکس', 'معنی فارسی را ببینید، واژه ژاپنی را انتخاب کنید'],
      reading: ['خوانش', 'کانجی را ببینید، هیراگانا را انتخاب کنید، مثل JLPT'],
      cloze:   ['جای خالی', 'واژه جاافتاده در جمله را انتخاب کنید'],
    },
    type: 'نوع', level: 'سطح', words: 'واژه‌ها', allWords: 'همه واژه‌ها', onlyMissed: 'فقط واژه‌هایی که اشتباه زده‌ام',
    topic: 'موضوع', anyTopic: 'همه موضوع‌ها',
    toFix: n => `${n} واژه در این مجموعه باید درست شود.`,
    metAll: n => `همه ${n} واژه این‌جا را دیده‌اید. حالا آن‌هایی که زودتر دیده‌اید اول می‌آیند.`,
    metSome: (a, b) => `${a} واژه از ${b} واژه این‌جا را دیده‌اید. واژه‌های تازه اول می‌آیند و هر پنج سؤال یک بار، واژه‌ای که اشتباه زده‌اید.`,
    questions: 'تعداد سؤال', timePerQ: 'زمان هر سؤال', noLimit: 'نامحدود', secs: n => `${n} ثانیه`,
    timeoutNote: 'اگر زمان تمام شود، سؤال غلط حساب می‌شود.',
    whenWrong: 'وقتی اشتباه جواب می‌دهم', showAnswer: 'جواب را نشانم بده', tryAgain: 'بگذار دوباره امتحان کنم',
    tryAgainSub: 'فقط جواب اول در امتیاز حساب می‌شود',
    starting: 'در حال شروع…', startQuiz: 'شروع آزمونک',

    badgesTitle: 'نشان‌ها', badgesCount: (n, total) => `${n} از ${total}`,
    pawPoints: 'امتیاز پنجه', napDays: 'روز چرت', spinTip: 'نشان را بکشید یا لمس کنید تا بچرخد.', notYet: 'هنوز نگرفته‌اید', close: 'بستن',
    walletHelp: 'نشان‌ها امتیاز پنجه می‌دهند؛ با آن می‌توانید روزهای پیاپی را نجات دهید. برای هر ۷ روز پیاپی یک «روز چرت» می‌گیرید (حداکثر ۲)؛ اگر روزی نخوانید، روزهای پیاپی را نگه می‌دارد.',
    newBadge: 'نشان تازه!', levelUp: n => `سطح ${n}!`, levelN: n => `سطح ${n}`, plusPaw: n => `${n} امتیاز پنجه گرفتید`,
    nice: 'عالی!', nextBadge: n => `بعدی (${n} تای دیگر)`,
    earnedOn: d => `گرفته‌شده در ${d}`, progressOf: (v, g) => `${v} از ${g}`, needsFirst: names => `اول این را بگیرید: ${names}.`,
    napEarnedKicker: 'روز چرت گرفتید!', napEarned: 'روز چرت', napEarnedSub: 'اگر روزی نخوانید، این روزهای پیاپی‌تان را نگه می‌دارد. حداکثر ۲ تا می‌توانید داشته باشید.',
    napUsedKicker: 'روزهای پیاپی امن است', napUsed: 'روز چرت استفاده شد', napUsedSub: 'دیروز نخواندید، پس یک روز چرت روزهای پیاپی‌تان را نگه داشت.',
    rescuedKicker: 'نجات پیدا کرد!', rescued: 'خوش برگشتید', rescuedSub: 'دیروز دوباره حساب می‌شود. امروز هم ادامه دهید!',
    pawChipLabel: n => `${n} امتیاز پنجه`,
    petHint: 'گربه را لمس کنید تا نوازشش کنید، یا سکه را تا بچرخد.', watchAgain: '▶ دوباره گربه را ببین', yourBadge: 'نشان شما',
    secretFound: 'یک نشان مخفی پیدا کردید!', secretMore: 'نشان‌های مخفی دیگری هم در برنامه پنهان‌اند…',
    almostThere: 'نزدیک به گرفتن', collections: 'مجموعه‌ها', walletHow: 'امتیاز پنجه و روز چرت چطور کار می‌کنند؟',
    legendReady: (n, g) => `${n} از ${g} نشان برای آزمون نهایی آماده است`,
    rankLabel: 'رتبهٔ شما', rankNext: (name, n) => `${n} نشان دیگر تا ${name}`, rankTop: 'بالاترین رتبه.',
    secretCount: n => `${n} پیدا شده`, secretHelp: 'این‌ها را غافلگیرانه پیدا کردید. باز هم پنهان هست؛ بگردید.',
    trialTitle: 'آزمون نهایی', trialRules: '۱۰۰ سؤال N1 در حالت برق (هر کدام ۵ ثانیه). با ۹۵٪ یا بیشتر، افسانهٔ مانکی می‌شوید.',
    trialStart: 'شروع آزمون نهایی', trialLocked: 'وقتی همهٔ نشان‌های بالا را داشته باشید باز می‌شود.', trialTried: 'این ماه امتحان کرده‌اید. اول ماه بعد دوباره باز می‌شود.',
    trialWon: 'شما افسانهٔ مانکی هستید.', trialConfirm: 'ماهی یک بار. آماده‌اید برای ۱۰۰ سؤال N1، هر کدام ۵ ثانیه؟',
    streakRisk: n => `امروز بخوانید تا ${n} روز پیاپی‌تان قطع نشود!`,
    napReady: n => `${n} روز چرت آماده است، اگر روزی نخوانید.`,
    rescueTitle: n => `${n} روز پیاپی‌تان را نجات دهید`,
    rescueMissed: 'دیروز نخواندید. امروز می‌توانید برش گردانید:',
    rescueQuizzes: (need, mode, q, pct) => `${need} آزمونک در ${mode}، هر کدام ${q} سؤال، ${pct}٪ یا بیشتر.`,
    rescueModes: 'هر کدام از یک نوع متفاوت.', rescueReviews: 'بعد مرورهای امروز را تمام کنید.',
    rescueProgress: (d, n) => `${d} از ${n} انجام شد`, rescueReviewsLeft: n => `حالا مرورهای امروز را تمام کنید (${n} مانده).`,
    startChallenge: 'شروع آزمونک چالش', nextChallenge: 'آزمونک چالش بعدی', finishReviews: 'تمام کردن مرورها',
    payPoints: n => `پرداخت ${n}`, payConfirm: n => `${n} امتیاز پنجه بدهید تا روزهای پیاپی نجات پیدا کند؟`,
    youHave: n => `${n} امتیاز پنجه دارید.`, notEnough: (have, cost) => `${have} امتیاز پنجه دارید؛ برای پرداخت ${cost} لازم است.`,
    stepOf: (a, b) => `مرحله ${a} از ${b}`, next: 'بعدی', back: 'قبلی',
    qWhat: 'چه چیزی را تمرین کنیم؟', qLevel: 'کدام سطح؟', qWords: 'کدام واژه‌ها؟', qSession: 'چند سؤال و با چه سرعتی؟',
    lastTime: 'مثل دفعه قبل', nQuestions: n => `${n} سؤال`, nWords: n => `${n} واژه`,
    levelDesc: { all: 'همه سطح‌ها با هم', N5: 'مبتدی', N4: 'پایه', N3: 'متوسط', N2: 'بالاتر از متوسط', N1: 'پیشرفته' },

    of: (a, b) => `${a} از ${b}`, endQuiz: 'پایان آزمونک',
    ask: { meaning: 'معنی آن چیست؟', reverse: 'کدام واژه است؟', reading: 'چطور خوانده می‌شود؟', cloze: 'کدام واژه جای خالی را پر می‌کند؟' },
    notThat: 'این نیست.', again: 'دوباره امتحان کنید.',
    timesUp: 'وقت تمام شد.', continue: 'ادامه', answerIs: 'جواب:', right: 'درست است.',
    gotItOnTry: n => `در بار ${n} درست زدید.`, stillMiss: 'باز هم اشتباه حساب می‌شود.',
    secondsLeft: n => `${n} ثانیه مانده`,

    ofRight: (c, t, p) => `از ${t} درست (${p}٪)`,
    cat_proud: 'عالی بود! گربه راضی است.', cat_unsure: 'هوم… نزدیک بود.', cat_cry: 'چرا ژاپنی این‌قدر سخت است…',
    showAnalysis: 'نمایش تحلیل نتیجه', hideAnalysis: 'بستن تحلیل نتیجه', wordsMet: 'واژه‌های دیده‌شده در این سطح',
    verdictGood: 'خیلی خوب.', verdictOk: 'بد نیست. ادامه بدهید.', verdictBad: 'این‌ها تمرین بیشتری لازم دارند.',
    avgPace: s => `به‌طور میانگین ${s} ثانیه برای هر سؤال`, ranOut: n => `${n} سؤال وقتش تمام شد`,
    metEvery: n => `همه واژه‌های این مجموعه را دیده‌اید (${n}).`,
    metOf: (a, b, c) => `${a} از ${b} واژه دیده شده. ${c} واژه مانده.`,
    timeChart: 'زمان هر سؤال', tapBar: 'روی یک ستون بزنید تا آن سؤال را پایین ببینید.',
    sameAgain: 'همین آزمونک دوباره', changeSettings: 'تغییر تنظیمات',
    review: 'مرور پاسخ‌ها', mistakes: n => `اشتباه‌ها (${n})`, allN: n => `همه (${n})`,
    noMistakes: 'بدون اشتباه. همه جواب‌ها درست بود.',
    missedComeBack: 'واژه‌هایی که اشتباه زدید در آزمونک‌های بعدی بیشتر می‌آیند.',
    rightL: 'درست', wrongL: 'غلط', outOfTime: 'وقت تمام شد',
    correctAnswer: 'جواب درست', yourAnswer: 'جواب شما', correctYours: 'جواب درست، جواب شما',
    limitS: n => `حد ${n} ثانیه`,
    avgTime: 'میانگین زمان', sUnit: ' ث', wordsMetShort: 'واژه‌های دیده‌شده',
    youPicked: 'انتخاب شما', noAnswer: 'بی‌جواب',

    grades: ['دوباره', 'سخت', 'خوب', 'آسان'],
    nextToday: 'امروز', nextTomorrow: 'فردا', nextDays: n => `${n} روز`, nextMonths: n => `${n} ماه`, nextYears: n => `${n} سال`,
    loadingCards: 'در حال بارگذاری کارت‌ها…', cardsFailed: e => `کارت‌ها بارگذاری نشدند: ${e}`, retry: 'دوباره امتحان کنید',
    allDone: (n, a) => `کار امروز تمام شد: ${n} پاسخ${a ? `، ${a} واژه برای نگاه دوباره` : ''}.`,
    nothingDue: 'فعلاً چیزی برای مرور نیست.',
    moreToday: 'واژه‌های تازه فردا می‌آیند. اگر امروز بیشتر می‌خواهید، «واژه تازه در روز» را در تنظیمات بیشتر کنید یا آزمونک بدهید.',
    backHome: 'برگشت به خانه', newWord: 'واژه تازه', reviewL: 'مرور', left: n => `${n} مانده`,
    sayIt: 'خوانش و معنی را بگویید، بعد روی کارت بزنید.', showAnswerBtn: 'نشان دادن جواب',

    searchPh: '財布، さいふ، saifu یا کیف پول', searchLabel: 'جستجوی واژه',
    wordCount: n => `${n} واژه. برای دیدن مثال روی یکی بزنید.`,
    wordsFailed: e => `واژه‌ها بارگذاری نشدند: ${e}`,
    noMyWords: 'هنوز واژه‌ای از خودتان ندارید. در تنظیمات اضافه کنید یا به ربات /add بفرستید.',
    noMatch: 'واژه‌ای پیدا نشد. خوانش را با هیراگانا یا معنی را به فارسی بنویسید.',
    showMore: n => `نمایش بیشتر (${n} مانده)`,
    inReviews: 'در مرورهای شما', addToReviews: 'افزودن به مرور',

    dayStreak: 'روز پیاپی', bestStreak: 'بهترین رکورد', answers: 'پاسخ', correct: 'درست',
    examIsToday: 'آزمون JLPT شما امروز است. 頑張って!', examIsIn: (n, d) => `${n} روز تا آزمون JLPT شما (${d}).`,
    lastWeeks: n => `${n} هفته گذشته`, calNote: 'هر مربع یک روز است. پررنگ‌تر یعنی پاسخ بیشتر.',
    byLevel: 'واژه‌ها بر اساس سطح', knownOf: (k, l, t) => `${k} بلدم، ${l} در حال یادگیری، از ${t}`,
    knownNote: 'واژه وقتی «بلدم» حساب می‌شود که مرور بعدی‌اش سه هفته یا بیشتر بعد باشد.',
    missMost: 'واژه‌هایی که بیشتر اشتباه می‌زنید', quizMe: 'از همین‌ها آزمونک بگیر',
    thisWeek: 'این هفته', youMark: ' (شما)', nAnswers: n => `${n} پاسخ`,
    nobody: 'هنوز کسی در رتبه‌بندی نیست.',
    hiddenRank: 'شما در رتبه‌بندی پنهان هستید. برای شرکت، در تنظیمات یک نام نمایشی بگذارید.',
    resetBtn: 'پاک کردن پیشرفت من', resetConfirm: 'همه پیشرفت شما (مرورها، روزهای پیاپی و آمار) پاک شود؟ این کار برگشت‌پذیر نیست.',
    statsFailed: e => `پیشرفت شما بارگذاری نشد: ${e}`,

    study: 'مطالعه', myLevel: 'سطح من', myLevelSub: 'واژه‌های تازه از این سطح می‌آیند',
    perDay: 'واژه تازه در روز', examDate: 'تاریخ آزمون JLPT',
    ranking: 'رتبه‌بندی هفتگی', displayName: 'نام نمایشی', hidden: 'پنهان',
    rankingNote: 'اگر خالی بگذارید، در رتبه‌بندی نمی‌آیید.',
    saving: 'در حال ذخیره…', saved: 'ذخیره شد', save: 'ذخیره تنظیمات',
    myWords: 'واژه‌های من', word: 'واژه', reading: 'خوانش', meaning: 'معنی',
    meaningPh: 'غذای داغ نمی‌تواند بخورد', addWord: 'افزودن واژه',
    myWordsNote: 'واژه‌هایی از کلاس، کار یا انیمه. مستقیم به مرورهای شما اضافه می‌شوند.',
    del: 'حذف', delConfirm: w => `${w} حذف شود؟`,
    settingsFailed: e => `تنظیمات بارگذاری نشد: ${e}`,
    langNote: 'معنی‌ها، جمله‌ها و همه منوها به این زبان می‌شوند. ربات هم همین‌طور.',
  },
}

// Server messages, for the Persian interface
const SERVER_FA = {
  'No missed words yet. Nice!': 'هنوز واژه اشتباهی ندارید. آفرین!',
  'This level is locked. Earn 3 medals of the level before it to open it.': 'این سطح قفل است. ۳ مدال سطح قبلی را بگیرید تا باز شود.',
  'No hearts left. Review your cards to earn one, wait for the next heart, or refill with paw points.': 'قلبی نمانده. با مرور کارت‌ها قلب بگیرید، منتظر قلب بعدی بمانید یا با امتیاز پنجه پرش کنید.',
  'No words found for this selection.': 'برای این انتخاب واژه‌ای پیدا نشد.',
  'No fill-in-the-blank sentences for this selection yet.': 'برای این انتخاب هنوز جمله جای خالی نیست.',
  'No active quiz. Start a new one.': 'آزمونک فعالی نیست. یکی تازه شروع کنید.',
  'Open this app from Telegram.': 'این برنامه را از تلگرام باز کنید.',
  'No connection. Check your internet and try again.': STR.fa.noConnection,
}

export const LangContext = createContext({ lang: 'en', setLang: () => {} })

export function useT() {
  const { lang, setLang } = useContext(LangContext)
  const S = STR[lang] || STR.en
  const fmt = lang === 'fa' ? new Intl.NumberFormat('fa-IR') : new Intl.NumberFormat('en-US')
  const num = n => (typeof n === 'number' ? fmt.format(n) : n)
  // t('key', …args): numbers in args are formatted for the language
  const t = (key, ...args) => {
    const v = key.split('.').reduce((o, k) => o?.[k], S)
    return typeof v === 'function' ? v(...args.map(num)) : v ?? key
  }
  const serverMsg = m => (lang === 'fa' && SERVER_FA[m]) || m
  return { t, lang, setLang, num, serverMsg, fa: lang === 'fa' }
}

// Meaning and example translation of a word in the chosen language
export function meaningOf(w, lang) { return lang === 'fa' ? (w.persian || w.english) : w.english }
export function exampleOf(w, lang) { return lang === 'fa' ? (w.example_fa || w.example_en) : w.example_en }

// Puts the page in the language's direction and font
export function useDocumentLang(lang) {
  useEffect(() => {
    const root = document.documentElement
    root.lang = lang
    root.dir = lang === 'fa' ? 'rtl' : 'ltr'
  }, [lang])
}
