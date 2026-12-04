# Cat animations on the quiz results screen

## Where the cats come from

1. **GIPHY (main source).** The backend keeps a stock of up to 320 "win" cats and 320 "lose" cats from GIPHY in the `gif_stock` table (`backend/gifs.py`).
   - Searches: win uses "cat dance", "happy cat", "cat party" and others; lose uses "sad cat", "crying cat", "angry cat" and others. Only rating G GIFs are used.
   - The stock is filled the first time it's needed. All searches run at once, taking about 1–2 s.
   - It's refreshed every day at 03:17 UTC by the Vercel cron in `backend/vercel.json`, which calls `/cats/refresh`.
   - When a quiz starts, the app asks `/cats` for a few picks and preloads one win cat and one lose cat while the user answers. The results screen then shows the cat instantly.
   - The "Powered by GIPHY" line under the cat is required by GIPHY's terms. Keep it.
   - **Setup:** create a free key at https://developers.giphy.com (Create an App → API). In Vercel, open the **backend** project → Settings → Environment Variables. Add `GIPHY_API_KEY`, then redeploy. `CRON_SECRET` must also be set for the daily refresh.
   - Searches live in `QUERIES` in `backend/gifs.py`. Change them to change the kind of cats. The new stock arrives at the next refresh, or straight away if you open `/cats/refresh?key=<CRON_SECRET>`.
2. **The app's own GIFs** (below). These are used when GIPHY isn't set up, isn't reachable, or its cat hasn't loaded within 1.2 s.
3. **The drawn cat face**, if neither of the above works.

When a quiz ends, the results screen shows a random animated cat:

- **win** (60% or more right): a dancing, jumping, partying or happy cat
- **lose** (below 60%): a crying, angry, grumpy, sad or disappointed cat

The caption under the cat still follows three moods: 80%+, 60–79% and below 60%.

## Where the files are

```
frontend/src/assets/cats/
  win/   dance-01.gif
  lose/  (empty for now: a loss shows the drawn cat face until GIFs are added)
```

The code is in `frontend/src/quiz/ResultCat.jsx`. The results screen that uses it is `frontend/src/quiz/QuizEnd.jsx`.

The files sit in `src/assets`, not in `public/`. Vite finds every `.gif` and `.webp` in these two folders when it builds, and gives each file a cache-safe URL. There is no list to keep up to date, and no network request other than the GIF itself.

## Adding a happy or an angry cat

1. Put the file in `win/` or `lose/`. Use `.gif` or `.webp`.
2. Name it `<kind>-<number>.gif`, for example `dance-03.gif` or `grumpy-02.gif`. The first word sets the alt text that screen readers announce, in English and Persian.
   - Words for `win/`: `dance`, `happy`, `jump`, `jumping`, `party`, `celebration`, `smile`, `excited`
   - Words for `lose/`: `angry`, `grumpy`, `crying`, `sad`, `disappointed`, `frustrated`
   - Any other word gets a general "a happy cat" or "a sad cat". To add a word, extend `KIND` in `ResultCat.jsx`.
3. Rebuild (`npm run build`) and deploy. The new cat joins the random draw.

This works the same for hundreds of files.

**Before you add a file, make sure you are allowed to use it.** Record where it came from and its licence in the table at the end of this guide. Viral meme GIFs (from TikTok, Giphy, Tenor and so on) are usually someone's video of their own cat. Being easy to find online does not make them free to put in an app.

Good sizes: square, about 300–400 px, a loop of 1–5 seconds, and under about 500 KB. Bigger files load slowly on phones.

## How the random choice works

- A cat is picked once, when a result appears. It is not picked again on every render. Each finished quiz gets a new pick.
- Within a category, the same cat never appears twice in a row when there is another one. The last cat is remembered per category in memory and in `localStorage`, so this holds across visits too.
- With only one file in a category, that file is always shown.

## Size and look

- On-screen size: `.gif-frame { width: min(240px, 62vw) }` in `frontend/src/index.css`. The frame is a fixed square (`aspect-ratio: 1`), so the page does not jump while the GIF loads.
- While it loads, the frame shows a soft shimmer. Winning cats pop in when they appear. Both effects are turned off for people who ask their phone to reduce motion.

## Replacing a GIF

Overwrite the file and keep the same name, or delete it and add a new one. Then rebuild.

## Troubleshooting

| What you see | Why, and what to do |
|---|---|
| The drawn cat face (no GIF) | The category has no files, or every file failed to load. Check that the folder holds `.gif`/`.webp` files, then rebuild. |
| One cat never shows | It failed to load and was skipped. Open the file to check it isn't corrupt, and that the extension matches the format. |
| The new cat doesn't appear | The build ran before the file was added. Run `npm run build` again. |
| A GIF is very slow on phones | The file is too large. Shrink it, e.g. `gifsicle -O3 --colors 64 --resize 320x320 in.gif -o out.gif`. |

Nothing crashes either way: a broken file is skipped and another one is tried, and if none works the drawn cat is shown.

## The current GIFs: source and licence

| File | Source | Licence |
|---|---|---|
| win/dance-01.gif | Viral "dancing kitten" meme GIF, supplied by the app owner | **Unknown.** The rights belong to whoever filmed the kitten. Added at the owner's request. Replace it if anyone objects or if the app is published more widely. |

When you add a GIF, add a row with its page URL, author and licence. Pixabay Content License, CC0 and public domain need no credit. CC BY needs the author's name, and the name shown here is enough.
