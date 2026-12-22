import Link from "next/link";
import { PhotoCredit, Poster } from "@/components/Poster";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/fi";
import { href } from "@/i18n/paths";
import type { ProductionCard } from "@/lib/catalogue/types";
import { formatPerformance, formatShortDate, formatTime, isoDateTime } from "@/lib/format";
import { statusText } from "./ProductionCard";

/** From this many performances left on, the count is worth saying. */
const FEW_LEFT = 5;

/** "3 esitystä jäljellä" near the end of a run, else "Päättyy 3.1." where that's known. */
export function endingText(card: ProductionCard, asOf: Date, locale: Locale, t: Dictionary): string | null {
  if (!card.next || !card.performed) return null;
  if (card.remaining !== null && card.remaining <= FEW_LEFT) return t.home.left(card.remaining);
  return card.closingSoon && card.end ? `${t.production.ends} ${formatShortDate(card.end, locale, asOf, false)}` : null;
}

/** One show on the poster wall: poster, time, title, theatre. The whole card is one link. */
export function PosterCard({
  card,
  times,
  heading: Title = "h4",
  showTheatre = true,
  asOf,
  locale,
  t,
}: {
  card: ProductionCard;
  /** Under a day heading: every start that day. Without it, the next date is shown. */
  times?: Date[];
  heading?: "h3" | "h4";
  showTheatre?: boolean;
  asOf: Date;
  locale: Locale;
  t: Dictionary;
}) {
  const when = times
    ? t.production.at(times.map((time) => formatTime(time, locale)).join(", "))
    : // Date and time each stay whole when the narrow card wraps them.
      card.next && formatPerformance(card.next, locale, asOf).replace(" klo ", " klo\u00a0");
  const ending = endingText(card, asOf, locale, t);
  return (
    <li className="ai-wall__item">
      <Poster slug={card.slug} title={card.title} />
      <div className="ai-wall__text">
        {card.next && when ? (
          <time dateTime={isoDateTime(card.next)} className="font-bold">
            {when}
          </time>
        ) : (
          <span className="text-meta">{statusText(card, t)}</span>
        )}
        <Title className="ai-wall__title">
          <Link href={href(locale, "esitys", card.slug)}>{card.title}</Link>
        </Title>
        {showTheatre && <p className="text-meta text-ink-muted">{card.theatre.name}</p>}
        {ending && <p className="ai-left">{ending}</p>}
        <PhotoCredit slug={card.slug} label={t.production.photoBy} />
      </div>
    </li>
  );
}
