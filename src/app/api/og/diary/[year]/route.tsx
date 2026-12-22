import { starText } from "@/components/Stars";
import { dictionaryFor } from "@/i18n";
import { isLocale } from "@/i18n/config";
import { getDiary } from "@/lib/diary/service";
import { yearWallImage } from "@/lib/og/image";
import { getCurrentUser } from "@/lib/session";

/**
 * The signed-in user's own year as a picture to download and share. Private: made per
 * request from their session, never cached, and no one else has an address for it.
 */
export async function GET(request: Request, { params }: RouteContext<"/api/og/diary/[year]">): Promise<Response> {
  const { year } = await params;
  const user = await getCurrentUser();
  if (!user) return new Response("Sign in first", { status: 401 });
  const entries = (await getDiary(user.id)).filter((entry) => String(entry.seenOn.getUTCFullYear()) === year);
  if (entries.length === 0) return new Response("Not found", { status: 404 });
  const requested = new URL(request.url).searchParams.get("l") ?? "fi";
  const t = dictionaryFor(isLocale(requested) ? requested : "fi");
  // A year with more shows than fit keeps the ones they liked most.
  const best = [...entries].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
  const items = best.map((entry) => ({ slug: entry.production.slug, title: entry.production.title, stars: starText(entry.rating ?? 0) }));
  return yearWallImage(Number(year), `${entries.length} ${t.year.shows(entries.length)}`, items);
}
