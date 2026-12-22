import Link from "next/link";
import type { ReactNode } from "react";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/fi";
import { href } from "@/i18n/paths";
import { typeLabel } from "@/lib/catalogue/type-label";
import { durationLabel } from "@/lib/catalogue/duration";
import type { ProductionCard as Card } from "@/lib/catalogue/types";
import { formatPerformance, formatShortDate, formatTime, isoDateTime } from "@/lib/format";
import { Poster } from "./Poster";
import { subtitleText } from "./production/PerformanceList";

/**
 * One programme row: a small poster, the title, where and when.
 * Under a day heading (`when="time"`) the date is already said, so only the time shows.
 */
export function ProductionCard({
  card,
  asOf,
  locale,
  t,
  showTheatre = true,
  when = "date",
  heading = "h3",
  note,
  times,
  children,
}: {
  card: Card;
  asOf: Date;
  locale: Locale;
  t: Dictionary;
  showTheatre?: boolean;
  when?: "date" | "time";
  heading?: "h3" | "h4";
  note?: string;
  /** Under a day heading: every start that day, "klo 11.00, 12.00, 13.00". */
  times?: Date[];
  /** Extra controls under the card, e.g. "Poista listalta" on the watchlist. */
  children?: ReactNode;
}) {
  const Title = heading;
  // KOM's only stage is called "KOM-teatteri": don't print the name twice.
  const stage = card.stage === card.theatre.name ? null : card.stage;
  const where = [showTheatre ? card.theatre.name : null, stage].filter(Boolean).join(" · ");
  const type = typeLabel(card.type, t);
  const duration = durationText(card, t);
  const status = statusText(card, t);
  // Finnish is the default and goes unsaid; anything else is worth knowing before clicking.
  const language = [
    ...card.languages.filter((code) => code !== "fi").map((code) => t.production.spokenIn[code] ?? t.languages[code] ?? code),
    subtitleText(card.subtitleLangs, t),
  ].filter(Boolean);
  return (
    <li className="flex gap-3 border-b border-rule py-4">
      <div className="w-20 shrink-0 self-start">
        <Poster slug={card.slug} title={card.title} />
      </div>
      <div className="min-w-0 space-y-1">
        <Title className="text-card">
          <Link
            href={href(locale, "esitys", card.slug)}
            className="break-words no-underline hover:underline"
          >
            {card.title}
          </Link>
        </Title>
        {where && <p>{where}</p>}
        <p className="text-meta text-ink-muted">
          {card.next && (
            <time dateTime={isoDateTime(card.next)} className="font-bold text-ink">
              {when === "time"
                ? t.production.at((times ?? [card.next]).map((time) => formatTime(time, locale)).join(", "))
                : formatPerformance(card.next, locale, asOf)}
            </time>
          )}
          {!card.next && status}
          {[type, duration].filter(Boolean).map((fact, index) => (
            <span key={index}>
              {(index > 0 || card.next || status) && " · "}
              {fact}
            </span>
          ))}
        </p>
        {language.length > 0 && <p className="text-meta text-ink-muted">{language.join(" · ")}</p>}
        {card.closingSoon && card.end && (
          <p className="ai-badge ai-badge--urgent">
            {t.production.ends} {formatShortDate(card.end, locale, asOf, false)}
          </p>
        )}
        {note && <p className="text-meta font-bold">{note}</p>}
        {children}
      </div>
    </li>
  );
}

/** For a card without a next date: "Tulossa", or "Esitetty 2024" once it has played. */
export function statusText(card: Card, t: Dictionary): string | null {
  if (card.phase === "upcoming") return t.production.upcoming;
  return card.year ? t.production.performedIn(card.year) : null;
}

/** "2 t 30 min, väliaika": the running time in the reader's language. */
function durationText(card: Card, t: Dictionary): string | null {
  return durationLabel(card.duration, t.production);
}
