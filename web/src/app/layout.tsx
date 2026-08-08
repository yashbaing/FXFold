import type { Metadata } from "next";
import { Figtree, Outfit } from "next/font/google";
import { Providers } from "@/components/Providers";
import "./globals.css";

const outfit = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

const figtree = Figtree({
  variable: "--font-figtree",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "FXFold — Multicurrency Trade Compression & Settlement",
  description:
    "Net SME trade obligations across currencies, match opposing FX demand internally, and settle only the residual liquidity and FX gap on Arc.",
  openGraph: {
    title: "FXFold",
    description: "Multicurrency trade compression & settlement for UAE SMEs.",
  },
  icons: {
    icon: [{ url: "/favicon.svg", type: "image/svg+xml" }],
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${outfit.variable} ${figtree.variable} h-full`}>
      <body className="atmosphere relative min-h-full flex flex-col font-sans antialiased">
        <div className="noise" aria-hidden />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
