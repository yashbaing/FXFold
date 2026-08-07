import type { Metadata } from "next";
import { Manrope, Syne } from "next/font/google";
import "./globals.css";

const syne = Syne({
  variable: "--font-syne",
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
});

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "FXFold — Multicurrency Trade Compression for UAE SMEs",
  description:
    "Net SME trade obligations across currencies, match opposing FX demand internally, and settle only the residual liquidity and FX gap on Arc.",
  openGraph: {
    title: "FXFold",
    description: "Net first. FX the rest. Settle once.",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${syne.variable} ${manrope.variable} h-full`}>
      <body className="atmosphere relative min-h-full flex flex-col font-sans antialiased">
        <div className="noise" aria-hidden />
        {children}
      </body>
    </html>
  );
}
