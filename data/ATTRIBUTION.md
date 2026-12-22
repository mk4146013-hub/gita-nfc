# Bhagavad Gita data attribution and licensing

## Dataset scope

This library uses the canonical 700-verse numbering convention (Chapter 13 = 34 verses) and stores 18 chapter files plus 700 verse records in `data/`.

## Primary English and Sanskrit/IAST source

- Repository: `anki38/gita-verses-dataset`
- Pages: https://readgita.com
- Data fields used:
  - Sanskrit Devanagari
  - IAST transliteration
  - `meaning_english`, credited to readgita.com as modern plain-English meaning
  - Summary English (used only to help author life lessons)
  - Chapter names and summaries

Modern readgita.com material used in this build is subject to **CC BY 4.0**. Required attribution: **“Bhagavad Gita verse data from readgita.com”**. Credit must remain in the library UI when implemented.

The library's `english_meaning` field contains the modern plain-English meaning from this source and is not represented as a traditional public-domain translation.

## Traditional English translation

- Annie Besant and Bhagavan Das, *The Bhagavad-Gita* (1922)
- Public domain in the United States.
- The traditional translation is stored separately in `english_translation`.

## Telugu source

- Title: **ఆంధ్ర భగవద్గీత**
- Translator: **తాడూరి లక్ష్మీనరసింహరాయకవి**
- 1911 edition, primary Telugu source
- Telugu Wikisource, *ఆంధ్ర భగవద్గీత*
- Public domain in India (1911 publication)

The `telugu_meaning` field is a verse string taken from the source pages; metrical pādas are joined with newline characters only and not joined with spaces.

## Original life lessons

All 700 `life_lesson` values are original English one-line authorship created for this library. They are not copied from dataset summaries or translations.

## Stable IDs and numbering

Every verse uses the stable id `chapter.verse`, for example `2.47`. The convention is one consistent 700-verse count:

`47,72,43,42,29,47,30,28,34,42,55,20,34,27,20,24,28,78`

## Redistribution and commercial-use notes

- Besant 1922 English translation: public domain, freely reusable.
- 1911 Telugu translation: public domain in India; redistribution outside India should be checked under local copyright law.
- readgita.com English meaning/summaries: CC BY 4.0 — preserve attribution, credit line and license notice.
- Sanskrit text and standard IAST: public-domain textual source material in this build.
- Original life lessons: original authored text; repository copyright terms still apply.

## Source-reference field

Each verse's `source_reference` documents the three source tracks used for that record. It is metadata, not a complete inline attribution; this file and the library UI must retain the full attribution notice.
