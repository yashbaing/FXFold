import Link from "next/link";
import { BrandDivider, BrandMark } from "@/components/BrandMark";
import { SiteHeader } from "@/components/SiteHeader";

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main className="relative z-10 flex flex-1 flex-col">
        <section className="relative flex min-h-[calc(100vh-88px)] flex-col items-center justify-center overflow-hidden px-5 pb-16 pt-6 text-center md:px-10">
          <div className="geom-pattern pointer-events-none absolute inset-0 opacity-80" aria-hidden />
          <div
            className="pointer-events-none absolute inset-x-8 top-6 bottom-10 opacity-40 md:inset-x-24"
            aria-hidden
            style={{
              background:
                "radial-gradient(ellipse at center, transparent 40%, rgba(14,52,40,0.04) 100%)",
              border: "1px solid rgba(14,52,40,0.08)",
              borderRadius: "50% 50% 28px 28px / 18% 18% 28px 28px",
            }}
          />

          <div className="relative z-10 flex max-w-3xl flex-col items-center">
            <div className="brand-mark-enter">
              <BrandMark size="hero" />
            </div>
            <div className="mt-6 font-display text-5xl tracking-tight sm:text-6xl md:text-7xl">
              <span className="font-bold text-forest">FX</span>
              <span className="font-medium text-charcoal">Fold</span>
            </div>
            <BrandDivider className="mt-5 w-56 md:w-72" />
            <p className="mt-4 max-w-md font-display text-[11px] font-medium uppercase tracking-[0.28em] text-charcoal-soft md:text-xs">
              Multicurrency trade compression &amp; settlement
            </p>
            <p className="mt-5 max-w-lg text-base leading-relaxed text-muted md:text-lg">
              Net obligations. Match opposing FX demand. Settle only the residual
              liquidity and currency gap — atomically on Arc.
            </p>
            <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row">
              <Link
                href="/app"
                className="rounded-md bg-forest px-7 py-3.5 font-display text-base font-semibold tracking-wide text-cream transition hover:bg-forest-mid"
              >
                Open live app
              </Link>
              <Link
                href="/demo"
                className="rounded-md border border-forest/20 px-5 py-3.5 text-sm font-medium text-forest transition hover:bg-forest/5"
              >
                Pitch walkthrough
              </Link>
            </div>
            <p className="mt-4 max-w-md text-xs leading-relaxed text-muted">
              Live app: your wallet, your invoice amounts, real Arc settlement.
              Pitch walkthrough: seeded 8-SME story for demos.
            </p>
          </div>
        </section>

        <section className="border-t border-forest/10 px-5 py-16 md:px-10">
          <div className="mx-auto grid max-w-7xl gap-12 md:grid-cols-3">
            <Story
              title="Payment compression"
              body="$1.5M+ of accepted invoices can clear with a fraction of new liquidity by netting circular and offsetting obligations."
            />
            <Story
              title="FX compression"
              body="After netting, opposing USDC/EURC demand is matched internally. Only the unmatched residual hits StableFX."
            />
            <Story
              title="Atomic settlement"
              body="The clearing round settles on Arc as one programmable unit — transfers, FX residual, and obligation status succeed together or revert."
            />
          </div>
        </section>

        <section className="border-t border-forest/10 px-5 py-16 md:px-10">
          <div className="mx-auto max-w-7xl">
            <h2 className="font-display text-3xl font-semibold text-charcoal md:text-4xl">
              Cycles asks how little cash can settle the network.
              <br />
              <span className="text-forest">
                FXFold asks how little cash and FX can settle the network.
              </span>
            </h2>
            <p className="mt-4 max-w-2xl text-muted">
              UAE is making trade machine-readable through eInvoicing. FXFold turns those
              obligations into a programmable multicurrency clearing network.
            </p>
            <div className="mt-8 flex flex-wrap gap-6 text-sm text-muted">
              <span>Primary track: SME Trade Finance</span>
              <span>Settlement: Arc Testnet</span>
              <span>Residual FX: Circle StableFX adapter</span>
            </div>
          </div>
        </section>

        <footer className="mt-auto border-t border-forest/10 px-5 py-8 text-sm text-muted md:px-10">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
            <BrandMark size="sm" showWordmark />
            <span>Move less money. Exchange less currency. Clear more trade.</span>
          </div>
        </footer>
      </main>
    </>
  );
}

function Story({ title, body }: { title: string; body: string }) {
  return (
    <div>
      <h3 className="font-display text-xl font-semibold text-forest">{title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-muted md:text-base">{body}</p>
    </div>
  );
}
