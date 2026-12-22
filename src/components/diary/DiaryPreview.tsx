import Link from "next/link";
import { Poster } from "@/components/Poster";
import { buttonPrimary, buttonSecondary } from "@/components/ui";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/fi";
import { href } from "@/i18n/paths";
import { getOnStage } from "@/lib/catalogue/queries";
import { signInHref } from "@/lib/session";

const EXAMPLES = 6;

/** The diary signed out: what it is, on posters from this week's programme, instead of a login wall. */
export async function DiaryPreview({ locale, t }: { locale: Locale; t: Dictionary }) {
  const { cards } = await getOnStage();
  return (
    <div className="space-y-6">
      <header className="space-y-3">
        <h1 className="text-display">{t.diary.title}</h1>
        <p className="text-section font-bold">{t.diary.previewTitle}</p>
        <p>{t.diary.previewBody}</p>
      </header>
      <div className="ai-actions">
        <Link href={href(locale)} className={buttonPrimary}>
          {t.diary.previewStart}
        </Link>
        <Link href={signInHref(locale, href(locale, "paivakirja"))} className={buttonSecondary}>
          {t.diary.previewSignIn}
        </Link>
      </div>
      {cards.length > 0 && (
        <section className="space-y-3">
          <p className="text-meta text-ink-muted">{t.diary.previewExample}</p>
          <ul className="ai-minis">
            {cards.slice(0, EXAMPLES).map((card) => (
              <li key={card.slug}>
                <Link href={href(locale, "esitys", card.slug)} aria-label={card.title}>
                  <Poster slug={card.slug} title={card.title} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
