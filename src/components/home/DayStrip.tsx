import type { Locale } from "@/i18n/config";
import { INTL_LOCALE } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/fi";
import { href } from "@/i18n/paths";
import { type Filters, filterQuery, type StripDay } from "@/lib/catalogue/filters";
import { isDayKey, type When } from "@/lib/catalogue/when";
import { formatDayHeading } from "@/lib/format";

const MAX_DOTS = 4;

/** The next two weeks at a glance: a dot per show, dark days grey. Plain links, no JavaScript. */
export function DayStrip({ days, filters, when, locale, t }: { days: StripDay[]; filters: Filters; when: When; locale: Locale; t: Dictionary }) {
  if (days.every((day) => day.shows === 0)) return null;
  return (
    <nav aria-label={t.home.pickDay}>
      <ul className="ai-days">
        {days.map(({ date, shows }) => {
          const noon = new Date(`${date}T10:00:00Z`);
          const label = `${formatDayHeading(noon, locale)}, ${t.home.dayShows(shows)}`;
          const face = (
            <>
              <span aria-hidden="true" className="ai-day__name">
                {new Intl.DateTimeFormat(INTL_LOCALE[locale], { timeZone: "UTC", weekday: "short" }).format(noon)}
              </span>
              <span aria-hidden="true" className="ai-day__number">
                {Number(date.slice(8))}
              </span>
              <span aria-hidden="true" className="ai-day__dots">
                {Array.from({ length: Math.min(shows, MAX_DOTS) }, (_, index) => (
                  <i key={index} />
                ))}
              </span>
              <span className="sr-only">{label}</span>
            </>
          );
          return (
            <li key={date}>
              {shows > 0 && isDayKey(date) ? (
                <a href={`${href(locale)}${filterQuery(filters, { when: date })}`} rel="nofollow" className="ai-day" aria-current={when === date ? "true" : undefined}>
                  {face}
                </a>
              ) : (
                <span className="ai-day ai-day--dark">{face}</span>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
