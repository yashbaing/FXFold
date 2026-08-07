import Link from "next/link";

export function SiteHeader({ compact = false }: { compact?: boolean }) {
  return (
    <header className="relative z-20 flex items-center justify-between px-5 py-5 md:px-10">
      <Link href="/" className="group flex items-baseline gap-3">
        <span className="font-display text-2xl font-bold tracking-tight text-foam md:text-3xl">
          FXFold
        </span>
        {!compact && (
          <span className="hidden text-sm text-foam-dim sm:inline">
            Net first. FX the rest. Settle once.
          </span>
        )}
      </Link>
      <nav className="flex items-center gap-3 text-sm">
        <Link
          href="/demo"
          className="rounded-md bg-gulf-bright/15 px-3.5 py-2 font-medium text-gulf-bright transition hover:bg-gulf-bright/25"
        >
          Launch demo
        </Link>
        <a
          href="https://testnet.arcscan.app"
          target="_blank"
          rel="noreferrer"
          className="hidden rounded-md px-3 py-2 text-foam-dim transition hover:text-foam md:inline"
        >
          Arc Testnet
        </a>
      </nav>
    </header>
  );
}
