"use client";

import Link from "next/link";
import { BrandMark } from "@/components/BrandMark";
import { ConnectWalletButton } from "@/components/ConnectWallet";

export function SiteHeader({ compact = false }: { compact?: boolean }) {
  return (
    <header className="relative z-20 flex items-center justify-between px-5 py-5 md:px-10">
      <Link href="/" className="group flex items-center gap-3">
        <BrandMark size={compact ? "sm" : "md"} showWordmark />
        {!compact && (
          <span className="hidden text-sm text-muted lg:inline">
            Net first. FX the rest. Settle once.
          </span>
        )}
      </Link>
      <nav className="flex items-center gap-3 text-sm">
        <Link
          href="/app"
          className="rounded-md bg-forest px-3.5 py-2 font-medium text-cream transition hover:bg-forest-mid"
        >
          Live app
        </Link>
        <Link
          href="/demo"
          className="hidden rounded-md px-3 py-2 text-muted transition hover:text-forest md:inline"
        >
          Pitch demo
        </Link>
        <a
          href="https://testnet.arcscan.app"
          target="_blank"
          rel="noreferrer"
          className="hidden rounded-md px-3 py-2 text-muted transition hover:text-forest md:inline"
        >
          Arcscan
        </a>
        <ConnectWalletButton className="rounded-md border border-forest/20 px-3.5 py-2 font-medium text-forest transition hover:bg-forest/5" />
      </nav>
    </header>
  );
}
