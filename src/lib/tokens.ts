/**
 * Colour tokens of the poster design (Dec 2026), mirrored in globals.css (@theme): a black
 * and white page, so the colour comes from the posters. Tested for contrast in poster.test.ts.
 */
export const TOKENS = {
  paper: "#FFFFFF",
  paperRaised: "#FFFFFF",
  paperSunk: "#F0F0F0",
  ink: "#000000",
  inkMuted: "#5C5C5C",
  rule: "#CCCCCC",
  ruleStrong: "#000000",
  accent: "#D9211C",
  accentStrong: "#A8130F",
  onAccent: "#FFFFFF",
  accentTint: "#FFB8D2",
  focus: "#1C39C9",
  success: "#0A5A3C",
  blue: "#1C39C9",
  sun: "#FFCB1F",
} as const;
