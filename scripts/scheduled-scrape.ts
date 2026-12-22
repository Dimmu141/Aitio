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
 * Needs DATABASE_URL, SITE_URL and REVALIDATE_SECRET; ADMIN_EMAILS and an email key for alerts.
 */
/** Every source is its own web site, so this only bounds memory and database connections. */
const SOURCES_AT_ONCE = 5;

function describe(outcome: ScrapeOutcome): string {
  if (outcome.skipped) return `${outcome.sourceId}: skipped (${outcome.skipped})`;
  if (outcome.error) return `${outcome.sourceId}: FAILED: ${outcome.error}`;
  return `${outcome.sourceId}: ${outcome.saved}/${outcome.found} saved, ${outcome.failed} failed, ${outcome.health}`;
}

async function main(): Promise<number> {
  const requested = process.argv.slice(2).filter((arg) => !arg.startsWith("--"));
  const sourceIds = requested.length > 0 ? requested : Object.keys(ADAPTERS);
  const outcomes = await mapPool(sourceIds, SOURCES_AT_ONCE, async (id): Promise<ScrapeOutcome> => {
    const outcome = await scheduledScrape(id).catch((error: unknown) => ({ sourceId: id, error: describeError(error) }));
    console.log(describe(outcome));
    return outcome;
  });

  let exitCode = outcomes.some((outcome) => outcome.error || outcome.skipped === "unknown source") ? 1 : 0;
  if (outcomes.some((outcome) => !outcome.error && !outcome.skipped)) {
    const cleared = await revalidateRemote(["catalogue"]);
    if (cleared === null) {
      // "::error::" puts the line on the run's summary page in GitHub.
      console.error(
        "::error::The theatres were saved, but the site still shows old pages: REVALIDATE_SECRET is not set. " +
          "Add it to the repository secrets with the same value as in Vercel (LAUNCH.md, nightly scrape).",
      );
    } else if (!cleared) {
      console.error("::error::The theatres were saved, but the site refused to clear its cache. Is REVALIDATE_SECRET the same in GitHub and Vercel?");
    }
    if (!cleared) exitCode = 1;
    else console.log("Page cache cleared.");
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
