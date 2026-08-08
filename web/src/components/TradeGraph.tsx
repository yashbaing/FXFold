"use client";

import { motion } from "framer-motion";
import { useMemo } from "react";
import { PARTICIPANT_BY_ID } from "@/lib/data/participants";
import type { Obligation, Participant } from "@/lib/solver/types";

type Props = {
  participants: Participant[];
  obligations: Obligation[];
  phase: "graph" | "folding" | "folded" | "fx" | "settle" | "done";
  matchedObligationIds?: Set<string>;
};

const LAYOUT: Record<string, { x: number; y: number }> = {
  alnoor: { x: 18, y: 28 },
  gulfpearl: { x: 50, y: 14 },
  meridian: { x: 82, y: 26 },
  sahara: { x: 86, y: 58 },
  fresh: { x: 66, y: 82 },
  crescent: { x: 34, y: 84 },
  oasis: { x: 14, y: 62 },
  barracuda: { x: 48, y: 48 },
};

function currencyColor(ccy: string): string {
  if (ccy === "EUR" || ccy === "EURC") return "#C9A227";
  if (ccy === "AED") return "#1A4A38";
  return "#3A7A62";
}

function layoutFor(participants: Participant[]): Record<string, { x: number; y: number }> {
  const out: Record<string, { x: number; y: number }> = { ...LAYOUT };
  const missing = participants.filter((p) => !out[p.id]);
  if (!missing.length) return out;
  const n = missing.length;
  missing.forEach((p, i) => {
    const angle = (Math.PI * 2 * i) / n - Math.PI / 2;
    out[p.id] = {
      x: 50 + Math.cos(angle) * 32,
      y: 50 + Math.sin(angle) * 28,
    };
  });
  return out;
}

export function TradeGraph({ participants, obligations, phase, matchedObligationIds }: Props) {
  const positions = useMemo(() => layoutFor(participants), [participants]);
  const nodes = useMemo(
    () =>
      participants.map((p) => ({
        ...p,
        ...(positions[p.id] ?? { x: 50, y: 50 }),
      })),
    [participants, positions],
  );

  const folding =
    phase === "folding" ||
    phase === "folded" ||
    phase === "fx" ||
    phase === "settle" ||
    phase === "done";

  return (
    <div className="relative aspect-[16/11] w-full overflow-hidden rounded-2xl border border-forest/15 bg-parchment shadow-[0_12px_40px_rgba(14,52,40,0.06)]">
      <div className="geom-pattern absolute inset-0 opacity-60" />
      <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full">
        <defs>
          <marker id="arrow" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
            <path d="M0,0 L6,3 L0,6 Z" fill="rgba(14,52,40,0.35)" />
          </marker>
        </defs>
        {obligations.map((o, i) => {
          const from = positions[o.debtorId];
          const to = positions[o.creditorId];
          if (!from || !to) return null;
          const cancelled = folding && (matchedObligationIds?.has(o.id) ?? true);
          const mx = (from.x + to.x) / 2 + ((i % 5) - 2) * 1.2;
          const my = (from.y + to.y) / 2 + ((i % 3) - 1) * 1.4;
          return (
            <motion.path
              key={o.id}
              d={`M ${from.x} ${from.y} Q ${mx} ${my} ${to.x} ${to.y}`}
              fill="none"
              stroke={currencyColor(o.invoiceCurrency)}
              strokeWidth={0.35}
              markerEnd="url(#arrow)"
              className={phase === "graph" ? "edge-flow" : undefined}
              initial={false}
              animate={{
                opacity: cancelled ? 0.08 : 0.55,
                pathLength: cancelled ? 0.15 : 1,
              }}
              transition={{ duration: 0.8, delay: cancelled ? (i % 12) * 0.03 : 0 }}
            />
          );
        })}

        {nodes.map((n) => (
          <g key={n.id}>
            <motion.circle
              cx={n.x}
              cy={n.y}
              r={phase === "done" ? 3.2 : 3.8}
              fill={n.color}
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: "spring", stiffness: 200, damping: 18 }}
              style={{ filter: `drop-shadow(0 1px 2px rgba(14,52,40,0.25))` }}
            />
            <text
              x={n.x}
              y={n.y + 7.2}
              textAnchor="middle"
              fontSize="2.4"
              fill="rgba(28,28,28,0.8)"
              style={{ fontFamily: "var(--font-body)" }}
            >
              {n.shortName}
            </text>
          </g>
        ))}
      </svg>

      <div className="absolute bottom-3 left-3 flex flex-wrap gap-3 text-[11px] text-muted">
        <LegendSwatch color="#3A7A62" label="USD" />
        <LegendSwatch color="#1A4A38" label="AED" />
        <LegendSwatch color="#C9A227" label="EUR" />
        <span className="opacity-80">
          {obligations.length} invoices · {participants.length} SMEs
        </span>
      </div>

      {phase === "folding" && (
        <div className="absolute inset-0 flex items-center justify-center bg-cream/50 backdrop-blur-[1px]">
          <div className="font-display text-3xl font-bold tracking-[0.3em] text-forest">
            FOLDING
          </div>
        </div>
      )}
    </div>
  );
}

function LegendSwatch({ color, label }: { color: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="inline-block h-2 w-2 rounded-full" style={{ background: color }} />
      {label}
    </span>
  );
}

export function obligationTooltip(o: Obligation): string {
  const d = PARTICIPANT_BY_ID[o.debtorId]?.shortName ?? o.debtorId;
  const c = PARTICIPANT_BY_ID[o.creditorId]?.shortName ?? o.creditorId;
  return `${d} → ${c}: ${o.amount.toLocaleString()} ${o.invoiceCurrency}`;
}
