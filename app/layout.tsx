import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Inter, Noto_Sans_Tamil } from "next/font/google";
import "./globals.css";

/**
 * Three families, self-hosted by next/font so nothing blocks the first paint:
 * Bricolage Grotesque for the display voice (wordmark, headings, big numbers),
 * Inter for body copy and small labels, and Noto Sans Tamil for Tamil text so
 * it looks designed instead of like a fallback.
 */
const display = Bricolage_Grotesque({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-display",
  display: "swap",
});

const body = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-body",
  display: "swap",
});

const tamil = Noto_Sans_Tamil({
  subsets: ["tamil"],
  weight: ["400", "600", "700"],
  variable: "--font-tamil",
  display: "swap",
});

const SITE = process.env.NEXT_PUBLIC_SITE_URL || "https://udan-umber.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: "Udan — voice gym coach",
  description:
    "A hands-free voice coach for the gym. Say your goal, it builds the session and calls every set out loud, in your language.",
  applicationName: "Udan",
  manifest: "/manifest.webmanifest",
  // app/icon.svg and app/apple-icon.png are picked up by file convention; the
  // open graph image is app/opengraph-image.png.
  openGraph: {
    title: "Udan — say your workout, it builds it",
    description:
      "A hands-free voice coach that answers out loud, in the language you spoke. Built on Sarvam AI.",
    url: SITE,
    siteName: "Udan",
    type: "website",
    locale: "en_IN",
  },
  twitter: {
    card: "summary_large_image",
    title: "Udan — say your workout, it builds it",
    description: "A hands-free voice coach that answers out loud, in the language you spoke.",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: "#171717",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} ${tamil.variable}`}>
      <body>{children}</body>
    </html>
  );
}
