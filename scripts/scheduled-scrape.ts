import "dotenv/config";
import { db } from "../src/lib/db";
import { mapPool } from "../src/lib/ops/pool";
import { scheduledScrape, type ScrapeOutcome } from "../src/lib/ops/scrape";
import { ADAPTERS, describeError } from "../src/scrapers/run";
import { revalidateRemote } from "./revalidate";

/**
 * The nightly scrape, run by GitHub Actions (.github/workflows/scrape.yml) instead of
 * Vercel Cron: same once-a-day rule, run log and admin alerts as the cron route, but the
 * CPU is GitHub's. Theatres are read side by side, each at its own one request per second:
 * one after another they took up to an hour and hit the job's time limit one night in
 * four (Dec 2026), which left the last theatres unread. The page cache is cleared once at the end, not after every source.
 *
 * Usage: pnpm scrape:scheduled [sourceId ...]   (default: every source)
 *        pnpm scrape:scheduled --clear-cache     (no scraping, only clear the site's cache)
 * Needs DATABASE_URL and SITE_URL; ADMIN_EMAILS and an email key for alerts. The cache is
 * cleared with GitHub's token for the workflow, or REVALIDATE_SECRET (scripts/revalidate.ts).
 */
/** Every source is its own web site, so this only bounds memory and database connections. */
const SOURCES_AT_ONCE = 5;

function describe(outcome: ScrapeOutcome): string {
  if (outcome.skipped) return `${outcome.sourceId}: skipped (${outcome.skipped})`;
  if (outcome.error) return `${outcome.sourceId}: FAILED: ${outcome.error}`;
  return `${outcome.sourceId}: ${outcome.saved}/${outcome.found} saved, ${outcome.failed} failed, ${outcome.health}`;
}

/** Clears the page cache and explains a failure on the run's summary page ("::error::"). */
async function clearCache(): Promise<boolean> {
  const cleared = await revalidateRemote(["catalogue"]);
  if (cleared) console.log("Page cache cleared.");
  else {
    const reason =
      cleared === null
        ? "there is no GitHub pass (`id-token: write` in the workflow) and no REVALIDATE_SECRET, or SITE_URL is missing."
        : "it refused the GitHub pass (src/lib/ops/github-pass.ts) and any REVALIDATE_SECRET.";
    console.error(`::error::The site still shows old pages for up to four hours: ${reason}`);
  }
  return Boolean(cleared);
}

async function main(): Promise<number> {
  if (process.argv.includes("--clear-cache")) return (await clearCache()) ? 0 : 1;
  const requested = process.argv.slice(2).filter((arg) => !arg.startsWith("--"));
  const sourceIds = requested.length > 0 ? requested : Object.keys(ADAPTERS);
  const outcomes = await mapPool(sourceIds, SOURCES_AT_ONCE, async (id): Promise<ScrapeOutcome> => {
    const outcome = await scheduledScrape(id).catch((error: unknown) => ({ sourceId: id, error: describeError(error) }));
    console.log(describe(outcome));
    return outcome;
  });

  let exitCode = outcomes.some((outcome) => outcome.error || outcome.skipped === "unknown source") ? 1 : 0;
  if (outcomes.some((outcome) => !outcome.error && !outcome.skipped)) {
    if (!(await clearCache())) exitCode = 1;
  }
  return exitCode;
}

main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
    // Like `pnpm scrape`: don't let an idle keep-alive socket hold the job open.
    process.exit();
  });
