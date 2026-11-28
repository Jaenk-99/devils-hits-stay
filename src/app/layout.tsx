import type { Metadata } from "next";
import { AnalyticsProvider } from "@/components/AnalyticsProvider";
import { LocaleSync } from "@/lib/i18n";
import "./globals.css";

const SITE_URL = "https://devils-hits-stay.web.app";
const SITE_TITLE =
  "Devil's Hits Stay | 데블스플랜3 히트 스테이 (Hit, Stay) 온라인 카드 게임";
const SITE_DESCRIPTION =
  "데블스플랜3 히트 스테이(Hit, Stay) 게임 — 《데블스 플랜 3》에서 영감을 받아 제작된 비공식 팬메이드 실시간 멀티플레이어 카드 게임입니다. 2~5인이 5~12 한계 숫자와 -1 카드로 펼치는 심리전 베팅 게임이며, 비영리 목적으로 제작되어 원작에 대한 어떠한 저작권이나 권리도 주장하지 않습니다.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: SITE_TITLE,
    template: "%s | Devil's Hits Stay",
  },
  description: SITE_DESCRIPTION,
  applicationName: "Devil's Hits Stay",
  manifest: "/manifest.webmanifest",
  keywords: [
    "데블스플랜3 히트 스테이",
    "데블스플랜3",
    "데블스플랜",
    "데블스 플랜 3",
    "Hit, Stay 게임",
    "hit stay 게임",
    "히트 스테이",
    "히트 스테이 게임",
    "Devil's Hits Stay",
    "데블스 히트 스테이",
    "데블스플랜 팬메이드",
    "멀티플레이어 카드 게임",
    "실시간 온라인 카드 게임",
  ],
  authors: [{ name: "Devil's Hits Stay Fan Project" }],
  creator: "Devil's Hits Stay Fan Project",
  alternates: {
    canonical: "/",
  },
  verification: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION
    ? {
        google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION,
      }
    : undefined,
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
  openGraph: {
    type: "website",
    locale: "ko_KR",
    url: SITE_URL,
    siteName: "Devil's Hits Stay (데블스플랜3 히트 스테이)",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "Devil's Hits Stay — 데블스플랜3 히트 스테이(Hit, Stay) 비공식 팬메이드 카드 게임",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: ["/og-image.png"],
  },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "48x48", type: "image/x-icon" },
      { url: "/icon-48.png", sizes: "48x48", type: "image/png" },
      { url: "/icon-96.png", sizes: "96x96", type: "image/png" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    shortcut: [{ url: "/favicon.ico" }],
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "WebSite",
      name: "Devil's Hits Stay",
      alternateName: [
        "데블스플랜3 히트 스테이",
        "데블스플랜 히트 스테이",
        "Hit, Stay 게임",
        "히트 스테이 게임",
        "데블스 플랜 3 Hit Stay",
      ],
      url: SITE_URL,
      inLanguage: "ko",
    },
    {
      "@type": "VideoGame",
      name: "Devil's Hits Stay",
      alternateName: [
        "데블스플랜3 히트 스테이",
        "데블스플랜 Hit, Stay 게임",
        "Hit, Stay",
        "히트 스테이",
        "데블스 히트 스테이",
      ],
      url: SITE_URL,
      image: `${SITE_URL}/og-image.png`,
      description: SITE_DESCRIPTION,
      genre: ["Card Game", "Strategy", "Multiplayer"],
      playMode: ["MultiPlayer"],
      numberOfPlayers: {
        "@type": "QuantitativeValue",
        minValue: 2,
        maxValue: 5,
      },
      applicationCategory: "GameApplication",
      operatingSystem: "Web Browser",
      inLanguage: "ko",
      isAccessibleForFree: true,
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "KRW",
      },
    },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-background text-foreground font-sans">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        <AnalyticsProvider />
        <LocaleSync />
        {children}
      </body>
    </html>
  );
}
