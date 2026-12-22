// Words of the grammar section, in English and Persian.
export const GS = {
  en: {
    title: 'Grammar', loading: 'Loading…', close: 'Close', back: 'Back',
    lede: 'Short lessons: a few points, clear examples, then a quick check.',
    progress: (a, b) => `${a} of ${b} lessons`,
    start: 'Start', go: 'Next lesson', allDone: 'All lessons done', allDoneSub: 'Your grammar comes back in the reviews. More levels are on the way.',
    lesson: n => `Lesson ${n}`, points: n => `${n} points`, best: n => `best ${n}%`,
    lockedLevel: lv => `These lessons open with ${lv}.`,
    startLesson: 'Start the lesson', check: 'Quick check', next: 'Next', toQuiz: "I'm ready: check me", backHome: 'All lessons', backToday: 'Back to Today',
    form: 'How to build it', note: 'Good to know', examples: 'Examples', compare: 'Compare with', from: t => `From the lesson “${t}”`,
    fill: 'Which one fits?', right: 'Right!', wrong: 'Not quite.', again: 'One more try', comesBack: 'This one comes back at the end.',
    leave: 'Leave the lesson? This lesson will start over next time.',
    done: 'Lesson done!', score: (a, b) => `${a} of ${b} right the first time`,
    toDeck: 'These points are in your reviews now. The first one comes tomorrow.', nextLesson: 'Next lesson', paw: n => `+${n} paw points`,
    saveFailed: "Couldn't save your result.", retry: 'Try again',
    state: { new: 'New', learning: 'In your reviews', known: 'You know it' },
  },
  fa: {
    title: 'دستور زبان', loading: 'در حال بارگذاری…', close: 'بستن', back: 'بازگشت',
    lede: 'درس‌های کوتاه: چند نکته، مثال‌های روشن و بعد یک تمرین سریع.',
    progress: (a, b) => `${a} از ${b} درس`,
    start: 'شروع', go: 'درس بعدی', allDone: 'همهٔ درس‌ها تمام شد', allDoneSub: 'نکته‌های دستوری در مرورها برمی‌گردند. سطح‌های بیشتری در راه است.',
    lesson: n => `درس ${n}`, points: n => `${n} نکته`, best: n => `بهترین نتیجه ${n}٪`,
    lockedLevel: lv => `این درس‌ها همراه با سطح \u2068${lv}\u2069 باز می‌شوند.`,
    startLesson: 'شروع درس', check: 'تمرین سریع', next: 'بعدی', toQuiz: 'آماده‌ام، از من بپرسید', backHome: 'همهٔ درس‌ها', backToday: 'برگشت به امروز',
    form: 'طرز ساخت', note: 'خوب است بدانید', examples: 'مثال‌ها', compare: 'مقایسه کنید با', from: t => `از درسِ «${t}»`,
    fill: 'کدام گزینه در جای خالی می‌نشیند؟', right: 'درست است!', wrong: 'درست نیست.', again: 'یک بار دیگر', comesBack: 'این سؤال در پایان دوباره می‌آید.',
    leave: 'از درس خارج می‌شوید؟ دفعهٔ بعد این درس از اول شروع می‌شود.',
    done: 'درس تمام شد!', score: (a, b) => `بار اول به ${a} سؤال از ${b} سؤال درست جواب دادید`,
    toDeck: 'این نکته‌ها به مرورهای شما اضافه شدند. اولین مرور فرداست.', nextLesson: 'درس بعدی', paw: n => `+${n} امتیاز پنجه`,
    saveFailed: 'نتیجه ذخیره نشد.', retry: 'دوباره امتحان کنید',
    state: { new: 'تازه', learning: 'در مرورهای شما', known: 'بلدید' },
  },
}

// A point's or lesson's text in the reader's language
export const meaning = (p, lang) => (lang === 'fa' ? p.meaning_fa : p.meaning_en)
export const patternOf = (p, lang) => (lang === 'fa' ? p.pattern_fa : p.pattern)
export const titleOf = (L, lang) => (lang === 'fa' ? L.title_fa : L.title_en)
