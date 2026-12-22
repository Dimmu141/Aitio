import { notFound } from "next/navigation";
import { Badge, BadgeRow } from "@/components/Badge";
import { buttonSecondary } from "@/components/ui";
import { ExternalLink } from "@/components/ExternalLink";
import { AudienceSection } from "@/components/production/AudienceSection";
import { CreditList } from "@/components/production/CreditList";
import { CriticLinks } from "@/components/production/CriticLinks";
import { PerformanceList, subtitleText } from "@/components/production/PerformanceList";
import { SeenPanel } from "@/components/production/SeenPanel";
import { PhotoCredit, Poster } from "@/components/Poster";
import { RunProgress } from "@/components/production/RunProgress";
import Link from "next/link";
import { getDictionary } from "@/i18n";
import type { Dictionary } from "@/i18n/dictionaries/fi";
import type { Locale } from "@/i18n/config";
import { href } from "@/i18n/paths";
import { watchAction } from "@/lib/actions";
import { posterFoot } from "@/lib/catalogue/credits";
import { durationLabel, parseDuration } from "@/lib/catalogue/duration";
import { getAllSlugs, getProduction, type ProductionPage } from "@/lib/catalogue/queries";
import { withPlaceholder } from "@/lib/static-params";
import { formatPerformance, formatShortDate } from "@/lib/format";
import { productionJsonLd, serializeJsonLd } from "@/lib/jsonld";
import { pageMetadata } from "@/lib/metadata";
import { typeLabel } from "@/lib/catalogue/type-label";
import { absoluteUrl } from "@/lib/site";
import { sourceLanguage } from "@/scrapers/theatres";

/**
 * Fully static: a slug the build didn't know waits for its complete render instead of
 * getting the fallback shell, so an unknown slug is a real HTTP 404, not a 200.
 */
export const ensureStatic = "navigation";

export async function generateStaticParams() {
  const { productions } = await getAllSlugs();
  return withPlaceholder(productions.map(({ slug }) => ({ slug })));
}

function describe(page: ProductionPage, locale: Locale, t: Dictionary): string {
  const where = [page.theatre.name, page.stage].filter(Boolean).join(", ");
  const when = page.next
    ? `${t.production.nextPerformance}: ${formatPerformance(page.next, locale, page.asOf)}.`
    : page.phase === "upcoming"
      ? `${t.production.upcoming}.`
      : page.year
        ? `${t.production.performedIn(page.year)}.`
        : "";
  return [typeLabel(page.type, t), `${where}. ${when}`].filter(Boolean).join(" · ").trim();
}

export async function generateMetadata({ params }: PageProps<"/[locale]/esitys/[slug]">) {
  const { slug } = await params;
  const { locale, t } = await getDictionary();
  const page = await getProduction(slug);
  if (!page) return {};
  return pageMetadata({
    locale,
    section: "esitys",
    slug,
    title: `${page.title} – ${page.theatre.name}`,
    description: describe(page, locale, t),
  });
}

/** Lower than the 3:4 card, so the facts start on a phone's first screen. */
const PAGE_POSTER_HEIGHT = 320;

function hostname(url: string): string {
  return new URL(url).hostname.replace(/^www\./, "");
}

export default async function ProductionRoute({ params }: PageProps<"/[locale]/esitys/[slug]">) {
  const { slug } = await params;
  const { locale, t } = await getDictionary();
  const page = await getProduction(slug);
  if (!page) notFound();

  const jsonLd = productionJsonLd(page, absoluteUrl(href(locale, "esitys", slug)));
  const foot = posterFoot(page.credits, t.production);
  const rowTickets = page.performances.some((row) => row.ticketUrl);

  return (
    <article className="ai-wide ai-show">
      <div className="ai-show__poster">
        <Poster slug={page.slug} title={page.title} height={PAGE_POSTER_HEIGHT} />
        <PhotoCredit slug={page.slug} label={t.production.photoBy} />
      </div>
      <div className="min-w-0">
      <header>
        <h1 className="text-display">{page.title}</h1>
        {foot && <p className="mt-2">{foot}</p>}
        <p className="ai-facts">
          <Link href={href(locale, "teatteri", page.theatre.slug)}>{page.theatre.name}</Link>
          {[page.stage === page.theatre.name ? null : page.stage, durationLabel(parseDuration(page.durationText), t.production, true)]
            .filter(Boolean)
            .map((fact) => ` · ${fact}`)}
        </p>
        <BadgeRow>
          {page.closingSoon && (
            <Badge variant="urgent">{t.home.closingSoon}</Badge>
          )}
          {typeLabel(page.type, t) && <Badge>{typeLabel(page.type, t)}</Badge>}
          {page.phase === "upcoming" && <Badge variant="quiet">{t.production.upcoming}</Badge>}
          {page.year && <Badge variant="quiet">{t.production.performedIn(page.year)}</Badge>}
          {page.languages.map((code) => (
            <Badge key={code} title={`${t.production.language}: ${t.languages[code] ?? code}`}>
              {t.production.spokenIn[code] ?? t.languages[code] ?? code}
            </Badge>
          ))}
          {subtitleText(page.subtitleLangs, t) && <Badge>{subtitleText(page.subtitleLangs, t)}</Badge>}
        </BadgeRow>
      </header>

      <div className="mt-6">
        <RunProgress
          progress={page.progress}
          premiere={page.premiereDate}
          end={page.end}
          next={page.next}
          remaining={page.performances.length}
          fullSchedule={page.fullSchedule}
          asOf={page.asOf}
          locale={locale}
          t={t}
        />
      </div>

      {/* Nothing to have seen before the first performance. */}
      {page.started && <SeenPanel slug={page.slug} locale={locale} t={t} />}

      <div className="ai-actions my-6">
        {(page.next || page.phase === "upcoming") && (
          <form action={watchAction} className="contents">
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="slug" value={page.slug} />
            <button type="submit" className={buttonSecondary}>
              <span aria-hidden="true">☆</span> {t.watch.add}
            </button>
          </form>
        )}
        {page.next && page.ticketUrl && !rowTickets && (
          <ExternalLink href={page.ticketUrl} hint={t.production.externalLink} className={buttonSecondary}>
            {t.production.buyTickets}
          </ExternalLink>
        )}
      </div>

      <PerformanceList rows={page.performances} slug={page.slug} asOf={page.asOf} locale={locale} t={t} />
      <AudienceSection ratings={page.ratings} tags={page.tags} reviews={page.reviews} locale={locale} t={t} />
      <CriticLinks critics={page.critics} blogs={page.blogs} features={page.features} locale={locale} t={t} />
      <CreditList credits={page.credits} sourceLanguage={sourceLanguage(page.theatre.slug)} locale={locale} t={t} />

      <p className="ai-source">
        {t.production.sourceLine}:{" "}
        <ExternalLink href={page.sourceUrl} hint={t.production.externalLink}>
          {hostname(page.sourceUrl)}
        </ExternalLink>{" "}
        · {t.production.checked} {formatShortDate(page.checkedAt, locale, page.asOf, false)}
      </p>

      {jsonLd.length > 0 && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />
      )}
      </div>
    </article>
  );
}
