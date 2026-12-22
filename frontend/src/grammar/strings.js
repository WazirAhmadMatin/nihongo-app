// Words of the grammar section, in English and Persian.
export const GS = {
  en: {
    title: 'Grammar', loading: 'Loading…', close: 'Close', back: 'Back',
    lede: 'Short lessons: a few points, clear examples, then a quick check.',
    progress: (a, b) => `${a} of ${b} lessons`,
    start: 'Start', go: 'Next lesson', allDone: 'All lessons done', allDoneSub: 'Your grammar comes back in the reviews.',
    lesson: n => `Lesson ${n}`, points: n => `${n} points`, best: n => `best ${n}%`,
    lockedLevel: lv => `These lessons open with ${lv}.`,
    startLesson: 'Start the lesson', check: 'Quick check', next: 'Next', toQuiz: "I'm ready: check me", backHome: 'All lessons', backToday: 'Back to Today',
    form: 'How to build it', note: 'Good to know', examples: 'Examples', compare: 'Compare with', from: t => `From the lesson “${t}”`,
    fill: 'Which one fits?', right: 'Right!', wrong: 'Not quite.', again: 'One more try', comesBack: 'This one comes back at the end.',
    leave: 'Leave the lesson? This lesson will start over next time.',
    done: 'Lesson done!', score: (a, b) => `${a} of ${b} right the first time`,
    toDeck: 'These points are in your reviews now. The first one comes tomorrow.', nextLesson: 'Next lesson', paw: n => `+${n} paw points`,
    saveFailed: "Couldn't save your result.", retry: 'Try again',
    story: 'Story',
    // Played lessons (Play.jsx, Manga.jsx)
    tapBubble: 'Tap a line to see what it means.', emptyBubble: 'The missing line', 
    lookWhatChanges: 'Look what changes', noExplanation: 'No explanation yet. Can you work it out?', whatDoesItMean: x => `What does ${x} mean?`,
    youGotIt: 'You worked it out!', lookAgain: 'Not that one. Look again!', seeRule: 'See the rule', theRule: 'The rule', moreAbout: 'More about this grammar',
    allForms: 'Its forms', commonMistake: 'A common mistake', tryIt: 'Try it', yourLine: 'Your sentence', tapTiles: 'Tap the words in the right order',
    checkLine: 'Check', soClose: 'So close!', takeItOut: 'Tap it to take it out.', tooShort: 'Something is still missing.', otherOrder: 'The words are right. Try another order.',
    perfect: 'Perfect!', seeEnd: 'See how the story ends', nextScene: 'Next scene', finishLesson: 'Finish the lesson',
    leavePlayed: 'Leave the lesson? You can go on from this scene next time.',
    kinds: {
      manga: { name: 'Cat manga', ask: 'What will the cat say?', build: "Build the cat's line", goal: 'The cat wants to say:', gave: 'You just gave the cat its line.' },
      news: { name: 'Cat News', ask: 'What is the headline?', build: 'Write the headline', goal: 'The headline says:', gave: 'You just wrote the headline.' },
      chat: { name: 'Chat', ask: 'What will Tora answer?', build: 'Write the answer', goal: 'Tora wants to answer:', gave: 'Message sent.' },
      sign: { name: 'Signs', ask: 'What does the sign say?', build: 'Write the sign', goal: 'The sign says:', gave: 'Your sign is ready.' },
      old: { name: 'Old stories', ask: 'What is the last line?', build: 'Write the last line', goal: 'The story says:', gave: 'You just wrote the last line.' },
    },
    state: { new: 'New', learning: 'In your reviews', known: 'You know it' },
  },
  fa: {
    title: 'دستور زبان', loading: 'در حال بارگذاری…', close: 'بستن', back: 'بازگشت',
    lede: 'درس‌های کوتاه: چند نکته، مثال‌های روشن و بعد یک تمرین سریع.',
    progress: (a, b) => `${a} از ${b} درس`,
    start: 'شروع', go: 'درس بعدی', allDone: 'همهٔ درس‌ها تمام شد', allDoneSub: 'نکته‌های دستوری در مرورها برمی‌گردند.',
    lesson: n => `درس ${n}`, points: n => `${n} نکته`, best: n => `بهترین نتیجه ${n}٪`,
    lockedLevel: lv => `این درس‌ها همراه با سطح \u2068${lv}\u2069 باز می‌شوند.`,
    startLesson: 'شروع درس', check: 'تمرین سریع', next: 'بعدی', toQuiz: 'آماده‌ام، از من بپرسید', backHome: 'همهٔ درس‌ها', backToday: 'برگشت به امروز',
    form: 'طرز ساخت', note: 'خوب است بدانید', examples: 'مثال‌ها', compare: 'مقایسه کنید با', from: t => `از درسِ «${t}»`,
    fill: 'کدام گزینه در جای خالی می‌نشیند؟', right: 'درست است!', wrong: 'درست نیست.', again: 'یک بار دیگر', comesBack: 'این سؤال در پایان دوباره می‌آید.',
    leave: 'از درس خارج می‌شوید؟ دفعهٔ بعد این درس از اول شروع می‌شود.',
    done: 'درس تمام شد!', score: (a, b) => `بار اول به ${a} سؤال از ${b} سؤال درست جواب دادید`,
    toDeck: 'این نکته‌ها به مرورهای شما اضافه شدند. اولین مرور فرداست.', nextLesson: 'درس بعدی', paw: n => `+${n} امتیاز پنجه`,
    saveFailed: 'نتیجه ذخیره نشد.', retry: 'دوباره امتحان کنید',
    story: 'داستانی',
    // درس‌های داستانی (Play.jsx, Manga.jsx)
    tapBubble: 'روی هر جمله بزنید تا معنی‌اش را ببینید.', emptyBubble: 'جملهٔ جاافتاده',
    lookWhatChanges: 'ببینید چه چیزی عوض می‌شود', noExplanation: 'فعلاً توضیحی نمی‌دهیم. می‌توانید خودتان حدس بزنید؟', whatDoesItMean: x => `${x} یعنی چه؟`,
    youGotIt: 'خودتان پیدایش کردید!', lookAgain: 'این نیست. یک بار دیگر نگاه کنید!', seeRule: 'قاعده را ببینید', theRule: 'قاعده', moreAbout: 'بیشتر دربارهٔ این نکته',
    allForms: 'شکل‌های مختلف', commonMistake: 'یک اشتباه رایج', tryIt: 'امتحان کنید', yourLine: 'جملهٔ شما', tapTiles: 'به ترتیب درست روی کلمه‌ها بزنید',
    checkLine: 'بررسی', soClose: 'خیلی نزدیک بود!', takeItOut: 'روی آن بزنید تا برداشته شود.', tooShort: 'هنوز چیزی کم است.', otherOrder: 'کلمه‌ها درست‌اند. ترتیب دیگری را امتحان کنید.',
    perfect: 'عالی بود!', seeEnd: 'پایان داستان را ببینید', nextScene: 'صحنهٔ بعد', finishLesson: 'پایان درس',
    leavePlayed: 'از درس خارج می‌شوید؟ دفعهٔ بعد از همین صحنه ادامه می‌دهید.',
    kinds: {
      manga: { name: 'مانگای گربه‌ای', ask: 'گربه چه می‌گوید؟', build: 'جملهٔ گربه را بسازید', goal: 'گربه می‌خواهد بگوید:', gave: 'جملهٔ گربه را شما ساختید.' },
      news: { name: 'اخبار گربه‌ها', ask: 'تیتر خبر چیست؟', build: 'تیتر را بنویسید', goal: 'تیتر خبر این است:', gave: 'تیتر خبر را شما نوشتید.' },
      chat: { name: 'چت', ask: '«تورا» چه جوابی می‌دهد؟', build: 'جواب را بنویسید', goal: '«تورا» می‌خواهد جواب بدهد:', gave: 'پیام فرستاده شد.' },
      sign: { name: 'تابلوها', ask: 'روی تابلو چه نوشته؟', build: 'نوشتهٔ تابلو را بسازید', goal: 'روی تابلو نوشته:', gave: 'تابلوی شما آماده شد.' },
      old: { name: 'داستان‌های قدیمی', ask: 'جملهٔ آخر چیست؟', build: 'جملهٔ آخر را بنویسید', goal: 'جملهٔ آخر داستان این است:', gave: 'جملهٔ آخر را شما نوشتید.' },
    },
    state: { new: 'تازه', learning: 'در مرورهای شما', known: 'بلدید' },
  },
}

// A point's or lesson's text in the reader's language
export const meaning = (p, lang) => (lang === 'fa' ? p.meaning_fa : p.meaning_en)
export const patternOf = (p, lang) => (lang === 'fa' ? p.pattern_fa : p.pattern)
export const titleOf = (L, lang) => (lang === 'fa' ? L.title_fa : L.title_en)
