/* eslint-disable @next/next/no-img-element -- photos are cropped by hand; the optimiser would cost Vercel quota for nothing */
import { poster, type Poster as Art, POSTER_HEIGHT, POSTER_WIDTH } from "@/lib/poster";
import { photoFor } from "@/lib/poster/photos";

/**
 * The generated poster as an inline SVG. Hidden from screen readers: the title is always in
 * plain type next to it. `textLength` holds each line to the sheet even in a fallback font.
 */
export function PosterArt({ art }: { art: Art }) {
  const lines = art.lines.map((line, index) => (
    <text
      key={index}
      x={line.x}
      y={line.y}
      fontSize={line.size}
      textLength={line.length}
      lengthAdjust="spacingAndGlyphs"
      style={{ fontStretch: `${line.stretch}%` }}
    >
      {line.text}
    </text>
  ));
  return (
    <svg viewBox={`0 0 ${art.width} ${art.height}`} aria-hidden="true" className="ai-poster" fill={art.text} style={{ background: art.ground }}>
      {art.circles.map((circle, index) => (
        <circle key={index} {...circle} />
      ))}
      {art.upright ? <g transform={`translate(0 ${art.height}) rotate(-90)`}>{lines}</g> : lines}
    </svg>
  );
}

/** A production's picture: a photo we may use if there is one, else its generated poster. */
export function Poster({ slug, title, height = POSTER_HEIGHT }: { slug: string; title: string; height?: number }) {
  const photo = photoFor(slug);
  if (!photo) return <PosterArt art={poster(slug, title, height)} />;
  return <img src={`/photos/${photo.file}`} alt="" loading="lazy" className="ai-photo" style={{ aspectRatio: `${POSTER_WIDTH} / ${height}` }} />;
}

/** The photographer's name belongs with every photo. */
export function PhotoCredit({ slug, label }: { slug: string; label: (name: string) => string }) {
  const photo = photoFor(slug);
  return photo && <p className="text-meta text-ink-muted">{label(photo.photographer)}</p>;
}
