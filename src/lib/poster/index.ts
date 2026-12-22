import { type Fit, fitLines, NARROWEST, WIDEST } from "./fit";
import { posterTitle, splitWord } from "./lines";
import { INKS, PALETTES } from "./palette";

/**
 * A typographic poster for every production, made from its title: each line is set as wide
 * as the sheet, in one of a few layouts and three inks. No theatre photo is needed, and the
 * same show looks the same on every page and in every share image. Pure and deterministic.
 */
export interface PosterLine {
  text: string;
  x: number;
  /** Baseline. */
  y: number;
  size: number;
  stretch: number;
  length: number;
}

export interface Poster {
  width: number;
  height: number;
  ground: string;
  text: string;
  circles: Array<{ cx: number; cy: number; r: number; fill: string }>;
  lines: PosterLine[];
  /** The line runs up the sheet's left side. */
  upright: boolean;
}

export const POSTER_WIDTH = 300;
export const POSTER_HEIGHT = 400;
const PAD = 16;
const GAP = 9;
const MAX_LINES = 6;

/** FNV-1a: tiny and the same in every runtime. */
export function hash(input: string): number {
  let value = 0x811c9dc5;
  for (let index = 0; index < input.length; index += 1) {
    value ^= input.charCodeAt(index);
    value = Math.imul(value, 0x01000193);
  }
  // A final mix: without it, slugs that end in the same theatre name share their low bits.
  value ^= value >>> 15;
  value = Math.imul(value, 0x2c1b3c6d);
  return (value ^ (value >>> 12)) >>> 0;
}

interface Setting {
  lines: string[];
  breaks: number;
}

/** Every way to set the words on up to six lines, with long words whole or in parts. */
function settings(title: string): Setting[] {
  const words = title.split(" ").filter((word) => !/^[–‒—-]$/.test(word));
  // Each word: how it can be written, with a penalty for breaking it (short words: worse).
  const forms = words.map((word) => {
    const whole = { parts: [word], cost: 0 };
    if (word.includes("-")) {
      const halves = splitWord(word, 2);
      return halves ? [whole, { parts: halves, cost: 0.05 }] : [whole];
    }
    const halves = word.length > 8 ? splitWord(word, 2) : null;
    const thirds = word.length > 14 ? splitWord(word, 3) : null;
    return [
      whole,
      ...(halves ? [{ parts: halves, cost: word.length > 10 ? 0.25 : 0.6 }] : []),
      ...(thirds ? [{ parts: thirds, cost: 0.4 }] : []),
    ];
  });
  let partial: Setting[] = [{ lines: [], breaks: 0 }];
  for (const options of forms) {
    partial = partial.flatMap(({ lines, breaks }) =>
      options.flatMap(({ parts, cost }) => {
        const ownLine = { lines: [...lines, ...parts], breaks: breaks + cost };
        // A broken word keeps its lines to itself; a whole one may join the line before.
        const joined =
          lines.length > 0 && parts.length === 1 ? [{ lines: [...lines.slice(0, -1), `${lines.at(-1)} ${parts[0]}`], breaks }] : [];
        return [ownLine, ...joined].filter((setting) => setting.lines.length <= MAX_LINES);
      }),
    );
    // Long titles have thousands of settings; the evenest ones are enough.
    if (partial.length > 300) partial = partial.sort((a, b) => unevenness(a.lines) - unevenness(b.lines)).slice(0, 300);
  }
  return partial;
}

const unevenness = (lines: string[]) => Math.max(...lines.map((line) => line.length)) - Math.min(...lines.map((line) => line.length));

function bestFit(title: string, width: number, height: number): Fit {
  let best: { fit: Fit; score: number } | null = null;
  for (const { lines, breaks } of settings(title)) {
    const fit = fitLines(lines, width, height, GAP);
    const sizes = fit.lines.map((line) => line.size);
    const stretch = fit.lines[0].stretch;
    const score =
      2.5 * (1 - fit.height / height) + // empty paper
      breaks +
      0.2 * Math.log2(Math.max(...sizes) / Math.min(...sizes)) + // one giant line over fine print
      (stretch <= NARROWEST || stretch >= WIDEST ? 0.15 : 0) +
      Math.max(0, 34 - Math.min(...sizes)) / 20; // too small to read as a poster
    if (!best || score < best.score) best = { fit, score };
  }
  return best?.fit ?? { lines: [], height: 0 };
}

const round = (value: number) => Math.round(value * 10) / 10;

/** Baselines from the top down, with the leftover height shared between the lines. */
function stack(fit: Fit, left: number, top: number, height: number): PosterLine[] {
  const spare = Math.max(0, height - fit.height);
  const gap = GAP + (fit.lines.length > 1 ? Math.min(spare / (fit.lines.length - 1), 40) : 0);
  let y = top;
  return fit.lines.map((line) => {
    y += line.above;
    const set = {
      text: line.text,
      x: round(left + line.inset),
      y: round(y),
      size: round(line.size),
      stretch: round(line.stretch),
      length: round(line.length),
    };
    y += line.below + gap;
    return set;
  });
}

const ECHO_MAX = 7;
const UPRIGHT_MAX = 10;
const ARCS_MAX = 24;

type Layout = "fill" | "arcs" | "disc" | "echo" | "upright";

function chooseLayout(text: string, seed: number): Layout {
  const pick = seed % 100;
  const oneWord = !text.includes(" ");
  if (oneWord && text.length <= ECHO_MAX && pick < 40) return "echo";
  if (oneWord && text.length <= UPRIGHT_MAX && pick < 80) return "upright";
  if (text.length <= ARCS_MAX && pick >= 65) return "arcs";
  return pick % 2 === 0 ? "disc" : "fill";
}

/** `seed` is the production's slug: it picks the layout and the inks, the title does the rest. */
export function poster(seed: string, title: string, height = POSTER_HEIGHT): Poster {
  const value = hash(seed);
  const palette = PALETTES[value % PALETTES.length];
  const text = posterTitle(title);
  const layout = chooseLayout(text, Math.floor(value / PALETTES.length));
  const base = { width: POSTER_WIDTH, height, ground: INKS[palette.ground], text: INKS[palette.text], upright: false };
  const shape = INKS[palette.shape];
  const [width, tall] = [POSTER_WIDTH - 2 * PAD, height - 2 * PAD];

  if (layout === "echo") {
    const times = text.length <= 4 ? 4 : 5;
    return { ...base, circles: [], lines: stack(fitLines(new Array<string>(times).fill(text), width, tall, GAP), PAD, PAD, tall) };
  }
  if (layout === "upright") {
    const fit = fitLines([text], tall, 170, 0);
    const letters = fit.lines[0].above + fit.lines[0].below;
    return {
      ...base,
      upright: true,
      circles: [{ cx: POSTER_WIDTH, cy: height / 2, r: round(POSTER_WIDTH - letters - PAD - 26), fill: shape }],
      lines: stack(fit, PAD, PAD, letters),
    };
  }
  const full = bestFit(text, width, tall);
  // A title that can't fill the sheet ("Pelle Svanslös") gets the arcs under it, not a blank band.
  if (layout === "arcs" || full.height < tall * 0.85) {
    const fit = bestFit(text, width, tall * 0.68);
    const cy = PAD + fit.height + 22 + 330;
    return {
      ...base,
      circles: [330, 276, 222, 168].map((r, index) => ({ cx: POSTER_WIDTH / 2, cy: round(cy), r, fill: index % 2 ? base.ground : shape })),
      lines: stack(fit, PAD, PAD, fit.height),
    };
  }
  const corner = Math.floor(value / 7) % 4;
  const circles =
    layout === "disc"
      ? [{ cx: corner % 2 ? 205 : 95, cy: round(height * (corner < 2 ? 0.34 : 0.66)), r: 118, fill: shape }]
      : [];
  return { ...base, circles, lines: stack(full, PAD, PAD, tall) };
}
