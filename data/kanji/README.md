# Kanji content

`content.tsv` is the editable source for the Kanji section: one row per kanji in the app.

| column | what |
|---|---|
| kanji | the character |
| level | N5…N1, or Other (in app words but on no JLPT list) |
| keyword_en | short English keyword, our own wording |
| meaning_fa | Persian meaning, our own wording |
| story_en | memory story built from the kanji's parts, our own wording |
| reviewed | put `1` once a native speaker has checked the row; rows without it show a small "draft" note |

After editing, run `python tools/build_kanji_learn.py <path to a KanjiVG checkout>` to rebuild
`backend/data/kanji_learn.json` and the stroke files in `frontend/public/kanji/`.

Readings, stroke counts and JLPT levels come from KANJIDIC (EDRDG, CC BY-SA 4.0); stroke
order and parts from KanjiVG (Ulrich Apel, CC BY-SA 3.0). The derived files are shared
under the same terms.
