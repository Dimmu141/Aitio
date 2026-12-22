/** Turning a title into words, and long Finnish and Swedish compounds into parts. */

const VOWEL = /[aeiouyäöåéü]/i;
const LETTER = /\p{L}/u;
/** "mes-tra", "Under-ground": a stop and r or l start the next part together. */
const CLUSTER = /^(?:[bdfgkptv][rl])/i;
const MIN_PART = 3;

/** Places a word may break: before a consonant that starts a syllable. */
export function breakPoints(word: string): number[] {
  const points: number[] = [];
  for (let index = MIN_PART; index <= word.length - MIN_PART; index += 1) {
    const [before, here, after] = [word[index - 1], word[index], word[index + 1]];
    if (!LETTER.test(before) || !LETTER.test(here) || VOWEL.test(here)) continue;
    if (VOWEL.test(after)) {
      // Not inside "tr" after a consonant: that pair moves to the next part whole.
      const splitsPair = !VOWEL.test(before) && CLUSTER.test(word.slice(index - 1)) && !VOWEL.test(word[index - 2] ?? "a");
      if (!splitsPair) points.push(index);
    } else if (CLUSTER.test(word.slice(index)) && !VOWEL.test(before) && VOWEL.test(word[index + 2] ?? "")) {
      points.push(index);
    }
  }
  return points;
}

/** The word in `parts` pieces of about equal length, or null when it has no place to break. */
export function splitWord(word: string, parts: number): string[] | null {
  const hyphen = /^(.{2,}-)(.{2,})$/.exec(word);
  if (hyphen && parts === 2) return [hyphen[1], hyphen[2]];
  const points = breakPoints(word);
  const cuts: number[] = [];
  for (let part = 1; part < parts; part += 1) {
    const ideal = (word.length * part) / parts;
    const free = points.filter((point) => point - (cuts.at(-1) ?? 0) >= MIN_PART);
    if (free.length === 0) return null;
    cuts.push(free.reduce((best, point) => (Math.abs(point - ideal) < Math.abs(best - ideal) ? point : best)));
  }
  return [...cuts, word.length].map((cut, index) => word.slice(cuts[index - 1] ?? 0, cut));
}

const LONG_TITLE = 26;

/**
 * What the poster says: the title, or its main part when it is long. After a colon comes the
 * show and before it who brings it ("Joanna Haartti: Kaksoisolento"); after a dash comes the
 * subtitle ("Hilma af Klint – Näkymättömästä näkyväksi"). The full title is printed next to it.
 */
export function posterTitle(title: string): string {
  const clean = title.replace(/\s+[([][^)\]]*[)\]]/g, "").replace(/\s+/g, " ").trim() || title.trim();
  if (clean.length <= LONG_TITLE) return clean;
  const pick = (part: string | undefined, rest: string) => (part && part.trim().length >= MIN_PART ? part.trim() : rest);
  const show = pick(clean.split(/:\s/).at(-1), clean);
  return pick(show.split(/\s[–‒—-]\s|\s\/\s/)[0], show);
}
