# Production photos

Optional. Without a photo a production shows its generated poster.

1. Find a picture you may use: the theatre's media bank if its terms allow it, or a
   written yes from the theatre by email. Most press pictures are for reporting only, so
   ask when the terms don't name sites like Aitio.
2. Crop to 3:4, at most 900 × 1200 px, and save as `<production slug>.jpg` or `.webp` here.
   Keep people and faces as they are: crop and resize only.
3. Add the entry to `src/lib/poster/photos.ts` with the photographer and the permission.
   The page prints "Kuva: <photographer>".

`pnpm test` checks that every entry has its file, photographer and permission.
