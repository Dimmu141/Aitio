import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { contrastRatio } from "@/lib/contrast";
import { TOKENS } from "@/lib/tokens";
import { fitLines, measure } from "./fit";
import { poster, POSTER_HEIGHT, POSTER_WIDTH } from "./index";
import { posterTitle, splitWord } from "./lines";
import { INKS, PALETTES } from "./palette";
import { PHOTOS } from "./photos";

/** Titles from the programme that are hard to set: one letter, long compounds, long names. */
const TITLES = [
  "HA",
  "1984",
  "Etsivät",
  "Kuiskaaja",
  "Pähkinänsärkijä ja Hiirikuningas",
  "Hilma af Klint – Näkymättömästä näkyväksi",
  "Mumindalens sagostund: Historien om den sista draken i världen",
  "Fanfare for the Inner Child’s Nightmare",
  "PK Keränen: Dream on ‒ 50-vuotistaiteilijajuhla-konsertti",
  "Doppelgänger / Doppelganger",
  "Lady T",
  "Вишнёвый сад",
  "…",
  "Epäjärjestelmällistyttämättömyydelläänsäkäänköhän",
];

describe("poster", () => {
  it.each(TITLES)("sets %s inside the sheet", (title) => {
    // Many seeds, so every layout and palette meets the title.
    for (let seed = 0; seed < 60; seed += 1) {
      const art = poster(`show-${seed}`, title);
      const [across, down] = art.upright ? [POSTER_HEIGHT, POSTER_WIDTH] : [POSTER_WIDTH, POSTER_HEIGHT];
      expect(art.lines.length).toBeGreaterThan(0);
      for (const line of art.lines) {
        const { left, ink, top, bottom } = measure(line.text, line.stretch);
        expect(line.x + left * line.size).toBeGreaterThanOrEqual(10);
        expect(line.x + (left + ink) * line.size).toBeLessThanOrEqual(across - 10);
        expect(line.y - top * line.size).toBeGreaterThanOrEqual(10);
        expect(line.y + bottom * line.size).toBeLessThanOrEqual(down - 10);
      }
    }
  });

  it("gives a production the same poster every time, and different ones to different shows", () => {
    expect(poster("nattland-svenska-teatern", "Nattland")).toEqual(poster("nattland-svenska-teatern", "Nattland"));
    const grounds = new Set(Array.from({ length: 40 }, (_, index) => poster(`x-${index}-kansallisteatteri`, "Kärpäset").ground));
    expect(grounds.size).toBeGreaterThanOrEqual(7);
  });
});

describe("fitLines", () => {
  it("fills the frame by choosing the letter width", () => {
    const fit = fitLines(["Kiltit", "tytöt"], 268, 300, 9);
    expect(fit.height).toBeGreaterThan(290);
    expect(fit.height).toBeLessThanOrEqual(300);
  });
});

describe("splitWord", () => {
  it.each([
    ["Kaksoisolento", 2, "Kaksoi|solento"],
    ["Esikaupungin", 2, "Esikau|pungin"],
    ["Humorlandskampen", 3, "Humor|lands|kampen"],
    ["Rendez-vous", 2, "Rendez-|vous"],
    ["Tuntematon", 2, "Tunte|maton"],
  ])("%s in %i", (word, parts, expected) => {
    expect(splitWord(word, parts)?.join("|")).toBe(expected);
  });

  it("leaves a word with nowhere to break alone", () => {
    expect(splitWord("1984", 2)).toBeNull();
  });
});

describe("posterTitle", () => {
  it.each([
    ["Kärpäset", "Kärpäset"],
    ["Joanna Haartti: Kaksoisolento", "Kaksoisolento"],
    ["Hilma af Klint – Näkymättömästä näkyväksi", "Hilma af Klint"],
    ["COSMIC LATTE [Revisited]", "COSMIC LATTE"],
    ["Par(r)asvaloissa esittää", "Par(r)asvaloissa esittää"],
  ])("%s", (title, expected) => {
    expect(posterTitle(title)).toBe(expected);
  });
});

describe("palettes", () => {
  // Large lettering (3:1); the title is always set in plain type next to the poster too.
  it.each(PALETTES.map((palette) => [`${palette.text} on ${palette.ground} and ${palette.shape}`, palette]))("%s", (_, palette) => {
    expect(contrastRatio(INKS[palette.text], INKS[palette.ground])).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(INKS[palette.text], INKS[palette.shape])).toBeGreaterThanOrEqual(3);
  });
});

describe("photos", () => {
  it("each has its file, photographer and permission", () => {
    for (const photo of Object.values(PHOTOS)) {
      expect(existsSync(join(process.cwd(), "public/photos", photo.file))).toBe(true);
      expect(photo.photographer.trim()).not.toBe("");
      expect(photo.permission.trim()).not.toBe("");
    }
  });
});

describe("design tokens", () => {
  it.each([
    ["ink on paper", TOKENS.ink, TOKENS.paper, 7],
    ["muted ink on paper", TOKENS.inkMuted, TOKENS.paper, 6.5],
    ["muted ink on sunk paper", TOKENS.inkMuted, TOKENS.paperSunk, 5.5],
    ["accent text on paper", TOKENS.accent, TOKENS.paper, 4.5],
    ["button text on accent", TOKENS.onAccent, TOKENS.accent, 4.5],
    ["button text on hover", TOKENS.onAccent, TOKENS.accentStrong, 7],
    ["ink on accent tint", TOKENS.ink, TOKENS.accentTint, 7],
    ["ink on the star panel", TOKENS.ink, TOKENS.sun, 7],
    ["muted ink on a just-saved entry", TOKENS.inkMuted, TOKENS.sun, 4.3],
    ["white on the diary panel", TOKENS.paper, TOKENS.blue, 7],
    ["focus ring on paper (non-text)", TOKENS.focus, TOKENS.paper, 3],
    ["success on paper", TOKENS.success, TOKENS.paper, 4.5],
  ])("%s", (_, foreground, background, minimum) => {
    expect(contrastRatio(foreground, background)).toBeGreaterThanOrEqual(minimum);
  });
});
