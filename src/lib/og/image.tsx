import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { type Poster as Art, poster } from "@/lib/poster";
import { measure } from "@/lib/poster/fit";
import { TOKENS } from "@/lib/tokens";
import { OG_SIZE } from "./size";

/** One render per day at most: the CDN keeps it, and a stale poster for a day is harmless. */
const CACHE_CONTROL = "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800";

const FONT_DIR = join(process.cwd(), "src/app/fonts/og");

/** Poster lettering at these widths; a line takes the nearest and is scaled the last few percent. */
const CUTS = [62, 80, 100, 125];

/** Static TTF cuts: next/og reads neither woff2 nor font axes (src/app/fonts/build-archivo.py). */
async function fonts() {
  const load = (file: string) => readFile(join(FONT_DIR, file));
  const [medium, bold, ...cuts] = await Promise.all([
    load("archivo-100-500.ttf"),
    load("archivo-100-700.ttf"),
    ...CUTS.map((cut) => load(`archivo-${cut}-800.ttf`)),
  ]);
  const style = "normal" as const;
  return [
    { name: "Archivo", data: medium, weight: 500 as const, style },
    { name: "Archivo", data: bold, weight: 700 as const, style },
    ...cuts.map((data, index) => ({ name: `Archivo ${CUTS[index]}`, data, weight: 800 as const, style })),
  ];
}

/** Long titles step down so they stay within the panel ("Mumindalens sagostund: …" is 63). */
export function titleSize(title: string): number {
  if (title.length <= 18) return 84;
  if (title.length <= 36) return 68;
  if (title.length <= 70) return 54;
  return 44;
}

/** From the top of a line box to its baseline at line-height 1, in em (Archivo: 0.878 up, 0.21 down). */
const BASELINE = (1 - (0.878 + 0.21)) / 2 + 0.878;

/** The page's poster in boxes next/og can draw. It reads "left top" as an origin; "0 0" silently means the centre. */
function PosterSheet({ art, width }: { art: Art; width: number }) {
  const scale = width / art.width;
  const height = art.height * scale;
  return (
    <div style={{ position: "relative", display: "flex", width, height, overflow: "hidden", background: art.ground, color: art.text }}>
      {art.circles.map((circle, index) => (
        <div
          key={index}
          style={{
            position: "absolute",
            left: (circle.cx - circle.r) * scale,
            top: (circle.cy - circle.r) * scale,
            width: circle.r * 2 * scale,
            height: circle.r * 2 * scale,
            borderRadius: "50%",
            background: circle.fill,
          }}
        />
      ))}
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          display: "flex",
          width: art.upright ? height : width,
          height: art.upright ? width : height,
          ...(art.upright ? { transformOrigin: "left top", transform: `translate(0px, ${height}px) rotate(-90deg)` } : {}),
        }}
      >
        {art.lines.map((line, index) => {
          const cut = CUTS.reduce((best, candidate) => (Math.abs(candidate - line.stretch) < Math.abs(best - line.stretch) ? candidate : best));
          const natural = measure(line.text, cut).advance * line.size;
          return (
            <div
              key={index}
              style={{
                position: "absolute",
                left: line.x * scale,
                top: (line.y - BASELINE * line.size) * scale,
                display: "flex",
                whiteSpace: "pre",
                fontFamily: `Archivo ${cut}`,
                fontSize: line.size * scale,
                lineHeight: 1,
                transformOrigin: "left top",
                transform: `scaleX(${line.length / natural})`,
              }}
            >
              {line.text}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export interface Card {
  kicker: string;
  title: string;
  foot: string | null;
  /** What picks the poster: a production's slug, or the site's own card without one. */
  seed: string;
}

/** The poster on the left as on the page, the facts in plain type on the right. No photos. */
function ShareCard({ kicker, title, foot, seed }: Card) {
  const posterWidth = Math.round(OG_SIZE.height * 0.75);
  return (
    <div style={{ display: "flex", width: "100%", height: "100%", background: TOKENS.paper, color: TOKENS.ink, fontFamily: "Archivo", fontWeight: 500 }}>
      <PosterSheet art={poster(seed, title)} width={posterWidth} />
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: OG_SIZE.width - posterWidth, padding: "48px 56px" }}>
        <div style={{ display: "flex", fontSize: 32, fontWeight: 700, color: TOKENS.accent }}>{kicker}</div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontFamily: "Archivo 80", fontWeight: 800, fontSize: titleSize(title), lineHeight: 1.02, letterSpacing: "-0.01em" }}>{title}</div>
          {foot && <div style={{ display: "flex", marginTop: 24, fontSize: 32, lineHeight: 1.3 }}>{foot}</div>}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", borderTop: `4px solid ${TOKENS.ink}`, paddingTop: 20 }}>
          <div style={{ display: "flex", fontFamily: "Archivo 125", fontWeight: 800, fontSize: 44, letterSpacing: "-0.04em" }}>Aitio</div>
          <div style={{ display: "flex", fontSize: 30, fontWeight: 700 }}>omaaitio.fi</div>
        </div>
      </div>
    </div>
  );
}

export async function cardImage(card: Card): Promise<ImageResponse> {
  return new ImageResponse(<ShareCard {...card} />, {
    ...OG_SIZE,
    fonts: await fonts(),
    headers: { "Cache-Control": CACHE_CONTROL },
  });
}

export interface WallItem {
  slug: string;
  title: string;
  /** Stars as text ("★★★½"); empty when unrated. */
  stars: string;
}

const WALL = { width: 1080, height: 1350 };
const MAX_ON_WALL = 12;

/** Star shapes as an image: Archivo has no ★. */
function starRow(stars: string, size: number) {
  const path = "M12 1.8l3.1 6.6 7.2.9-5.3 5 1.4 7.1L12 17.9l-6.4 3.5L7 14.3l-5.3-5 7.2-.9z";
  const star = (width: number) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} 24" width="${width}" height="24"><path fill="${TOKENS.ink}" d="${path}"/></svg>`;
  const full = [...stars].filter((char) => char === "★").length;
  const widths = [...new Array<number>(full).fill(24), ...(stars.includes("½") ? [12] : [])];
  return widths.map((width, index) => (
    // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- drawn by next/og, never sent as HTML
    <img key={index} src={`data:image/svg+xml,${encodeURIComponent(star(width))}`} width={(size * width) / 24} height={size} />
  ));
}

/** A year of theatre as one 4:5 picture: the year, then a poster per show with its stars. */
export async function yearWallImage(year: number, summary: string, items: WallItem[]): Promise<ImageResponse> {
  const shown = items.slice(0, MAX_ON_WALL);
  // As few columns as fit, so four shows are large and twelve still fit under the year.
  const columns = shown.length <= 2 ? 2 : shown.length <= 4 ? 2 : shown.length <= 6 ? 3 : 4;
  const gap = 24;
  const rows = Math.ceil(shown.length / columns);
  const byWidth = (WALL.width - 2 * 56 - gap * (columns - 1)) / columns;
  const byHeight = ((WALL.height - 420) / rows - 46) * 0.75;
  const width = Math.floor(Math.min(byWidth, byHeight));
  return new ImageResponse(
    (
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: "100%", height: "100%", padding: 56, background: TOKENS.paper, color: TOKENS.ink, fontFamily: "Archivo", fontWeight: 700 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
          <div style={{ display: "flex", fontFamily: "Archivo 100", fontWeight: 800, fontSize: 250, lineHeight: 0.8, letterSpacing: "-0.04em" }}>{year}</div>
          <div style={{ display: "flex", fontSize: 40 }}>{summary}</div>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: `20px ${gap}px` }}>
          {shown.map((item, index) => (
            <div key={index} style={{ display: "flex", flexDirection: "column", width }}>
              <PosterSheet art={poster(item.slug, item.title)} width={width} />
              <div style={{ display: "flex", height: 26, marginTop: 8 }}>{starRow(item.stars, 26)}</div>
            </div>
          ))}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", borderTop: `5px solid ${TOKENS.ink}`, paddingTop: 20 }}>
          <div style={{ display: "flex", fontFamily: "Archivo 125", fontWeight: 800, fontSize: 52, letterSpacing: "-0.04em" }}>Aitio</div>
          <div style={{ display: "flex", fontSize: 34 }}>omaaitio.fi</div>
        </div>
      </div>
    ),
    { ...WALL, fonts: await fonts(), headers: { "Cache-Control": "private, no-store" } },
  );
}
