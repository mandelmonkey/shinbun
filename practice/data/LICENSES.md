# Licences and attribution

This practice app bundles data from the sources below. Please keep this file
when copying or republishing the `/practice/` site.

## KanjiVG stroke-order SVGs

- Work: [KanjiVG](https://kanjivg.tagaini.net/) (also https://github.com/KanjiVG/kanjivg)
- Author: Ulrich Apel and contributors
- Licence: [Creative Commons Attribution-ShareAlike 3.0](https://creativecommons.org/licenses/by-sa/3.0/)
- Use here: one slimmed SVG per character in `data/kanjivg/`, lazy-loaded as you practise.
  Comments and DTDs were removed to shrink files; path data is unchanged. A short
  copyright comment remains in each file.

## KANJIDIC2

- Work: [KANJIDIC2](https://www.edrdg.org/wiki/KANJIDIC_Project.html)
- Owner: the Electronic Dictionary Research and Development Group (EDRDG)
- Licence: [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), used in
  conformance with the [EDRDG licence](https://www.edrdg.org/edrdg/licence.html)
- Use here: on/kun readings, English meanings, school grade, stroke count and
  newspaper frequency, for jōyō and other listed kanji.

## OpenJLPT (JLPT levels and example words)

- Work: [OpenJLPT](https://github.com/evanclan/OpenJLPT)
- Licence: [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
- Use here: unofficial N5–N1 kanji level tags, and one example word (form, reading,
  gloss) per kanji.

OpenJLPT is a derived work. If you use this dataset you must also credit its
upstream sources:

> Contains data from [OpenJLPT](https://github.com/evanclan/OpenJLPT) (CC BY-SA 4.0),
> which uses JMdict and KANJIDIC2 (EDRDG), Jonathan Waller's JLPT lists, and Tatoeba.

- Jonathan Waller's [JLPT Resources](https://www.tanos.co.uk/jlpt/) (CC BY) — the
  community N5–N1 level assignments. The JLPT organisation does not publish official
  kanji lists; treat every level as a well-informed approximation.
- [JMdict](https://www.edrdg.org/jmdict/j_jmdict.html) (EDRDG, CC BY-SA 4.0) — used
  by OpenJLPT to verify vocabulary.
- Tatoeba example sentences are **not** bundled in this app.

## App code

Original HTML, CSS and JavaScript in this folder are written for the shinbun
practice site. Stroke-order diagrams remain CC BY-SA 3.0; dictionary data remains
CC BY-SA 4.0.
