import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { TabBar } from "@/components/TabBar";
import { LOCALES } from "@/i18n/config";
import { getDictionary } from "@/i18n";
import { shareImagePath } from "@/lib/metadata";
import { OG_SIZE } from "@/lib/og/size";
import { SITE_URL } from "@/lib/site";
import { TOKENS } from "@/lib/tokens";
import "../globals.css";

// One family for everything, self-hosted. The width axis (62–125 %) is what fits the poster
// titles to their sheet. Two files, so letters outside Latin-1 load only when a page has them.
const archivo = localFont({
  src: "../fonts/archivo-latin.woff2",
  weight: "100 900",
  variable: "--font-archivo",
  display: "swap",
  declarations: [
    { prop: "font-stretch", value: "62% 125%" },
    {
      prop: "unicode-range",
      value:
        "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD",
    },
  ],
});
const archivoExt = localFont({
  src: "../fonts/archivo-latin-ext.woff2",
  weight: "100 900",
  variable: "--font-archivo-ext",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  declarations: [
    { prop: "font-stretch", value: "62% 125%" },
    { prop: "unicode-range", value: "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0305-0307, U+1E00-1E9F, U+1EF2-1EFF, U+20A0-20AB, U+20AD-20C0, U+2113" },
  ],
});

export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }));
}

export async function generateMetadata(): Promise<Metadata> {
  const { locale, t } = await getDictionary();
  // Pages without pageMetadata (diary, settings) still share with the site card.
  const image = { url: shareImagePath(locale), ...OG_SIZE, alt: t.site.name };
  return {
    metadataBase: SITE_URL,
    title: { default: `${t.site.name}: ${t.site.tagline}`, template: `%s · ${t.site.name}` },
    description: t.site.description,
    applicationName: t.site.name,
    icons: { apple: "/icons/apple-touch-icon.png" },
    appleWebApp: { title: t.site.name, statusBarStyle: "default" },
    openGraph: { siteName: t.site.name, images: [image] },
    twitter: { card: "summary_large_image", images: [image] },
  };
}

export const viewport: Viewport = { themeColor: TOKENS.paper, colorScheme: "light" };

export default async function RootLayout({ children }: LayoutProps<"/[locale]">) {
  const { locale, t } = await getDictionary();
  return (
    <html lang={locale} className={`${archivo.variable} ${archivoExt.variable}`}>
      <body className="flex min-h-dvh flex-col">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-20 focus:bg-paper-raised focus:p-3"
        >
          {t.site.skipToContent}
        </a>
        <SiteHeader locale={locale} t={t} />
        <main id="main" className="mx-auto w-full max-w-measure flex-1 px-4 pt-4 pb-8 md:pt-8 md:has-[.ai-wide]:max-w-wide">
          {children}
        </main>
        <SiteFooter locale={locale} t={t} />
        <TabBar locale={locale} t={t} variant="bar" />
      </body>
    </html>
  );
}
