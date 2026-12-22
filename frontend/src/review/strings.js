// Words of the review deck's cards (the deck's own texts are in i18n.jsx, the kanji checks' in kanji/strings.js)
export const RS = {
  en: {
    kind: { word: 'Word', it: 'IT word', kanji: 'Kanji', kana: 'Letter', grammar: 'Grammar', expression: 'Expression' },
    script: { h: 'Hiragana', k: 'Katakana' },
    sayKana: 'Say its sound, then tap the card.',
    sayExpression: 'What does it mean, and when do you say it? Then tap the card.',
    sayGrammar: 'Say what is missing, then tap the card.',
    sound: 'Sound', exampleWord: 'Example word', hook: 'Remember it',
    links: { word: 'Kanji in this word', it: 'Kanji in this word', kanji: 'Words with this kanji', kana: 'In your word list', grammar: 'Compare with' },
    inCards: 'in your cards',
    again: 'You will see it again in a moment.', next: 'Next',
    letters: n => `Review ${n} letters`, lettersDone: 'New letters join your reviews after each lesson.',
    saving: 'Saving…',
  },
  fa: {
    kind: { word: 'واژه', it: 'واژهٔ IT', kanji: 'کانجی', kana: 'حرف', grammar: 'دستور زبان', expression: 'اصطلاح' },
    script: { h: 'هیراگانا', k: 'کاتاکانا' },
    sayKana: 'صدایش را بگویید، بعد روی کارت بزنید.',
    sayExpression: 'معنایش چیست و چه وقت گفته می‌شود؟ بعد روی کارت بزنید.',
    sayGrammar: 'جای خالی را در ذهنتان پر کنید، بعد روی کارت بزنید.',
    sound: 'صدا', exampleWord: 'واژهٔ نمونه', hook: 'ترفند به خاطر سپردن',
    links: { word: 'کانجی‌های این واژه', it: 'کانجی‌های این واژه', kanji: 'واژه‌هایی با این کانجی', kana: 'در فهرست واژه‌ها', grammar: 'مقایسه کنید با' },
    inCards: 'در کارت‌های شما',
    again: 'کمی بعد دوباره آن را می‌بینید.', next: 'بعدی',
    letters: n => `مرور ${n} حرف`, lettersDone: 'بعد از هر درس، حرف‌های تازه به مرورهایتان اضافه می‌شوند.',
    saving: 'در حال ذخیره…',
  },
}
