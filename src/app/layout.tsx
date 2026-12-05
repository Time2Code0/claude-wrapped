import type { Metadata, Viewport } from "next";

import { Inter, JetBrains_Mono, Newsreader } from "next/font/google";

import { config } from "@/config/site";
import { env } from "@/env";

import "@/styles/globals.css";

const inter = Inter({
  display: "swap",
  subsets: ["latin"],
  variable: "--font-inter",
});

const newsreader = Newsreader({
  axes: ["opsz"],
  display: "swap",
  style: ["normal", "italic"],
  subsets: ["latin"],
  variable: "--font-newsreader",
});

const jetbrainsMono = JetBrains_Mono({
  display: "swap",
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
});

export const metadata: Metadata = {
  alternates: {
    canonical: "/",
  },
  applicationName: config.name,
  authors: [{ name: config.author.name, url: config.author.url }],
  category: "technology",
  creator: config.author.name,
  description: config.description,
  generator: "Next.js",
  keywords: config.keywords as unknown as string[],
  metadataBase: new URL(config.url),
  openGraph: {
    description: config.description,
    locale: "en_US",
    siteName: config.name,
    title: config.title,
    type: "website",
    url: config.url,
  },
  publisher: config.author.name,
  robots: {
    follow: true,
    index: true,
  },
  title: {
    default: config.title,
    template: `%s · ${config.name}`,
  },
  twitter: {
    card: "summary_large_image",
    description: config.description,
    title: config.title,
  },
};

export const viewport: Viewport = {
  colorScheme: "dark",
  themeColor: "#191817",
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      className={`${inter.variable} ${newsreader.variable} ${jetbrainsMono.variable}`}
      lang="en"
    >
      <body className="relative bg-background font-sans text-base text-foreground antialiased">
        <div className="relative isolate flex min-h-svh flex-col">
          {children}
          <TailwindIndicator />
        </div>
      </body>
    </html>
  );
}

function TailwindIndicator() {
  if (env.NODE_ENV === "production") {
    return null;
  }

  return (
    <div className="pointer-events-none fixed right-1 bottom-1 z-50 flex size-6 items-center justify-center rounded-full bg-foreground p-3 font-mono text-background text-xs opacity-60">
      <div className="block sm:hidden">xs</div>
      <div className="hidden sm:block md:hidden">sm</div>
      <div className="hidden md:block lg:hidden">md</div>
      <div className="hidden lg:block xl:hidden">lg</div>
      <div className="hidden xl:block 2xl:hidden">xl</div>
      <div className="hidden 2xl:block">2xl</div>
    </div>
  );
}
