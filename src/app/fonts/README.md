# Self-hosted fonts

[Archivo](https://fonts.google.com/specimen/Archivo), SIL Open Font License 1.1
(`OFL-Archivo.txt`), used for everything. Its width axis (62–125 %) is what lets a poster
title fill its sheet (`src/lib/poster`), and its zero has no slash, so times read "19.00".

- `archivo-latin.woff2`, `archivo-latin-ext.woff2`: variable fonts (weight and width) from
  the npm package `@fontsource-variable/archivo` 5.3.1 (`archivo-*-standard-normal.woff2`),
  22 Dec 2026. Loaded in `src/app/[locale]/layout.tsx`.
- `og/archivo-<width>-<weight>.ttf`: static cuts for the share images.
- `build-archivo.py` makes the cuts and `src/lib/poster/glyphs.json` (letter widths, so the
  server can fit titles without a browser). Run it again only if the woff2 files change.
