/**
 * Real photographs, one production at a time. The generated poster is the default; a photo
 * takes its place only when we may use it, so an entry cannot be written without the
 * photographer and the permission. Files live in public/photos and are added by hand:
 * nothing here is ever scraped (BRIEF.md, scraping rules).
 *
 * HKT's terms, for example, allow its media-bank pictures when the photographer is named
 * (https://hkt.fi/kayttoehdot/, read 22 Dec 2026), and nothing else on its site without
 * written consent. See public/photos/README.md for the steps.
 */
export interface Photo {
  /** File in public/photos, cropped for a 3:4 frame. */
  file: string;
  photographer: string;
  /** Where the permission is: a page with the terms, or who agreed and when. */
  permission: string;
}

/** Keyed by production slug. */
export const PHOTOS: Readonly<Record<string, Photo>> = {};

export function photoFor(slug: string): Photo | null {
  return PHOTOS[slug] ?? null;
}
