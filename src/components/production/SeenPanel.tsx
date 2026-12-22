import Link from "next/link";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/fi";
import { href } from "@/i18n/paths";

/**
 * "Näitkö tämän? Anna tähdet.": a star opens the log form with that rating chosen, so
 * nothing is saved before the visitor says so. The button is the same form without one.
 */
export function SeenPanel({ slug, locale, t }: { slug: string; locale: Locale; t: Dictionary }) {
  const log = href(locale, "merkitse", slug);
  return (
    <section aria-labelledby="seen" className="ai-panel ai-panel--sun mt-6 space-y-3">
      <h2 id="seen" className="text-section">
        {t.production.seenTitle}
      </h2>
      <div className="ai-rate">
        {[1, 2, 3, 4, 5].map((stars) => (
          <Link key={stars} href={`${log}?stars=${stars}`} rel="nofollow" prefetch={false}>
            <span aria-hidden="true" />
            <span className="sr-only">{t.stars(stars * 2)}</span>
          </Link>
        ))}
      </div>
      <Link href={log} className="ai-btn ai-btn--ink">
        {t.log.button}
      </Link>
    </section>
  );
}
