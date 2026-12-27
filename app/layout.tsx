import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Shippori_Mincho, Zen_Kurenaido } from "next/font/google";
import "@fontsource-variable/inter";
import "lxgw-wenkai-webfont/lxgwwenkai-regular.css";
import "@fontsource/noto-serif-sc/400.css";
import "@fontsource/noto-serif-sc/700.css";
import "@fontsource/noto-serif-jp/400.css";
import "@fontsource/noto-sans-sc/400.css";
import "@fontsource/noto-sans-sc/600.css";
import "@fontsource/jetbrains-mono/latin-400.css";
import "@fontsource/ma-shan-zheng/400.css";
import "./globals.css";
import "./community.css";
import { publicFeatures } from "@/lib/community-repository";
import { FloatingTools } from "@/components/floating-tools";
import { Header } from "@/components/interactive";
import { BackToTop } from "@/components/back-to-top";
import { RouteProgress } from "@/components/route-progress";
import Link from "next/link";
import { getSiteConfig } from "@/lib/read-config";
import { themeStyle, footerText, cssUrl } from "@/lib/site-config";
import { plainQuote } from "@/components/introduction";

const shipporiMincho = Shippori_Mincho({
  weight: ["400", "500", "600", "700"],
  preload: false,
  display: "swap",
  variable: "--font-shippori-mincho",
});

const zenKurenaido = Zen_Kurenaido({
  weight: "400",
  preload: false,
  display: "swap",
  variable: "--font-zen-kurenaido",
});

export const dynamic = "force-dynamic";
export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#edf2f6" },
    { media: "(prefers-color-scheme: dark)", color: "#111824" },
  ],
};

export async function generateMetadata(): Promise<Metadata> {
  const {
    config: { profile },
  } = await getSiteConfig();
  return {
    title: { default: profile.name, template: "%s · " + profile.name },
    description: plainQuote(profile.quote),
    icons: { icon: profile.logoUrl || "/sunset.svg" },
    alternates: {
      types: {
        "application/rss+xml": "/rss.xml",
      },
    },
  };
}

export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [
    {
      config: { profile, about, theme },
    },
    features,
  ] = await Promise.all([getSiteConfig(), publicFeatures().catch(() => null)]);
  return (
    <html
      lang="zh-CN"
      className={`${shipporiMincho.variable} ${zenKurenaido.variable}`}
      style={themeStyle(theme)}
      data-density={theme.density}
      suppressHydrationWarning
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{if(localStorage.theme==='dark')document.documentElement.dataset.theme='dark'}catch{}",
          }}
        />
      </head>
      <body>
        {theme.wallpaperEnabled && theme.wallpaperUrl ? (
          <div
            className="site-wallpaper"
            aria-hidden="true"
            style={
              {
                backgroundImage: cssUrl(theme.wallpaperUrl),
                "--wallpaper-blur": `${theme.wallpaperBlur}px`,
                "--wallpaper-opacity": String(theme.wallpaperOpacity),
              } as React.CSSProperties
            }
          />
        ) : null}
        <Suspense fallback={null}>
          <RouteProgress />
        </Suspense>
        <Header name={profile.name} logoUrl={profile.logoUrl} />
        <main>{children}</main>
        <footer>
          <span>{footerText(profile)}</span>
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            <Link href="/about">关于我</Link>
            {about.links.map(({ name, url }, i) => (
              <a key={i} href={url} target="_blank" rel="noreferrer">
                {name} ↗
              </a>
            ))}
          </div>
        </footer>
        {features && <FloatingTools {...features} />}
        <BackToTop />
      </body>
    </html>
  );
}
