/** The ten poster inks. The site around the posters is black and white, so all colour is here. */
export const INKS = {
  red: "#D9211C",
  pink: "#FFB8D2",
  blue: "#1C39C9",
  sky: "#A6DCF7",
  sun: "#FFCB1F",
  green: "#0A5A3C",
  black: "#000000",
  white: "#FFFFFF",
  orange: "#FF7A1A",
  lilac: "#C9B8FF",
} as const;

export type Ink = keyof typeof INKS;

export interface Palette {
  ground: Ink;
  text: Ink;
  /** The circle or arcs, where the layout has them. */
  shape: Ink;
}

/**
 * Three inks per poster. The title may cross the shape, so the text reads on both the
 * ground and the shape (3:1, the large-text minimum; tested). The title is also always set
 * in plain type next to the poster.
 */
export const PALETTES: readonly Palette[] = [
  { ground: "blue", text: "sun", shape: "black" },
  { ground: "sun", text: "red", shape: "white" },
  { ground: "pink", text: "red", shape: "white" },
  { ground: "red", text: "white", shape: "black" },
  { ground: "green", text: "pink", shape: "black" },
  { ground: "black", text: "sun", shape: "red" },
  { ground: "orange", text: "black", shape: "sun" },
  { ground: "sky", text: "blue", shape: "white" },
  { ground: "green", text: "sun", shape: "blue" },
  { ground: "black", text: "pink", shape: "blue" },
  { ground: "sky", text: "green", shape: "sun" },
  { ground: "lilac", text: "black", shape: "orange" },
  { ground: "sun", text: "blue", shape: "pink" },
  { ground: "red", text: "black", shape: "pink" },
  { ground: "green", text: "white", shape: "red" },
  { ground: "lilac", text: "blue", shape: "sun" },
  { ground: "blue", text: "white", shape: "red" },
  { ground: "pink", text: "green", shape: "sun" },
  { ground: "lilac", text: "green", shape: "white" },
  { ground: "sun", text: "black", shape: "orange" },
  { ground: "pink", text: "blue", shape: "sky" },
];
