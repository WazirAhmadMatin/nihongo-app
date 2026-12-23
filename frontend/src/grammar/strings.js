// Words of the grammar section, in English and Persian.
export const GS = {
  en: {
    title: 'Grammar', loading: 'Loading…', close: 'Close', back: 'Back',
    lede: 'Short lessons: a few points, clear examples, then a quick check.',
    progress: (a, b) => `${a} of ${b} lessons`,
    start: 'Start', go: 'Next lesson', allDone: 'All lessons done', allDoneSub: 'Your grammar comes back in the reviews.',
    lesson: n => `Lesson ${n}`, points: n => `${n} points`, best: n => `best ${n}%`, extra: 'Extra grammar',
    lockedLevel: lv => `These lessons open with ${lv}.`,
    startLesson: 'Start the lesson', check: 'Quick check', next: 'Next', toQuiz: "I'm ready: check me", backHome: 'All lessons', backToday: 'Back to Today',
    form: 'How to build it', note: 'Good to know', examples: 'Examples', compare: 'Compare with', from: t => `From the lesson “${t}”`,
    fill: 'Which one fits?', right: 'Right!', wrong: 'Not quite.', again: 'One more try', comesBack: 'This one comes back at the end.',
    leave: 'Leave the lesson? This lesson will start over next time.',
    done: 'Lesson done!', score: (a, b) => `${a} of ${b} right the first time`,
    toDeck: 'These points are in your reviews now. The first one comes tomorrow.', nextLesson: 'Next lesson',
    saveFailed: "Couldn't save your result.", retry: 'Try again',
    // Lessons with practice (Play.jsx)
    tapToAdd: 'Tap it and see what changes', tapAgain: 'Tap it again to compare', nextWord: 'Next word', seeForms: 'See its forms',
    tapMeaning: 'Tap what you want to say', whatIsWrong: 'Learners often write this. Can you see what is wrong?', fixIt: 'Fix it',
    guessFirst: 'What does it say? Guess first', showMeaning: 'Show the meaning', nextSentence: 'Next sentence', prevSentence: 'Previous sentence',
    whatDoesItMean: x => `What does ${x} mean?`,
    lookAgain: 'Not that one. Try again!', checkYourself: 'Check yourself', nextQuestion: 'Next question', theRule: 'The rule', moreAbout: 'More about this grammar',
    allForms: 'Its forms', commonMistake: 'A common mistake', yourLine: 'Your sentence', tapTiles: 'Tap the words in the right order',
    checkLine: 'Check', soClose: 'So close!', takeItOut: 'Tap it to take it out.', tooShort: 'Something is still missing.', otherOrder: 'The words are right. Try another order.',
    perfect: 'Perfect!', buildIt: 'Build the sentence', seeExamples: 'See examples', ours: 'Our own sentence',
    realFrom: 'Most sentences are by Japanese speakers on Tatoeba (CC BY 2.0 FR). Tap a name to open its source.', nextPoint: 'Next point', finishLesson: 'Finish the lesson',
    leavePlayed: 'Leave the lesson? You can go on from this point next time.',
    // Rule, examples, quick check (Page.jsx)
    hear: 'Listen', hearAll: 'Listen to the sentences', pause: 'Pause', whatSays: 'What does this mean?', putItIn: 'Tap it, or drag it into the sentence', tapWords: 'Tap a word to see what it means',
    // The letter (Letter.jsx)
    letterIs: 'Yuki lives in Japan and wrote you a letter. Each part is a lesson: finish it, and its missing words appear.', letterDone: 'You can read the whole letter!',
    startNo: n => `Start lesson ${n}`, againNo: n => `Do lesson ${n} again`, upNext: 'Next', isDone: 'Done', gap: 'grammar to learn',
    state: { new: 'New', learning: 'In your reviews', known: 'You know it' },
  },
  fa: {
    title: 'دستور زبان', loading: 'در حال بارگذاری…', close: 'بستن', back: 'بازگشت',
    lede: 'درس‌های کوتاه: چند نکته، مثال‌های روشن و بعد یک تمرین سریع.',
    progress: (a, b) => `${a} از ${b} درس`,
    start: 'شروع', go: 'درس بعدی', allDone: 'همهٔ درس‌ها تمام شد', allDoneSub: 'نکته‌های دستوری در مرورها برمی‌گردند.',
    lesson: n => `درس ${n}`, points: n => `${n} نکته`, best: n => `بهترین نتیجه ${n}٪`, extra: 'دستور زبان تکمیلی',
    lockedLevel: lv => `این درس‌ها همراه با سطح \u2068${lv}\u2069 باز می‌شوند.`,
    startLesson: 'شروع درس', check: 'تمرین سریع', next: 'بعدی', toQuiz: 'آماده‌ام، از من بپرسید', backHome: 'همهٔ درس‌ها', backToday: 'برگشت به صفحهٔ امروز',
    form: 'طرز ساخت', note: 'خوب است بدانید', examples: 'مثال‌ها', compare: 'مقایسه کنید با', from: t => `از درسِ «${t}»`,
    fill: 'کدام گزینه در جای خالی می‌نشیند؟', right: 'درست است!', wrong: 'درست نیست.', again: 'یک بار دیگر', comesBack: 'این سؤال در پایان دوباره می‌آید.',
    leave: 'از درس خارج می‌شوید؟ دفعهٔ بعد این درس از اول شروع می‌شود.',
    done: 'درس تمام شد!', score: (a, b) => `بار اول به ${a} سؤال از ${b} سؤال درست جواب دادید`,
    toDeck: 'این نکته‌ها به مرورهای شما اضافه شدند. اولین مرور فرداست.', nextLesson: 'درس بعدی',
    saveFailed: 'نتیجه ذخیره نشد.', retry: 'دوباره امتحان کنید',
    // Lessons with practice (Play.jsx)
    tapToAdd: 'روی آن بزنید و ببینید چه چیزی عوض می‌شود', tapAgain: 'برای مقایسه دوباره بزنید', nextWord: 'کلمهٔ بعدی', seeForms: 'شکل‌هایش را ببینید',
    tapMeaning: 'روی چیزی که می‌خواهید بگویید بزنید', whatIsWrong: 'زبان‌آموزها خیلی وقت‌ها این‌طور می‌نویسند. به نظرتان کجایش اشتباه است؟', fixIt: 'درستش کنید',
    guessFirst: 'یعنی چه؟ اول حدس بزنید', showMeaning: 'معنی را ببینید', nextSentence: 'جملهٔ بعدی', prevSentence: 'جملهٔ قبلی',
    whatDoesItMean: x => `${x} یعنی چه؟`,
    lookAgain: 'این نیست. دوباره امتحان کنید!', checkYourself: 'خودتان را بسنجید', nextQuestion: 'سؤال بعدی', theRule: 'قاعده', moreAbout: 'بیشتر دربارهٔ این نکته',
    allForms: 'شکل‌های مختلف', commonMistake: 'یک اشتباه رایج', yourLine: 'جملهٔ شما', tapTiles: 'به ترتیب درست روی کلمه‌ها بزنید',
    checkLine: 'بررسی', soClose: 'خیلی نزدیک بود!', takeItOut: 'روی آن بزنید تا برداشته شود.', tooShort: 'هنوز چیزی کم است.', otherOrder: 'کلمه‌ها درست‌اند. ترتیب دیگری را امتحان کنید.',
    perfect: 'عالی بود!', buildIt: 'جمله را بسازید', seeExamples: 'مثال‌ها را ببینید', ours: 'جملهٔ خودمان',
    realFrom: 'بیشتر این جمله‌ها را ژاپنی‌زبان‌ها در سایت \u2068Tatoeba\u2069 نوشته‌اند (\u2068CC BY 2.0 FR\u2069). ترجمهٔ فارسی از ماست. برای دیدن هر منبع، روی نامش بزنید.', nextPoint: 'نکتهٔ بعدی', finishLesson: 'پایان درس',
    leavePlayed: 'از درس خارج می‌شوید؟ دفعهٔ بعد از همین نکته ادامه می‌دهید.',
    // Rule, examples, quick check (Page.jsx)
    hear: 'گوش کنید', hearAll: 'به جمله‌ها گوش کنید', pause: 'مکث', whatSays: 'این جمله یعنی چه؟', putItIn: 'روی آن بزنید یا آن را به داخل جمله بکشید', tapWords: 'روی هر کلمه بزنید تا معنی‌اش را ببینید',
    // The letter (Letter.jsx)
    letterIs: 'یوکی در ژاپن زندگی می‌کند و برای شما نامه‌ای نوشته است. هر بخش نامه یک درس است؛ درس را که تمام کنید، کلمه‌های جاافتادهٔ آن بخش ظاهر می‌شوند.', letterDone: 'حالا می‌توانید همهٔ نامه را بخوانید!',
    startNo: n => `شروع درس ${n}`, againNo: n => `تکرار درس ${n}`, upNext: 'بعدی', isDone: 'تمام شده', gap: 'نکتهٔ دستوری که هنوز یاد نگرفته‌اید',
    state: { new: 'تازه', learning: 'در مرورهای شما', known: 'بلدید' },
  },
}

// A point's or lesson's text in the reader's language
export const meaning = (p, lang) => (lang === 'fa' ? p.meaning_fa : p.meaning_en)
export const patternOf = (p, lang) => (lang === 'fa' ? p.pattern_fa : p.pattern)
export const titleOf = (L, lang) => (lang === 'fa' ? L.title_fa : L.title_en)
