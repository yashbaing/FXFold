import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main className="relative z-10 flex flex-1 flex-col">
        <section className="relative flex min-h-[calc(100vh-88px)] flex-col justify-end overflow-hidden px-5 pb-16 pt-10 md:px-10 md:pb-20">
          <div
            className="pointer-events-none absolute inset-0 opacity-90"
            aria-hidden
            style={{
              background:
                "linear-gradient(120deg, rgba(7,17,31,0.2) 10%, rgba(7,17,31,0.55) 48%, rgba(7,17,31,0.85) 100%), radial-gradient(ellipse at 70% 40%, rgba(15,118,110,0.35), transparent 55%)",
            }}
          />
          <div
            className="pointer-events-none absolute -right-10 top-10 h-[70vh] w-[70vw] max-w-4xl opacity-40"
            aria-hidden
            style={{
              backgroundImage:
                "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 800 600' fill='none'%3E%3Cpath d='M40 420C160 300 240 260 360 240C520 212 620 120 760 80' stroke='%232dd4bf' stroke-width='2' stroke-dasharray='8 12' opacity='0.7'/%3E%3Cpath d='M60 500C200 410 300 390 420 360C580 318 660 220 780 180' stroke='%23d4a574' stroke-width='1.5' stroke-dasharray='4 10' opacity='0.55'/%3E%3Ccircle cx='360' cy='240' r='6' fill='%232dd4bf'/%3E%3Ccircle cx='420' cy='360' r='5' fill='%23d4a574'/%3E%3Ccircle cx='620' cy='120' r='4' fill='%237dd3fc'/%3E%3C/svg%3E\")",
              backgroundRepeat: "no-repeat",
              backgroundSize: "cover",
              backgroundPosition: "center",
            }}
          />

          <div className="relative z-10 max-w-4xl">
            <div className="font-display text-6xl font-extrabold leading-[0.92] tracking-tight text-foam sm:text-7xl md:text-8xl">
              FXFold
            </div>
            <h1 className="mt-5 max-w-2xl font-display text-2xl font-semibold leading-snug text-foam/90 md:text-3xl">
              Multicurrency trade compression for UAE SMEs
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-foam-dim md:text-lg">
              Net obligations. Match opposing FX demand. Settle only the residual liquidity
              and currency gap — atomically on Arc.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                href="/demo"
                className="rounded-xl bg-gulf-bright px-6 py-3.5 font-display text-base font-bold tracking-wide text-ink transition hover:brightness-110"
              >
                Run the clearing demo
              </Link>
              <span className="text-sm text-sand-bright">Net first. FX the rest. Settle once.</span>
            </div>
          </div>
        </section>

        <section className="border-t border-white/10 px-5 py-16 md:px-10">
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

        <section className="border-t border-white/10 px-5 py-16 md:px-10">
          <div className="mx-auto max-w-7xl">
            <h2 className="font-display text-3xl font-bold text-foam md:text-4xl">
              Cycles asks how little cash can settle the network.
              <br />
              <span className="text-gulf-bright">
                FXFold asks how little cash and FX can settle the network.
              </span>
            </h2>
            <p className="mt-4 max-w-2xl text-foam-dim">
              UAE is making trade machine-readable through eInvoicing. FXFold turns those
              obligations into a programmable multicurrency clearing network.
            </p>
            <div className="mt-8 flex flex-wrap gap-6 text-sm text-foam-dim">
              <span>Primary track: SME Trade Finance</span>
              <span>Settlement: Arc Testnet</span>
              <span>Residual FX: Circle StableFX adapter</span>
            </div>
          </div>
        </section>

        <footer className="mt-auto border-t border-white/10 px-5 py-8 text-sm text-foam-dim md:px-10">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
            <span className="font-display font-semibold text-foam">FXFold</span>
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
      <h3 className="font-display text-xl font-semibold text-foam">{title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-foam-dim md:text-base">{body}</p>
    </div>
  );
}
