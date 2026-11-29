# 手書き練習 / Writing practice

A static handwriting practice page for hiragana, katakana and jōyō kanji.
Live at [https://mandelmonkey.github.io/shinbun/practice/](https://mandelmonkey.github.io/shinbun/practice/).
No backend and no build step: open `index.html` over HTTP.

## Features

- **Today** — a date-seeded set of 5 kana + 5 kanji, mixing due reviews and new cards
- **Practice** — pick a script and JLPT / school-grade filter, then keep going
- **Recall** — see the meaning and reading, write from memory, then compare
- Stroke-order animation from KanjiVG, trace mode, freehand 田 grid, reveal overlay
- Self-grade (Again / Hard / Good / Easy) with a simple SM-2 style SRS in `localStorage`
- Fold-aware layout: two panes from 600px, single column on a cover screen
- Pointer events with palm rejection for S Pen

## Run locally

```bash
python3 -m http.server -d /workspace/kanji-practice 4173
# then open http://127.0.0.1:4173/
```

Rebuild character data and the KanjiVG subset (needs the zip and XML already in `data/raw/`):

```bash
python3 scripts/build_data.py
```

## Publish

Copy the site files (`index.html`, `css/`, `js/`, `data/characters.json`,
`data/kanjivg/`, `data/LICENSES.md`) to the `practice/` folder of
`mandelmonkey/shinbun`. Do not publish `data/raw/` or `screenshots-preview/`.

## Data

See `data/LICENSES.md`. Stroke order is KanjiVG (CC BY-SA 3.0). Readings,
meanings, grades and example words come from KANJIDIC2 and OpenJLPT (CC BY-SA 4.0).
