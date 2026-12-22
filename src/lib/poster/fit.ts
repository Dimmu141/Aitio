import table from "./glyphs.json";

/** Advances at WIDTHS, then the ink box: top, bottom (below the baseline), left, right. In 1/1000 em. */
const GLYPHS = table as Record<string, number[] | undefined>;
const WIDTHS = [62, 75, 87.5, 100, 112.5, 125];
export const NARROWEST = 62;
export const WIDEST = 125;
const FALLBACK = GLYPHS.n as number[];

const glyph = (char: string) => GLYPHS[char] ?? FALLBACK;

/** Width of the text's ink and where it starts, in em, at a given font width. */
export function measure(text: string, width: number) {
  const chars = [...text];
  const upper = Math.max(1, WIDTHS.findIndex((candidate) => candidate >= width));
  const share = (width - WIDTHS[upper - 1]) / (WIDTHS[upper] - WIDTHS[upper - 1]);
  const advance = chars.reduce((sum, char) => {
    const row = glyph(char);
    return sum + row[upper - 1] + (row[upper] - row[upper - 1]) * share;
  }, 0);
  const rows = chars.map(glyph);
  const left = rows[0][8];
  return {
    advance: advance / 1000,
    ink: (advance - left - rows[rows.length - 1][9]) / 1000,
    left: left / 1000,
    top: Math.max(...rows.map((row) => row[6])) / 1000,
    bottom: Math.max(0, ...rows.map((row) => row[7])) / 1000,
  };
}

export interface FittedLine {
  text: string;
  /** Font width, 62–125 %. */
  stretch: number;
  size: number;
  /** Ink above and below the baseline. */
  above: number;
  below: number;
  /** Shift that puts the first letter's ink on the margin. */
  inset: number;
  /** Advance width, for textLength. */
  length: number;
}

export interface Fit {
  lines: FittedLine[];
  height: number;
}

function setAt(lines: string[], stretch: number, width: number, gap: number): Fit {
  const fitted = lines.map((text) => {
    const { advance, ink, left, top, bottom } = measure(text, stretch);
    const size = width / ink;
    return { text, stretch, size, above: top * size, below: bottom * size, inset: -left * size, length: advance * size };
  });
  return { lines: fitted, height: fitted.reduce((sum, line) => sum + line.above + line.below, 0) + gap * (lines.length - 1) };
}

/**
 * Every line as wide as the frame, all at one font width: wide letters make low lines and
 * narrow letters tall ones, so there is a width at which the block is as tall as the frame.
 * If even the widest letters are too tall (a short word), the block shrinks evenly.
 */
export function fitLines(lines: string[], width: number, height: number, gap: number): Fit {
  const tallest = setAt(lines, NARROWEST, width, gap);
  if (tallest.height <= height) return tallest;
  const lowest = setAt(lines, WIDEST, width, gap);
  if (lowest.height > height) {
    const gaps = gap * (lines.length - 1);
    return setAt(lines, WIDEST, (width * (height - gaps)) / (lowest.height - gaps), gap);
  }
  let [narrow, wide] = [NARROWEST, WIDEST];
  for (let step = 0; step < 14; step += 1) {
    const middle = (narrow + wide) / 2;
    if (setAt(lines, middle, width, gap).height > height) narrow = middle;
    else wide = middle;
  }
  return setAt(lines, wide, width, gap);
}
