import Link from "next/link";
import type { ReactNode } from "react";
import { FilterBar, WhenChips } from "@/components/FilterBar";
import { endingText, PosterCard } from "@/components/PosterCard";
import { ProductionCard } from "@/components/ProductionCard";
import { getDictionary } from "@/i18n";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/fi";
import { href } from "@/i18n/paths";
import { type DayCard, endingSoon, groupByDay, premieresSoon, splitRepeats } from "@/lib/catalogue/days";
import { applyFilters, dayStrip, effectiveWhen, filterOptions, parseFilters } from "@/lib/catalogue/filters";
import { getOnStage } from "@/lib/catalogue/queries";
import type { ProductionCard as Card } from "@/lib/catalogue/types";
import { isDayKey } from "@/lib/catalogue/when";
import { formatDayHeading, formatShortDate, formatTime, helsinkiDate } from "@/lib/format";
import { DayStrip } from "./DayStrip";

export type SearchParams = Record<string, string | string[] | undefined>;

interface Context {
  asOf: Date;
  locale: Locale;
  t: Dictionary;
}

/** The programme. `params` is empty for the static front page (src/proxy.ts). */
export async function OnStage({ params, locale, t }: { params: SearchParams; locale: Locale; t: Dictionary }) {
  const { asOf, cards } = await getOnStage();
  const context = { asOf, locale, t };
  const options = filterOptions(cards, asOf);
  const filters = parseFilters(params, options);
  const when = effectiveWhen(filters, options);
  const shown = applyFilters(cards, { ...filters, when }, asOf);
  // Openings and last chances keep their two weeks whatever range the list shows.
  const inWindow = applyFilters(cards, { ...filters, when: undefined }, asOf);
  // A week or two of posters would be an endless page (a show repeats every night): rows there.
  const wall = when !== "week" && when !== "all";

  return (
    <div>
      <DayStrip days={dayStrip(cards, filters, asOf)} filters={filters} when={when} locale={locale} t={t} />
      <WhenChips options={options} filters={filters} locale={locale} t={t} />
      <FilterBar options={options} filters={filters} locale={locale} t={t} />

      <section aria-labelledby="all" className="mt-4">
        <div className="flex flex-wrap items-baseline gap-x-2 text-meta text-ink-muted">
          <h2 id="all" className="font-bold tracking-normal" aria-live="polite">
            {t.home.count(shown.length)}
          </h2>
          {/* Says what the list covers, so it follows the choice rather than a fixed two weeks. */}
          <p>{isDayKey(when) ? formatDayHeading(new Date(`${when}T10:00:00Z`), locale) : t.home.intro[when]}</p>
        </div>
        {shown.length === 0 ? (
          <p className="py-6">{t.home.empty}</p>
        ) : (
          splitRepeats(groupByDay(shown, asOf)).map(({ day, first, again }) => (
            <DaySection key={day.date} date={day.date} relative={day.relative} sample={day.sample} posters={wall ? first : []} rows={wall ? again : day.cards} compact={wall} {...context} />
          ))
        )}
      </section>

      <div className="md:grid md:grid-cols-2 md:gap-x-10">
        <DatedList
          id="ending"
          title={t.home.closingSoon}
          rows={endingSoon(inWindow).map((card) => ({ card, date: card.end, note: card.remaining === 1 ? null : endingText(card, asOf, locale, t) }))}
          more={t.home.moreClosing}
          footer={
            <Link href={`${href(locale, "asetukset")}#kooste`} className="inline-flex min-h-tap items-center">
              {t.digest.homeLink}
            </Link>
          }
          {...context}
        />
        <DatedList
          id="premieres"
          title={t.home.premieres}
          rows={premieresSoon(inWindow, asOf).map((card) => ({ card, date: card.premiere, note: null }))}
          more={t.home.morePremieres}
          {...context}
        />
      </div>

      <section aria-labelledby="diary-invitation" className="ai-panel ai-panel--blue mt-10 -mx-4 space-y-4 md:mx-0 md:p-8">
        <h2 id="diary-invitation" className="ai-panel__title">
          {t.home.diaryTitle(Number(helsinkiDate(asOf).slice(0, 4)))}
        </h2>
        <p className="max-w-measure">{t.home.diaryBody}</p>
        <Link href={href(locale, "paivakirja")} className="ai-btn ai-btn--sun md:max-w-sm">
          {t.home.diaryButton}
        </Link>
      </section>
    </div>
  );
}

interface DaySectionProps extends Context {
  date: string;
  relative: "today" | "tomorrow" | null;
  sample: Date;
  posters: DayCard[];
  rows: DayCard[];
  /** Rows as one line each: shows whose poster is already on the wall above. */
  compact: boolean;
}

function DaySection({ date, relative, sample, posters, rows, compact, asOf, locale, t }: DaySectionProps) {
  const name = relative && (relative === "today" ? t.home.today : t.home.tomorrow);
  const id = `day-${date}`;
  const times = (card: DayCard) => t.production.at(card.times.map((time) => formatTime(time, locale)).join(", "));
  return (
    <section aria-labelledby={id} className="mt-7">
      <h3 id={id} className="mb-3 text-section">
        {name ?? formatDayHeading(sample, locale)}
        {name && <span className="font-normal"> {formatShortDate(sample, locale, asOf)}</span>}
      </h3>
      {posters.length > 0 && (
        <ul className="ai-wall">
          {posters.map((card) => (
            <PosterCard key={card.slug} card={card} times={card.times} asOf={asOf} locale={locale} t={t} />
          ))}
        </ul>
      )}
      {rows.length > 0 && compact && (
        <ul className={`border-t border-rule ${posters.length > 0 ? "mt-4" : ""}`}>
          {rows.map((card) => (
            <li key={card.slug} className="border-b border-rule">
              <Link href={href(locale, "esitys", card.slug)} className="block py-2.5 no-underline hover:underline">
                <span className="font-bold">{card.title}</span>{" "}
                <span className="whitespace-nowrap text-meta">{times(card)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {rows.length > 0 && !compact && (
        <ul className="border-t-2 border-ink md:grid md:grid-cols-2 md:gap-x-10">
          {rows.map((card) => (
            <ProductionCard key={card.slug} card={card} times={card.times} asOf={asOf} locale={locale} t={t} when="time" heading="h4" />
          ))}
        </ul>
      )}
    </section>
  );
}

interface DatedRow {
  card: Card;
  date: Date | null;
  note: string | null;
}

const ROWS_SHOWN = 4;

/** Last performances and openings: the date big, then the show. Four before a "more" toggle. */
function DatedList({
  id,
  title,
  rows,
  more,
  footer,
  asOf,
  locale,
}: Context & { id: string; title: string; rows: DatedRow[]; more: (n: number) => string; footer?: ReactNode }) {
  if (rows.length === 0) return null;
  const list = (items: DatedRow[]) => (
    <ul>
      {items.map(({ card, date, note }) => (
        <li key={card.slug} className="ai-dated">
          <span className="ai-dated__date">{date && formatShortDate(date, locale, asOf, false).replace(/\d{4}$/, "")}</span>
          <span className="min-w-0">
            <Link href={href(locale, "esitys", card.slug)} className="font-bold break-words no-underline hover:underline">
              {card.title}
            </Link>
            <span className="block text-meta text-ink-muted">{card.theatre.name}</span>
            {note && <span className="ai-left block">{note}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
  const rest = rows.slice(ROWS_SHOWN);
  return (
    <section aria-labelledby={id} className="ai-section">
      <h2 id={id} className="ai-section__title">
        {title}
      </h2>
      {list(rows.slice(0, ROWS_SHOWN))}
      {rest.length > 0 && (
        <details className="group">
          <summary className="flex min-h-tap cursor-pointer list-none items-center font-bold underline group-open:hidden [&::-webkit-details-marker]:hidden">
            {more(rest.length)}
          </summary>
          {list(rest)}
        </details>
      )}
      {footer}
    </section>
  );
}

/** The whole front page; the dynamic and the static route both render this. */
export async function HomeBody({ params }: { params: SearchParams }) {
  const { locale, t } = await getDictionary();
  return (
    <div className="ai-wide space-y-3">
      <h1 className="text-display">{t.home.title}</h1>
      <OnStage params={params} locale={locale} t={t} />
    </div>
  );
}
