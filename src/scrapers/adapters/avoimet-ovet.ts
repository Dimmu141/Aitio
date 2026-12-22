import * as cheerio from "cheerio";
import { politeFetch } from "../http";
import { mapRoleText } from "../roles";
import { cleanText, helsinkiToUtc, languageCodes, personName, slugify } from "../text";
import {
  rawProductionDetailSchema,
  rawProductionSchema,
  type CreditRoleName,
  type RawCredit,
  type RawPerformance,
  type RawProduction,
  type RawProductionDetail,
  type SourceAdapter,
} from "../types";

/**
 * Teatteri Avoimet Ovet: an Elementor site whose productions are plain WordPress pages.
 * Since December 2026 the programme is in The Events Calendar, whose public REST API lists
 * every upcoming performance with its full date, so it is both the list and the schedule
 * (the old calendar page's `data-events` JSON is gone). An event's description links to the
 * production's page ("Lue lisää") and to the ticket shop; we keep the ticket link and never
 * fetch it. Guest stand-up nights have no page of their own and are grouped by title.
 */
const BASE = "https://www.avoimetovet.fi";
export const CALENDAR_URL = `${BASE}/kalenteri/`;
const DEFAULT_STAGE = "Teatteri Avoimet Ovet";
const TICKET_HOSTS = /lippu\.fi|tiketti\.fi|ticketmaster|eventim|holvi\.com/i;
const OWN_HOST = /^(?:www\.)?avoimetovet\.fi$/;
const PER_PAGE = 50;
/** The season has been 50–75 events; a runaway page count means something is wrong. */
const MAX_PAGES = 10;

/** Upcoming events, or everything from `from` (YYYY-MM-DD) on, so test fixtures stay put. */
export function eventsUrl(page: number, from?: string): string {
  return `${BASE}/wp-json/tribe/events/v1/events?per_page=${PER_PAGE}&page=${page}${from ? `&start_date=${from}` : ""}`;
}

export interface CalendarEvent {
  title: string;
  startsAt: Date;
  /** Slug of the production's own page, or null for a guest night without one. */
  page: string | null;
  ticketUrl?: string;
  visiting: boolean;
}

/** The text of an HTML snippet: titles come with entities ("Sutela &#038; Salminen"). */
function plainText(html: string): string {
  return cleanText(cheerio.load(`<div>${html}</div>`)("div").text());
}

/** "https://avoimetovet.fi/Carola" and "https://www.avoimetovet.fi/carola/" are one page. */
function pageSlug(url: string): string | null {
  if (!URL.canParse(url)) return null;
  const { host, pathname } = new URL(url);
  const segments = pathname.split("/").filter(Boolean);
  // One segment only: images, single events and the calendar are not production pages.
  if (!OWN_HOST.test(host) || segments.length !== 1 || segments[0] === "kalenteri") return null;
  return decodeURIComponent(segments[0]).toLowerCase();
}

function linksOf(descriptionHtml: string): string[] {
  const $ = cheerio.load(descriptionHtml);
  return $("a[href]")
    .map((_, element) => $(element).attr("href") ?? "")
    .get();
}

function isTicketLink(url: string): boolean {
  return URL.canParse(url) && TICKET_HOSTS.test(new URL(url).host);
}

/** One page of the API. `start_date` is Helsinki wall clock, "2027-01-12 18:00:00". */
export function parseEvents(json: string): { events: CalendarEvent[]; pages: number } {
  const data = JSON.parse(json) as { events?: unknown; total_pages?: unknown };
  if (!Array.isArray(data.events)) throw new Error("the events API returned no event list");
  const events = (data.events as Array<Record<string, unknown>>).flatMap((item): CalendarEvent[] => {
    const start = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})/.exec(String(item.start_date ?? ""));
    const title = plainText(String(item.title ?? ""));
    if (!start || !title) return [];
    const links = linksOf(String(item.description ?? ""));
    const categories = Array.isArray(item.categories) ? (item.categories as Array<{ name?: unknown }>) : [];
    return [
      {
        title,
        startsAt: helsinkiToUtc(start[1], start[2]),
        page: links.map(pageSlug).find((slug) => slug !== null) ?? null,
        ticketUrl: links.find(isTicketLink),
        visiting: categories.some((category) => /vierailu/i.test(String(category.name ?? ""))),
      },
    ];
  });
  return {
    events: events.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime()),
    pages: typeof data.total_pages === "number" ? data.total_pages : 1,
  };
}

/** "Soteorpo ENSI-ILTA", "Kuiskaaja + Tekijät tutuiksi -keskustelu (K18)" → the title alone. */
export function baseTitle(eventTitle: string): string {
  return cleanText(
    eventTitle
      .replace(/\([^)]*\)/g, "")
      .replace(/\b(?:ENSI-ILTA|ENNAKKO)\b|\bVIIMEINEN\s+(?:NÄYTÄNTÖ|ESITYS)/g, "")
      .replace(/\s\+\s.*\btutui?ksi\b.*$/i, ""),
  );
}

/** Events without a page of their own are grouped by title instead. */
function eventKey(event: CalendarEvent): string {
  return event.page ?? slugify(baseTitle(event.title));
}

export function eventsFor(events: CalendarEvent[], ref: Pick<RawProduction, "externalId">): CalendarEvent[] {
  return events.filter((event) => eventKey(event) === ref.externalId);
}

function mostCommon<T>(values: T[]): T {
  const counts = new Map<T, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
}

/** One production per production page in the calendar, plus one per title for guest nights. */
export function parseList(events: CalendarEvent[]): RawProduction[] {
  const groups = new Map<string, CalendarEvent[]>();
  for (const event of events) {
    const key = eventKey(event);
    if (key) groups.set(key, [...(groups.get(key) ?? []), event]);
  }
  return [...groups.entries()].map(([externalId, group]) =>
    rawProductionSchema.parse({
      externalId,
      title: mostCommon(group.map((event) => baseTitle(event.title))),
      url: group[0].page ? `${BASE}/${group[0].page}/` : CALENDAR_URL,
      // Single events are filed in the wrong category now and then, so the majority decides.
      isVisiting: mostCommon(group.map((event) => event.visiting)),
    }),
  );
}

function performancesOf(events: CalendarEvent[]): RawPerformance[] {
  const byTime = new Map<number, RawPerformance>();
  for (const event of events) {
    byTime.set(event.startsAt.getTime(), { startsAt: event.startsAt, stage: DEFAULT_STAGE, ticketUrl: event.ticketUrl });
  }
  return [...byTime.values()];
}

function premiereOf(events: CalendarEvent[]): Date | undefined {
  const premiere = events.find((event) => /ENSI-ILTA/i.test(event.title))?.startsAt;
  if (!premiere) return undefined;
  const [year, month, day] = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Helsinki" })
    .format(premiere)
    .split("-")
    .map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

/** Producers, poster and photo credits, teacher's guides: not artistic credits. */
const SKIPPED_ROLES = /tuotanto|^pr$|juliste|kuva|graafikko|opas\b|lärarhandledning/i;

/**
 * Labels mapRoleText misreads on this site: "Näyttelijät", "Esiintyjät", the typo
 * "esnsemble", "Lapsen ääni" (a voice part, not sound design), "alkuperäisromaani".
 */
const ROLE_OVERRIDES: Array<[RegExp, CreditRoleName]> = [
  [/näyttelij|esiintyj|nsemble|(?:^|\s)ääni$/i, "CAST"],
  [/alkuperäis/i, "WRITER"],
];

function rolesFor(roleText: string): CreditRoleName[] {
  const override = ROLE_OVERRIDES.find(([pattern]) => pattern.test(roleText));
  return override ? [override[1]] : mapRoleText(roleText);
}

/**
 * Lines like "dramatisointi ja ohjaus <strong>Hanna Kirjavainen</strong>" or
 * "rooleissa <strong>A</strong> ja <strong>B</strong>": a short role label, then only
 * bold names and separators. Body text has bold names too, but with prose around them.
 */
export function creditsFromLine(fragmentHtml: string): RawCredit[] {
  const $ = cheerio.load(`<div>${fragmentHtml}</div>`);
  const text = cleanText($("div").text());
  const names = $("strong")
    .map((_, element) => cleanText($(element).text()))
    .get()
    .filter((name) => /\p{L}/u.test(name));
  if (names.length === 0) return [];
  const start = text.indexOf(names[0]);
  const roleText = cleanText(text.slice(0, start));
  if (!/^\p{L}[\p{L}\s/.,-]{1,60}$/u.test(roleText) || SKIPPED_ROLES.test(roleText)) return [];
  let rest = text.slice(start);
  for (const name of names) rest = rest.replace(name, " ");
  if (!/^(?:[\s,&]|\bja\b|\boch\b)*$/.test(rest)) return [];
  const roles = rolesFor(roleText);
  if (roles.length === 0) return [];
  return names
    .map((name) => personName(name))
    .filter((name): name is string => name !== null)
    .map((name) => ({ name, roleText, roles }));
}

function parseCredits($: cheerio.CheerioAPI): RawCredit[] {
  const credits: RawCredit[] = [];
  $('[data-elementor-type="wp-page"] .elementor-widget-text-editor p').each((_, element) => {
    for (const fragment of ($(element).html() ?? "").split(/<br\s*\/?>/i)) {
      credits.push(...creditsFromLine(fragment));
    }
  });
  return credits;
}

function pageTitle($: cheerio.CheerioAPI, fallback: string): string {
  const og = cleanText(($('meta[property="og:title"]').attr("content") ?? "").replace(/\s*\|\s*Teatteri Avoimet Ovet$/, ""));
  if (!og) return fallback;
  // The page says "Carola" where the calendar has "Carola – kielletyt leikit".
  return fallback.startsWith(`${og} –`) ? fallback : og;
}

/** The tagline after the title ("Monologinäytelmä vallasta…"), only to classify, never stored. */
function taglineOf($: cheerio.CheerioAPI): string | undefined {
  const headings = $('[data-elementor-type="wp-page"]').find("h1, h2").toArray();
  const afterTitle = headings.slice(headings.findIndex((element) => element.tagName === "h1") + 1);
  const tagline = afterTitle
    .filter((element) => element.tagName === "h2")
    .map((element) => cleanText($(element).text()))
    .find((text) => text.length > 0 && !/\d/.test(text));
  return tagline || undefined;
}

/** "Kesto n. 2 h 10 min sis. väliajan. Myöhästyneet…" → "n. 2 h 10 min sis. väliajan". */
function durationOf($: cheerio.CheerioAPI): string | undefined {
  const paragraph = $('[data-elementor-type="wp-page"] p')
    .map((_, element) => cleanText($(element).text()))
    .get()
    .find((text) => /^kesto\s/i.test(text));
  if (!paragraph) return undefined;
  const value = paragraph.replace(/^(?:kesto\s+)+/i, "").split(/\.\s+(?=\p{Lu})/u)[0];
  return cleanText(value.replace(/\.$/, "")) || undefined;
}

/** "Esitys on ruotsiksi suomenkielisillä osioilla." → ["sv", "fi"]; Finnish otherwise. */
function languagesOf($: cheerio.CheerioAPI): string[] {
  const text = cleanText($('[data-elementor-type="wp-page"]').text());
  const sentence = /Esitys on (\p{L}+ksi[^.]*)/u.exec(text)?.[1];
  const codes = sentence ? languageCodes(sentence) : [];
  return codes.length > 0 ? codes : ["fi"];
}

function ticketLinkOf($: cheerio.CheerioAPI): string | undefined {
  return $('[data-elementor-type="wp-page"] a[href]')
    .map((_, element) => $(element).attr("href") ?? "")
    .get()
    .find(isTicketLink);
}

function scheduleFacts(events: CalendarEvent[]) {
  const performances = performancesOf(events);
  return {
    stage: DEFAULT_STAGE,
    premiereDate: premiereOf(events),
    runStart: performances[0]?.startsAt,
    runEnd: performances.at(-1)?.startsAt,
    performances,
    subtitleLangs: [],
    criticReviews: [],
    performancesPartial: false,
  };
}

/** A production page plus its calendar events. */
export function parseDetail(html: string, ref: RawProduction, events: CalendarEvent[]): RawProductionDetail {
  const $ = cheerio.load(html);
  return rawProductionDetailSchema.parse({
    externalId: ref.externalId,
    title: pageTitle($, ref.title),
    url: ref.url,
    subtitle: taglineOf($),
    durationText: durationOf($),
    ticketUrl: ticketLinkOf($),
    languages: languagesOf($),
    credits: parseCredits($),
    isVisiting: ref.isVisiting,
    ...scheduleFacts(eventsFor(events, ref)),
  });
}

/** A guest night with no page of its own: everything we know is in the calendar. */
export function detailFromCalendar(ref: RawProduction, events: CalendarEvent[]): RawProductionDetail {
  const own = eventsFor(events, ref);
  return rawProductionDetailSchema.parse({
    externalId: ref.externalId,
    title: ref.title,
    url: ref.url,
    ticketUrl: own.find((event) => event.ticketUrl)?.ticketUrl,
    languages: ["fi"],
    credits: [],
    isVisiting: ref.isVisiting,
    ...scheduleFacts(own),
  });
}

/** The calendar covers every production: fetch it once per run. */
let calendarCache: { fetchedAt: number; events: Promise<CalendarEvent[]> } | null = null;
const CALENDAR_TTL_MS = 10 * 60_000;

async function fetchCalendar(): Promise<CalendarEvent[]> {
  const first = parseEvents(await politeFetch(eventsUrl(1)));
  if (first.pages > MAX_PAGES) throw new Error(`the events API claims ${first.pages} pages`);
  const events = [...first.events];
  for (let page = 2; page <= first.pages; page += 1) events.push(...parseEvents(await politeFetch(eventsUrl(page))).events);
  return events;
}

function calendar(): Promise<CalendarEvent[]> {
  if (!calendarCache || Date.now() - calendarCache.fetchedAt > CALENDAR_TTL_MS) {
    const events = fetchCalendar();
    events.catch(() => {
      calendarCache = null;
    });
    calendarCache = { fetchedAt: Date.now(), events };
  }
  return calendarCache.events;
}

export const avoimetOvetAdapter: SourceAdapter = {
  id: "avoimet-ovet",
  async fetchProductions() {
    return parseList(await calendar());
  },
  async fetchProductionDetail(ref) {
    const events = await calendar();
    if (ref.url === CALENDAR_URL) return detailFromCalendar(ref, events);
    return parseDetail(await politeFetch(ref.url), ref, events);
  },
};
