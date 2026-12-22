"""The bot's messages in English and Persian. tr(user, key, **values) picks the user's language."""
import userdb

STR = {
    "en": {
        "commands": [
            ("start",       "Open the app"),
            ("today",       "Today's reviews and streak"),
            ("word",        "A new word now"),
            ("quiz",        "Quiz in the chat, e.g. /quiz 5"),
            ("kanji",       "A kanji's readings and words, e.g. /kanji 休"),
            ("stats",       "Your progress"),
            ("leaderboard", "This week's top learners"),
            ("add",         "Add your own word: /add 猫舌 ねこじた can't handle hot food"),
            ("mywords",     "Your own words"),
            ("settings",    "Level, words per day, leaderboard name"),
            ("language",    "English or Persian (فارسی)"),
            ("stickers",    "Our cat's sticker pack"),
            ("help",        "All commands"),
        ],
        "open_app": "🇯🇵 Open Nihongo",
        "kanji_btn": "🈶 Open the Kanji section",
        "kanji_due": "🈶 <b>{n}</b> kanji are waiting for review today. A few minutes keeps them in your memory.",
        "kanji_status": "🈶 <b>Kanji</b>\n• Learned: <b>{learned}</b>\n• Mastered: <b>{mastered}</b>\n• Reviews due: <b>{due}</b>",
        "kanji_hint": "\n\nSend /kanji with one kanji to see it, e.g. /kanji 休",
        "kanji_unknown": "That kanji isn't in our word list yet. Try another one, e.g. /kanji 休",
        "kanji_on": "On'yomi", "kanji_kun": "Kun'yomi", "kanji_words": "Words",
        "kanji_strokes": "{n} strokes",
        "add_btn": "➕ Add to my reviews",
        "welcome_card": ("<b>Learn Japanese on Telegram! 🇯🇵</b>\nMaster vocab daily with bite-sized fun.\n\n"
                         "こんにちは {name}! Tap <b>Open the app</b>: pick your goal and learn your first word in 30 seconds."),
        "open_now": "⚡ Open the app",
        "daily": "🐱 Your {m} minutes of Japanese are ready. Today's word: <b>{word}</b>",
        "daily_btn": "⚡ Start today",
        "welcome": ("🌸 <b>こんにちは {name}!</b>\n\n"
                    "I'm your Japanese vocabulary coach (JLPT N5–N1, 9,000+ words).\n\n"
                    "• Tap <b>Open Nihongo</b> for reviews, quizzes and stats\n"
                    "• /word for a new word any time\n"
                    "• Send me any word (財布, さいふ, saifu or wallet) to look it up\n"
                    "• /quiz for a quick quiz right here\n\n"
                    "Your level is <b>{level}</b>. Change it with /settings.\n"
                    "Language: English. Choose below or with /language."),
        "help_extra": ("\n\n<b>Settings</b>\n/level N3\n/name Matin  (show on leaderboard; /name off to hide)\n"
                       "/exam 2026-12-06\n/perday 15  (new words per day)\n/language  (English or Persian)\n\n"
                       "Send any word to look it up."),
        "today": "📅 <b>Today</b>  ({level})",
        "due": "• Reviews due: <b>{n}</b>",
        "new_left": "• New words left: <b>{n}</b>",
        "done_today": "• Done today: <b>{n}</b>",
        "streak": "🔥 Streak: <b>{n}</b> {days}",
        "keep_it": "  (study today to keep it!)",
        # streak reminders (sent by /reminders/run)
        "risk": "🐾 You haven't studied today. Your <b>{n}-day</b> streak is waiting!",
        "risk_nap": "\n😴 A Nap Day will cover you if you miss it, but studying is better.",
        "last_call": "🔥 Last hour! One quick review keeps your <b>{n}-day</b> streak.",
        "rescue_open": "😿 You missed yesterday, so your <b>{n}-day</b> streak broke… but you can save it today!\n\nChallenge: {task}\nOr pay <b>{cost}</b> 🐾 paw points.",
        "rescue_quick": "1 quiz in Speed Mode (10 s), 10 questions, 80% or more",
        "rescue_flash": "2 quizzes in Flash Mode (5 s), 10 questions each, 80% or more",
        "rescue_triple": "3 quizzes in 3 different modes, Speed Mode (10 s), 80% or more",
        "rescue_dragon": "3 quizzes in Flash Mode (5 s), 85% or more, and clear today's reviews",
        "nap_note": "😴 You missed yesterday, so a Nap Day kept your <b>{n}-day</b> streak safe.",
        "save_streak": "🔥 Save my streak",
        "keep_streak": "▶️ Study now",
        "exam_in": "🎯 Exam in <b>{n}</b> {days}",
        "day": "day", "days": "days",
        "start_reviews": "▶️ Start reviews",
        "new_word": "✨ New word",
        "progress": "📊 <b>Your progress</b>",
        "streak_best": "🔥 Streak {n} (best {best})",
        "answers_pct": "✅ {n} answers, {pct}% correct",
        "level_line": "{mastered} mastered, {learning} learning / {total}",
        "needs_practice": "\n<b>Needs practice:</b> ",
        "full_stats": "📈 Full stats",
        "lb_empty": "🏆 Nobody is on the leaderboard yet.\nJoin with /name YourName",
        "lb_row": "{medal} {name}: {n} answers, 🔥{streak}",
        "lb_you": " ← you",
        "lb_title": "🏆 <b>This week</b>\n",
        "lb_hidden": "\n\nYou're hidden. Join with /name YourName",
        "settings": ("⚙️ <b>Settings</b>\n"
                     "Level: <b>{level}</b>  → /level N3\n"
                     "New words/day: <b>{perday}</b>  → /perday 15\n"
                     "Leaderboard name: <b>{name}</b>  → /name Matin\n"
                     "Exam date: <b>{exam}</b>  → /exam 2026-12-06\n"
                     "Language: <b>English</b>  → /language"),
        "hidden": "hidden", "not_set": "not set",
        "bad_value": "Hmm, that value doesn't look right. See /settings for examples.",
        "stickers": "Our cat's sticker pack: tap to add it to your Telegram 🐱\n{link}",
        "no_stickers": "The sticker pack isn't ready yet. Check again soon!",
        "level_locked": "🔒 That level is locked. Earn 3 medals of the level before it, or pass its jump-ahead test (in the app, on Progress), to open it. Keep going!",
        "usage_level": "Usage: /level N5 | N4 | N3 | N2 | N1",
        "level_set": "Level set to {level}",
        "usage_perday": "Usage: /perday 10",
        "perday_set": "{n} new words per day",
        "usage_name": "Usage: /name YourName  (or /name off to hide)",
        "name_off": "You're hidden from the leaderboard",
        "name_set": "You're on the leaderboard as {name}",
        "usage_exam": "Usage: /exam 2026-12-06  (or /exam off)",
        "exam_off": "Exam countdown removed",
        "exam_set": "Exam date set to {date}",
        "usage_add": "Usage: /add 猫舌 ねこじた can't handle hot food\n(the reading is optional: /add 猫舌 can't handle hot food)",
        "added": "✅ Added <b>{word}</b>{reading} = {meaning}\nIt's in today's reviews.",
        "no_mywords": "No personal words yet. Add one: /add 猫舌 ねこじた can't handle hot food",
        "mywords": "📒 <b>My words</b> ({n})\n",
        "no_match": "🔍 No match for “{q}”.\nAdd it yourself: /add {q} <reading> <meaning>",
        "added_toast": "Added to today's reviews ✅", "already": "Already in your reviews",
        "poll_q": "What does {word} mean?",
        "quiz_go": "🃏 {n} {questions} from {level}. Go!",
        "question": "question", "questions": "questions",
        "quiz_done": "🎉 Quiz done! Another round?",
        "five_more": "🃏 5 more", "stats_btn": "📈 Stats",
        "your_id": "Your Telegram id: {id}",
        "hearts_gift": "🎁 You got {n} hearts as a gift! You now have {h}. Enjoy your quizzes.",
        "sorry": "Sorry, something went wrong. Please try again.",
        "choose_lang": "Choose your language:",
        "lang_set": "✅ Language: English. The app and the bot now use English.",
        "join": "👋 To use Nihongo, please join our channel {channel} first. It's free, and it's where new words and updates come.\n\nJoin, then tap \"I've joined\".",
        "join_btn": "📢 Join the channel", "joined_btn": "✅ I've joined",
        "join_still": "You're not in the channel yet. Join it first, then tap again.",
        "join_ok": "🎉 Thanks for joining! Send /start to begin, or open the app with the button below.",
    },
    "fa": {
        "commands": [
            ("start",       "باز کردن برنامه"),
            ("today",       "مرورهای امروز و روزهای پیاپی"),
            ("word",        "یک واژهٔ تازه"),
            ("quiz",        "آزمونک در همین گفتگو، مثلاً /quiz 5"),
            ("kanji",       "خوانش‌ها و واژه‌های یک کانجی، مثلاً /kanji 休"),
            ("stats",       "پیشرفت شما"),
            ("leaderboard", "برترین‌های این هفته"),
            ("add",         "افزودن واژهٔ خودتان: /add 猫舌 ねこじた حساس به غذای داغ"),
            ("mywords",     "واژه‌های خودتان"),
            ("settings",    "سطح، واژه در روز، نام در رتبه‌بندی"),
            ("language",    "فارسی یا انگلیسی (English)"),
            ("stickers",    "بستهٔ استیکر گربه"),
            ("help",        "همهٔ دستورها"),
        ],
        "open_app": "🇯🇵 باز کردن Nihongo",
        "kanji_btn": "🈶 باز کردن بخش کانجی",
        "kanji_due": "🈶 امروز <b>{n}</b> کانجی منتظر مرور است. چند دقیقه کافی است تا در یادتان بماند.",
        "kanji_status": "🈶 <b>کانجی</b>\n• یادگرفته: <b>{learned}</b>\n• تسلط کامل: <b>{mastered}</b>\n• مرور امروز: <b>{due}</b>",
        "kanji_hint": "\n\nبرای دیدن یک کانجی آن را بعد از /kanji بفرستید، مثلاً /kanji 休",
        "kanji_unknown": "این کانجی هنوز در فهرست واژه‌های ما نیست. یکی دیگر را امتحان کنید، مثلاً /kanji 休",
        "kanji_on": "خوانش چینی (اون‌یومی)", "kanji_kun": "خوانش ژاپنی (کون‌یومی)", "kanji_words": "واژه‌ها",
        "kanji_strokes": "{n} خط",
        "add_btn": "➕ افزودن به مرورهای من",
        "welcome_card": ("<b>ژاپنی را در تلگرام یاد بگیرید! 🇯🇵</b>\nهر روز با درس‌های کوتاه و سرگرم‌کننده واژه‌های تازه بیاموزید.\n\n"
                         "こんにちは {name}! روی <b>باز کردن برنامه</b> بزنید، هدفتان را انتخاب کنید و در ۳۰ ثانیه اولین واژه‌تان را یاد بگیرید."),
        "open_now": "⚡ باز کردن برنامه",
        "daily": "🐱 {m} دقیقه تمرین ژاپنیِ امروزتان آماده است. واژهٔ امروز: <b>{word}</b>",
        "daily_btn": "⚡ شروع امروز",
        "welcome": ("🌸 <b>こんにちは {name}!</b>\n\n"
                    "من مربی واژگان ژاپنی شما هستم (JLPT N5 تا N1، بیش از ۹٬۰۰۰ واژه).\n\n"
                    "• برای مرور، آزمونک و آمار روی <b>باز کردن Nihongo</b> بزنید\n"
                    "• با /word هر وقت خواستید یک واژهٔ تازه بگیرید\n"
                    "• هر واژه‌ای (財布، さいふ، saifu یا کیف پول) بفرستید تا معنی‌اش را ببینید\n"
                    "• با /quiz همین‌جا یک آزمونک کوتاه بدهید\n\n"
                    "سطح شما <b>{level}</b> است. با /settings عوضش کنید.\n"
                    "زبان: فارسی. از دکمه‌های پایین یا /language عوضش کنید."),
        "help_extra": ("\n\n<b>تنظیمات</b>\n/level N3\n/name Matin  (نمایش در رتبه‌بندی؛ /name off برای پنهان شدن)\n"
                       "/exam 2026-12-06\n/perday 15  (واژهٔ تازه در روز)\n/language  (فارسی یا انگلیسی)\n\n"
                       "هر واژه‌ای بفرستید تا معنی‌اش را ببینید."),
        "today": "📅 <b>امروز</b>  ({level})",
        "due": "• مرورهای مانده: <b>{n}</b>",
        "new_left": "• واژه‌های تازه مانده: <b>{n}</b>",
        "done_today": "• انجام‌شده امروز: <b>{n}</b>",
        "streak": "🔥 روزهای پیاپی: <b>{n}</b> {days}",
        "keep_it": "  (امروز هم بخوانید تا قطع نشود!)",
        "risk": "🐾 امروز هنوز نخوانده‌اید. <b>{n}</b> روز پیاپی‌تان منتظر است!",
        "risk_nap": "\n😴 اگر امروز نخوانید، یک «روز چرت» آن را نگه می‌دارد؛ ولی خواندن بهتر است.",
        "last_call": "🔥 یک ساعت مانده! یک مرور کوتاه، <b>{n}</b> روز پیاپی‌تان را نگه می‌دارد.",
        "rescue_open": "😿 دیروز نخواندید و <b>{n}</b> روز پیاپی‌تان قطع شد… ولی امروز می‌توانید نجاتش دهید!\n\nچالش: {task}\nیا <b>{cost}</b> 🐾 امتیاز پنجه بپردازید.",
        "rescue_quick": "۱ آزمونک در حالت سرعت (۱۰ ثانیه)، ۱۰ سؤال، ۸۰٪ یا بیشتر",
        "rescue_flash": "۲ آزمونک در حالت برق (۵ ثانیه)، هر کدام ۱۰ سؤال، ۸۰٪ یا بیشتر",
        "rescue_triple": "۳ آزمونک در ۳ نوع مختلف، حالت سرعت (۱۰ ثانیه)، ۸۰٪ یا بیشتر",
        "rescue_dragon": "۳ آزمونک در حالت برق (۵ ثانیه)، ۸۵٪ یا بیشتر، و تمام کردن مرورهای امروز",
        "nap_note": "😴 دیروز نخواندید، پس یک «روز چرت» <b>{n}</b> روز پیاپی‌تان را نگه داشت.",
        "save_streak": "🔥 نجات روزهای پیاپی",
        "keep_streak": "▶️ همین حالا بخوانیم",
        "exam_in": "🎯 <b>{n}</b> {days} تا آزمون",
        "day": "روز", "days": "روز",
        "start_reviews": "▶️ شروع مرور",
        "new_word": "✨ واژهٔ تازه",
        "progress": "📊 <b>پیشرفت شما</b>",
        "streak_best": "🔥 {n} روز پیاپی (بهترین: {best})",
        "answers_pct": "✅ {n} پاسخ، {pct}٪ درست",
        "level_line": "از {total} واژه: {mastered} بلدید، {learning} در حال یادگیری",
        "needs_practice": "\n<b>نیاز به تمرین:</b> ",
        "full_stats": "📈 آمار کامل",
        "lb_empty": "🏆 هنوز کسی در رتبه‌بندی نیست.\nبا /name و یک نام نمایشی شرکت کنید",
        "lb_row": "{medal} {name}: {n} پاسخ، 🔥{streak}",
        "lb_you": " ← شما",
        "lb_title": "🏆 <b>این هفته</b>\n",
        "lb_hidden": "\n\nشما پنهان هستید. با /name و یک نام نمایشی شرکت کنید",
        "settings": ("⚙️ <b>تنظیمات</b>\n"
                     "سطح: <b>{level}</b>  ← /level N3\n"
                     "واژهٔ تازه در روز: <b>{perday}</b>  ← /perday 15\n"
                     "نام در رتبه‌بندی: <b>{name}</b>  ← /name Matin\n"
                     "تاریخ آزمون: <b>{exam}</b>  ← /exam 2026-12-06\n"
                     "زبان: <b>فارسی</b>  ← /language"),
        "hidden": "پنهان", "not_set": "تعیین نشده",
        "bad_value": "این مقدار درست به نظر نمی‌رسد. برای نمونه‌ها /settings را ببینید.",
        "stickers": "بستهٔ استیکر گربهٔ ما: بزنید تا به تلگرامتان اضافه شود 🐱\n{link}",
        "no_stickers": "بستهٔ استیکر هنوز آماده نیست. کمی بعد دوباره امتحان کنید!",
        "level_locked": "🔒 این سطح قفل است. برای باز کردنش ۳ مدال سطح قبلی را بگیرید یا در آزمون تعیین سطح آن قبول شوید (در برنامه، بخش پیشرفت). ادامه بدهید!",
        "usage_level": "روش استفاده: /level N5 | N4 | N3 | N2 | N1",
        "level_set": "سطح شما {level} شد",
        "usage_perday": "روش استفاده: /perday 10",
        "perday_set": "{n} واژهٔ تازه در روز",
        "usage_name": "روش استفاده: /name و بعد نام دلخواه (یا /name off برای پنهان شدن)",
        "name_off": "شما از رتبه‌بندی پنهان شدید",
        "name_set": "شما با نام {name} در رتبه‌بندی هستید",
        "usage_exam": "روش استفاده: /exam 2026-12-06  (یا /exam off)",
        "exam_off": "شمارش معکوس آزمون حذف شد",
        "exam_set": "تاریخ آزمون روی {date} تنظیم شد",
        "usage_add": "روش استفاده: /add 猫舌 ねこじた حساس به غذای داغ\n(خوانش اختیاری است: /add 猫舌 حساس به غذای داغ)",
        "added": "✅ <b>{word}</b>{reading} = {meaning} اضافه شد.\nدر مرورهای امروز است.",
        "no_mywords": "هنوز واژه‌ای از خودتان ندارید. یکی اضافه کنید: /add 猫舌 ねこじた حساس به غذای داغ",
        "mywords": "📒 <b>واژه‌های من</b> ({n})\n",
        "no_match": "🔍 چیزی برای «{q}» پیدا نشد.\nخودتان اضافه‌اش کنید: /add {q} <خوانش> <معنی>",
        "added_toast": "به مرورهای امروز اضافه شد ✅", "already": "از قبل در مرورهای شماست",
        "poll_q": "معنی {word} چیست؟",
        "quiz_go": "🃏 {n} {questions} از {level}. شروع!",
        "question": "سؤال", "questions": "سؤال",
        "quiz_done": "🎉 آزمونک تمام شد! یک دور دیگر؟",
        "five_more": "🃏 ۵ تای دیگر", "stats_btn": "📈 آمار",
        "your_id": "شناسهٔ تلگرام شما: {id}",
        "hearts_gift": "🎁 {n} قلب هدیه گرفتید! حالا {h} قلب دارید. از آزمونک‌ها لذت ببرید.",
        "sorry": "ببخشید، مشکلی پیش آمد. لطفاً دوباره امتحان کنید.",
        "choose_lang": "زبان خود را انتخاب کنید:",
        "lang_set": "✅ زبان: فارسی. برنامه و ربات حالا فارسی هستند.",
        "join": "👋 برای استفاده از ربات، لطفاً اول عضو کانال ما ⁨{channel}⁩ شوید. رایگان است و واژه‌ها و خبرهای تازه آن‌جاست.\n\nعضو شوید و بعد «عضو شدم» را بزنید.",
        "join_btn": "📢 عضویت در کانال", "joined_btn": "✅ عضو شدم",
        "join_still": "هنوز عضو کانال نیستید. اول عضو شوید، بعد دوباره بزنید.",
        "join_ok": "🎉 ممنون که عضو شدید! برای شروع /start را بفرستید، یا برنامه را با دکمهٔ پایین باز کنید.",
    },
}


def lang(user) -> str:
    return userdb.lang_of(user)


def tr(user, key: str, **values) -> str:
    s = STR[lang(user)].get(key, STR["en"][key])
    return s.format(**values) if values and isinstance(s, str) else s
