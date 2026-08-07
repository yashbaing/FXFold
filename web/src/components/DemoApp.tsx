"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useMemo, useState, useTransition, type ReactNode } from "react";
import { executeResidualFx, quoteResidualFx, type RfqQuote } from "@/lib/arc/stablefx";
import { ARC_TESTNET, DEPLOYED, explorerAddress } from "@/lib/arc/config";
import { OBLIGATIONS } from "@/lib/data/obligations";
import { PARTICIPANTS } from "@/lib/data/participants";
import { compactUsd, formatMultiplier, formatPct, formatUsd } from "@/lib/format";
import { runFxFold } from "@/lib/solver/fold";
import type { SolverResult } from "@/lib/solver/types";
import { Metric } from "./Metric";
import { TradeGraph } from "./TradeGraph";

type Phase = "graph" | "folding" | "folded" | "fx" | "settle" | "done";

export function DemoApp() {
  const [phase, setPhase] = useState<Phase>("graph");
  const [result, setResult] = useState<SolverResult | null>(null);
  const [quote, setQuote] = useState<RfqQuote | null>(null);
  const [approvals, setApprovals] = useState<Record<string, boolean>>({});
  const [settling, setSettling] = useState(false);
  const [fillTx, setFillTx] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const preview = useMemo(() => runFxFold(OBLIGATIONS, PARTICIPANTS), []);
  const before = preview.metrics;

  const matchedIds = useMemo(() => {
    if (!result) return new Set<string>();
    return new Set(result.includedObligationIds);
  }, [result]);

  async function onFold() {
    setPhase("folding");
    await wait(900);
    startTransition(() => {
      const solved = runFxFold(OBLIGATIONS, PARTICIPANTS);
      setResult(solved);
      setPhase("folded");
    });
  }

  async function onResidualFx() {
    if (!result?.externalFxLegs[0]) {
      setPhase("settle");
      return;
    }
    setPhase("fx");
    const q = await quoteResidualFx(result.externalFxLegs[0]);
    setQuote(q);
  }

  async function onExecuteFx() {
    if (!quote) return;
    const fill = await executeResidualFx(quote);
    setFillTx(fill.txHash);
    setPhase("settle");
  }

  function toggleApproval(id: string) {
    setApprovals((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  function approveAll() {
    const next: Record<string, boolean> = {};
    for (const p of PARTICIPANTS) next[p.id] = true;
    setApprovals(next);
  }

  const allApproved = PARTICIPANTS.every((p) => approvals[p.id]);

  async function onSettle() {
    if (!allApproved || !result) return;
    setSettling(true);
    await wait(1100);
    setSettling(false);
    setPhase("done");
  }

  function reset() {
    setPhase("graph");
    setResult(null);
    setQuote(null);
    setApprovals({});
    setFillTx(null);
    setSettling(false);
  }

  const m = result?.metrics;

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-5 pb-16 pt-2 md:px-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="font-display text-3xl font-semibold tracking-tight text-forest md:text-4xl">
            Clearing demo
          </div>
          <p className="mt-1 max-w-xl text-sm text-muted md:text-base">
            Eight UAE SMEs. Thirty-one accepted invoices across AED, USD and EUR. Net payments,
            match currencies, FX the residual, settle once on Arc.
          </p>
        </div>
        <StageRail phase={phase} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
        <TradeGraph
          participants={PARTICIPANTS}
          obligations={OBLIGATIONS}
          phase={phase}
          matchedObligationIds={matchedIds}
        />

        <div className="flex flex-col gap-4">
          <AnimatePresence mode="wait">
            {phase === "graph" && (
              <Panel key="graph">
                <div className="grid grid-cols-2 gap-5">
                  <Metric label="Gross trade" value={compactUsd(before.grossTradeUsd)} large />
                  <Metric
                    label="Gross FX demand"
                    value={compactUsd(before.grossFxDemandUsd)}
                    hint="If every SME converted independently"
                    accent="gold"
                    large
                  />
                </div>
                <p className="mt-5 text-sm leading-relaxed text-muted">
                  Every invoice still looks independent — cash out, FX out, settle out. Press{" "}
                  <span className="font-semibold text-forest">FOLD</span> before anyone moves money.
                </p>
                <button
                  type="button"
                  onClick={onFold}
                  className="fold-pulse mt-8 w-full rounded-md bg-forest px-6 py-5 font-display text-2xl font-bold tracking-[0.35em] text-cream transition hover:bg-forest-mid"
                >
                  FOLD
                </button>
              </Panel>
            )}

            {(phase === "folding" || phase === "folded") && m && (
              <Panel key="folded">
                <div className="grid grid-cols-2 gap-5">
                  <Metric
                    label="External liquidity"
                    value={compactUsd(m.externalLiquidityUsd)}
                    accent="forest"
                    large
                  />
                  <Metric
                    label="External FX"
                    value={compactUsd(m.externalFxUsd)}
                    accent="gold"
                    large
                  />
                  <Metric label="Liquidity compression" value={formatPct(m.liquidityCompression)} />
                  <Metric
                    label="FX compression"
                    value={formatPct(m.fxCompression)}
                    accent="gold"
                  />
                </div>
                <div className="mt-6 rounded-xl border border-forest/20 bg-forest/5 px-4 py-4">
                  <div className="text-[11px] uppercase tracking-[0.18em] text-forest">
                    Trade multiplier
                  </div>
                  <div className="metric-value font-display text-5xl font-bold text-forest">
                    {formatMultiplier(m.tradeMultiplier)}
                  </div>
                  <div className="mt-1 text-sm text-muted">
                    {formatUsd(m.grossTradeUsd, 0)} cleared / {formatUsd(m.externalLiquidityUsd, 0)}{" "}
                    new liquidity
                  </div>
                </div>
                {phase === "folded" && (
                  <button
                    type="button"
                    onClick={onResidualFx}
                    className="mt-6 w-full rounded-md border border-gold/50 bg-gold/15 px-5 py-4 font-display text-lg font-semibold tracking-wide text-gold-deep transition hover:bg-gold/25"
                  >
                    Send residual to StableFX →
                  </button>
                )}
              </Panel>
            )}

            {phase === "fx" && m && (
              <Panel key="fx">
                <div className="grid grid-cols-2 gap-5">
                  <Metric
                    label="Internal FX matched"
                    value={compactUsd(m.internalFxMatchedUsd)}
                    accent="forest"
                    large
                  />
                  <Metric
                    label="Residual FX"
                    value={compactUsd(m.externalFxUsd)}
                    accent="gold"
                    large
                  />
                </div>
                <div className="mt-5 space-y-3 text-sm text-muted">
                  <p>
                    StableFX optimizes FX execution. FXFold reduces how much FX needs to happen in
                    the first place.
                  </p>
                  <div className="rounded-lg border border-gold/30 bg-cream-deep/60 px-3 py-3 font-mono text-xs text-gold-deep">
                    Adapter: StableFX demo RFQ
                    {quote ? (
                      <>
                        <br />
                        Sell {formatUsd(quote.sellAmount, 0)} {quote.sellCurrency} →{" "}
                        {quote.buyAmount.toFixed(0)} {quote.buyCurrency}
                        <br />
                        Rate {quote.rate.toFixed(4)} · quoted{" "}
                        {new Date(quote.quotedAt).toLocaleTimeString()}
                      </>
                    ) : (
                      <>
                        <br />
                        Requesting quote…
                      </>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!quote}
                  onClick={onExecuteFx}
                  className="mt-6 w-full rounded-md bg-gold px-5 py-4 font-display text-lg font-semibold text-charcoal transition hover:bg-gold-bright disabled:opacity-40"
                >
                  Execute residual RFQ
                </button>
              </Panel>
            )}

            {phase === "settle" && m && (
              <Panel key="settle">
                <p className="text-sm text-muted">
                  Participants approve the clearing round. Arc executes atomic settlement — the
                  entire round succeeds or reverts.
                </p>
                {fillTx && (
                  <div className="mt-3 rounded-lg border border-gold/25 bg-cream-deep/70 px-3 py-2 font-mono text-[11px] text-muted">
                    StableFX fill (demo): {fillTx.slice(0, 18)}…
                  </div>
                )}
                <div className="mt-4 max-h-48 space-y-2 overflow-auto pr-1">
                  {PARTICIPANTS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => toggleApproval(p.id)}
                      className="flex w-full items-center justify-between rounded-lg border border-forest/10 bg-parchment px-3 py-2 text-left text-sm transition hover:border-forest/35"
                    >
                      <span className="flex items-center gap-2">
                        <span
                          className="inline-block h-2.5 w-2.5 rounded-full"
                          style={{ background: p.color }}
                        />
                        {p.shortName}
                      </span>
                      <span className={approvals[p.id] ? "text-forest" : "text-muted"}>
                        {approvals[p.id] ? "Approved" : "Pending"}
                      </span>
                    </button>
                  ))}
                </div>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={approveAll}
                    className="flex-1 rounded-md border border-forest/15 px-3 py-2 text-sm text-muted hover:text-forest"
                  >
                    Approve all
                  </button>
                  <button
                    type="button"
                    disabled={!allApproved || settling}
                    onClick={onSettle}
                    className="flex-[1.4] rounded-md bg-forest px-4 py-3 font-display text-base font-bold tracking-[0.2em] text-cream disabled:opacity-40"
                  >
                    {settling ? "SETTLING…" : "SETTLE ROUND"}
                  </button>
                </div>
              </Panel>
            )}

            {phase === "done" && m && (
              <Panel key="done">
                <div className="text-center">
                  <div className="font-display text-5xl font-bold text-forest md:text-6xl">
                    {compactUsd(m.externalLiquidityUsd)} MOVED
                  </div>
                  <div className="mt-3 font-display text-2xl font-semibold text-charcoal md:text-3xl">
                    {compactUsd(m.grossTradeUsd)} TRADE CLEARED
                  </div>
                  <div className="mt-6 grid grid-cols-3 gap-3 text-center">
                    <MiniStat label="Invoices" value={String(m.obligationCount)} />
                    <MiniStat label="Multiplier" value={formatMultiplier(m.tradeMultiplier)} />
                    <MiniStat
                      label="Liq. compression"
                      value={formatPct(m.liquidityCompression, 0)}
                    />
                  </div>
                  <p className="mt-6 font-display text-lg text-gold-deep">
                    Net first. FX the rest. Settle once.
                  </p>
                  <button
                    type="button"
                    onClick={reset}
                    className="mt-6 rounded-md border border-forest/15 px-4 py-2 text-sm text-muted hover:text-forest"
                  >
                    Replay demo
                  </button>
                </div>
              </Panel>
            )}

            {phase === "folding" && !m && (
              <Panel key="folding-wait">
                <div className="flex h-48 items-center justify-center font-display text-xl tracking-[0.25em] text-forest">
                  RUNNING SOLVER…
                </div>
              </Panel>
            )}
          </AnimatePresence>

          <ContractsFooter />
        </div>
      </div>
    </div>
  );
}

function Panel({ children }: { children: ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.35 }}
      className="rounded-2xl border border-forest/12 bg-parchment/90 p-5 shadow-[0_8px_30px_rgba(14,52,40,0.05)] md:p-6"
    >
      {children}
    </motion.div>
  );
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-forest/10 bg-cream px-2 py-3">
      <div className="text-[10px] uppercase tracking-[0.14em] text-muted">{label}</div>
      <div className="metric-value mt-1 font-display text-lg font-semibold text-charcoal">
        {value}
      </div>
    </div>
  );
}

function StageRail({ phase }: { phase: Phase }) {
  const stages: { id: Phase | "fold"; label: string }[] = [
    { id: "graph", label: "Graph" },
    { id: "folded", label: "Fold" },
    { id: "fx", label: "Residual FX" },
    { id: "settle", label: "Arc settle" },
    { id: "done", label: "Result" },
  ];
  const order: Phase[] = ["graph", "folding", "folded", "fx", "settle", "done"];
  const idx = order.indexOf(phase);

  return (
    <div className="flex flex-wrap gap-2">
      {stages.map((s, i) => {
        const active =
          (s.id === "folded" && (phase === "folding" || phase === "folded")) ||
          phase === s.id ||
          (s.id === "graph" && phase === "graph");
        const done =
          (s.id === "graph" && idx > 0) ||
          (s.id === "folded" && idx > 2) ||
          (s.id === "fx" && idx > 3) ||
          (s.id === "settle" && idx > 4);
        return (
          <span
            key={s.label}
            className={`rounded-md px-3 py-1 text-xs ${
              active
                ? "bg-forest/10 text-forest"
                : done
                  ? "bg-cream-deep text-charcoal"
                  : "bg-cream-deep/70 text-muted"
            }`}
          >
            {i + 1}. {s.label}
          </span>
        );
      })}
    </div>
  );
}

function ContractsFooter() {
  const deployed = DEPLOYED.atomicSettlement;
  return (
    <div className="rounded-xl border border-forest/10 bg-cream-deep/50 px-4 py-3 text-xs text-muted">
      <div className="mb-1 uppercase tracking-[0.16em] text-muted/90">Arc Testnet</div>
      <div>
        Chain ID {ARC_TESTNET.id} · USDC + EURC settlement assets
      </div>
      {deployed ? (
        <a
          href={explorerAddress(deployed)}
          target="_blank"
          rel="noreferrer"
          className="mt-1 inline-block text-forest hover:underline"
        >
          AtomicSettlement {deployed.slice(0, 10)}…
        </a>
      ) : (
        <div className="mt-1 text-gold-deep">
          Contracts ready to deploy — set <code className="text-charcoal">DEPLOYER_PRIVATE_KEY</code>{" "}
          and run <code className="text-charcoal">npm run contracts:deploy</code>
        </div>
      )}
    </div>
  );
}

function wait(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}
