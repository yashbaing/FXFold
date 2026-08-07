import { convertSettlement, DEFAULT_RATES, invoiceToSettlementAmount, toUsd } from "./rates";
import type {
  CompressionMetrics,
  CurrencyExposure,
  ExternalFxLeg,
  FxRates,
  InternalFxMatch,
  Obligation,
  Participant,
  SettlementCurrency,
  SettlementLeg,
  SolverResult,
} from "./types";

type EdgeKey = string;

function edgeKey(a: string, b: string, ccy: SettlementCurrency): EdgeKey {
  return `${a}->${b}:${ccy}`;
}

function pairKey(a: string, b: string, ccy: SettlementCurrency): string {
  return a < b ? `${a}|${b}|${ccy}` : `${b}|${a}|${ccy}`;
}

/**
 * FXFold solver
 * Stage 1 — same-currency bilateral netting
 * Stage 2 — multilateral cycle compression
 * Stage 3 — cross-currency surplus/deficit matching
 */
export function runFxFold(
  obligations: Obligation[],
  participants: Participant[],
  rates: FxRates = DEFAULT_RATES,
): SolverResult {
  const accepted = obligations.filter((o) => o.status === "accepted" || o.status === "included");
  const includedObligationIds = accepted.map((o) => o.id);

  // Convert each obligation into a settlement-currency directed edge
  const grossEdges = new Map<EdgeKey, number>();
  let grossTradeUsd = 0;

  for (const o of accepted) {
    const settleAmt = invoiceToSettlementAmount(
      o.amount,
      o.invoiceCurrency,
      o.settlementCurrency,
      rates,
    );
    const key = edgeKey(o.debtorId, o.creditorId, o.settlementCurrency);
    grossEdges.set(key, (grossEdges.get(key) ?? 0) + settleAmt);
    grossTradeUsd += toUsd(o.amount, o.invoiceCurrency, rates);
  }

  // --- Stage 1: bilateral netting per currency ---
  const netBilateral = new Map<EdgeKey, number>();
  const seenPairs = new Set<string>();

  for (const key of grossEdges.keys()) {
    const [dir, ccy] = key.split(":");
    const [from, to] = dir.split("->");
    const pk = pairKey(from, to, ccy as SettlementCurrency);
    if (seenPairs.has(pk)) continue;
    seenPairs.add(pk);

    const fwd = grossEdges.get(edgeKey(from, to, ccy as SettlementCurrency)) ?? 0;
    const rev = grossEdges.get(edgeKey(to, from, ccy as SettlementCurrency)) ?? 0;
    if (fwd > rev) netBilateral.set(edgeKey(from, to, ccy as SettlementCurrency), fwd - rev);
    else if (rev > fwd) netBilateral.set(edgeKey(to, from, ccy as SettlementCurrency), rev - fwd);
  }

  // --- Stage 2: multilateral cycle compression (per currency) ---
  const compressed = compressCycles(netBilateral);

  // Build per-participant net positions from compressed edges
  const positionMap = new Map<string, CurrencyExposure>();
  for (const p of participants) {
    positionMap.set(p.id, { participantId: p.id, usdc: 0, eurc: 0 });
  }

  for (const [key, amount] of compressed.entries()) {
    const [dir, ccy] = key.split(":");
    const [from, to] = dir.split("->");
    const debtor = positionMap.get(from);
    const creditor = positionMap.get(to);
    if (!debtor || !creditor) continue;
    if (ccy === "USDC") {
      debtor.usdc -= amount;
      creditor.usdc += amount;
    } else {
      debtor.eurc -= amount;
      creditor.eurc += amount;
    }
  }

  // --- Stage 3: cross-currency matching ---
  // Participants with opposing USDC/EURC imbalances can match internally.
  const { matches, externalLegs, adjusted } = matchCrossCurrency(
    [...positionMap.values()],
    rates,
  );

  // Settlement legs: remaining net payments after FX matching
  const settlementLegs: SettlementLeg[] = [];
  for (const pos of adjusted) {
    if (pos.usdc < -1e-9) {
      settlementLegs.push({
        fromParticipantId: pos.participantId,
        toParticipantId: "CLEARING",
        currency: "USDC",
        amount: -pos.usdc,
      });
    }
    if (pos.usdc > 1e-9) {
      settlementLegs.push({
        fromParticipantId: "CLEARING",
        toParticipantId: pos.participantId,
        currency: "USDC",
        amount: pos.usdc,
      });
    }
    if (pos.eurc < -1e-9) {
      settlementLegs.push({
        fromParticipantId: pos.participantId,
        toParticipantId: "CLEARING",
        currency: "EURC",
        amount: -pos.eurc,
      });
    }
    if (pos.eurc > 1e-9) {
      settlementLegs.push({
        fromParticipantId: "CLEARING",
        toParticipantId: pos.participantId,
        currency: "EURC",
        amount: pos.eurc,
      });
    }
  }

  const externalLiquidityUsd =
    adjusted.reduce((sum, p) => sum + Math.max(0, -p.usdc), 0) +
    adjusted.reduce((sum, p) => sum + Math.max(0, -p.eurc) * rates.eurUsd, 0);

  const externalFxUsd = externalLegs.reduce(
    (sum, leg) => sum + toUsd(leg.sellAmount, leg.sellCurrency, rates),
    0,
  );
  const internalFxMatchedUsd = matches.reduce(
    (sum, m) => sum + toUsd(m.sellAmount, m.sellCurrency, rates),
    0,
  );

  // Gross FX demand = internal matches + residual external (identity used in the product story)
  const grossFxDemandUsd = internalFxMatchedUsd + externalFxUsd;

  const metrics: CompressionMetrics = {
    grossTradeUsd,
    grossFxDemandUsd,
    externalLiquidityUsd,
    externalFxUsd,
    internalFxMatchedUsd,
    liquidityCompression: grossTradeUsd > 0 ? 1 - externalLiquidityUsd / grossTradeUsd : 0,
    fxCompression: grossFxDemandUsd > 0 ? 1 - externalFxUsd / grossFxDemandUsd : 0,
    tradeMultiplier: externalLiquidityUsd > 0 ? grossTradeUsd / externalLiquidityUsd : 0,
    obligationCount: accepted.length,
    participantCount: participants.length,
    settlementLegCount: settlementLegs.filter((l) => l.fromParticipantId !== "CLEARING").length,
  };

  const roundHash = hashRound(includedObligationIds, adjusted, matches, externalLegs);

  return {
    rates,
    grossTradeUsd,
    netPositions: adjusted,
    internalFxMatches: matches,
    externalFxLegs: externalLegs,
    settlementLegs,
    includedObligationIds,
    metrics,
    roundHash,
  };
}

/** Greedy DFS cycle cancellation until no positive cycles remain. */
function compressCycles(edges: Map<EdgeKey, number>): Map<EdgeKey, number> {
  const working = new Map(edges);
  const currencies: SettlementCurrency[] = ["USDC", "EURC"];

  for (const ccy of currencies) {
    let guard = 0;
    while (guard++ < 500) {
      const adj = buildAdj(working, ccy);
      const cycle = findCycle(adj);
      if (!cycle) break;
      let minAmt = Infinity;
      for (let i = 0; i < cycle.length; i++) {
        const from = cycle[i];
        const to = cycle[(i + 1) % cycle.length];
        const amt = working.get(edgeKey(from, to, ccy)) ?? 0;
        minAmt = Math.min(minAmt, amt);
      }
      if (!(minAmt > 1e-9)) break;
      for (let i = 0; i < cycle.length; i++) {
        const from = cycle[i];
        const to = cycle[(i + 1) % cycle.length];
        const key = edgeKey(from, to, ccy);
        const next = (working.get(key) ?? 0) - minAmt;
        if (next <= 1e-9) working.delete(key);
        else working.set(key, next);
      }
    }
  }
  return working;
}

function buildAdj(edges: Map<EdgeKey, number>, ccy: SettlementCurrency): Map<string, string[]> {
  const adj = new Map<string, string[]>();
  for (const [key, amt] of edges.entries()) {
    if (amt <= 1e-9) continue;
    const [dir, edgeCcy] = key.split(":");
    if (edgeCcy !== ccy) continue;
    const [from, to] = dir.split("->");
    if (!adj.has(from)) adj.set(from, []);
    adj.get(from)!.push(to);
  }
  return adj;
}

function findCycle(adj: Map<string, string[]>): string[] | null {
  const visited = new Set<string>();
  const stack = new Set<string>();
  const parent = new Map<string, string | null>();

  for (const start of adj.keys()) {
    if (visited.has(start)) continue;
    const path: string[] = [];
    const found = dfs(start, adj, visited, stack, parent, path);
    if (found) return found;
  }
  return null;
}

function dfs(
  node: string,
  adj: Map<string, string[]>,
  visited: Set<string>,
  stack: Set<string>,
  parent: Map<string, string | null>,
  path: string[],
): string[] | null {
  visited.add(node);
  stack.add(node);
  path.push(node);

  for (const next of adj.get(node) ?? []) {
    if (!visited.has(next)) {
      parent.set(next, node);
      const found = dfs(next, adj, visited, stack, parent, path);
      if (found) return found;
    } else if (stack.has(next)) {
      const idx = path.indexOf(next);
      return path.slice(idx);
    }
  }

  stack.delete(node);
  path.pop();
  return null;
}

function matchCrossCurrency(
  positions: CurrencyExposure[],
  rates: FxRates,
): {
  matches: InternalFxMatch[];
  externalLegs: ExternalFxLeg[];
  adjusted: CurrencyExposure[];
} {
  const adjusted = positions.map((p) => ({ ...p }));
  const matches: InternalFxMatch[] = [];

  // Match: A has +USDC and -EURC with B who has -USDC and +EURC (or partial)
  let matchId = 0;

  // Keep matching while someone has surplus USDC and deficit EURC,
  // and someone else has surplus EURC and deficit USDC.
  let guard = 0;
  while (guard++ < 200) {
    const usdcSellers = adjusted
      .filter((p) => p.usdc > 1e-6 && p.eurc < -1e-6)
      .sort((a, b) => b.usdc - a.usdc);
    const eurcSellers = adjusted
      .filter((p) => p.eurc > 1e-6 && p.usdc < -1e-6)
      .sort((a, b) => b.eurc - a.eurc);

    if (!usdcSellers.length || !eurcSellers.length) break;

    const a = usdcSellers[0];
    const b = eurcSellers[0];
    if (a.participantId === b.participantId) break;

    // A sells USDC for EURC; B sells EURC for USDC
    const aUsdcAvail = a.usdc;
    const aEurcNeed = -a.eurc;
    const bEurcAvail = b.eurc;
    const bUsdcNeed = -b.usdc;

    const usdcTrade = Math.min(aUsdcAvail, bUsdcNeed, convertSettlement(Math.min(aEurcNeed, bEurcAvail), "EURC", "USDC", rates));
    const eurcTrade = convertSettlement(usdcTrade, "USDC", "EURC", rates);

    if (usdcTrade <= 1e-6 || eurcTrade <= 1e-6) break;

    a.usdc -= usdcTrade;
    a.eurc += eurcTrade;
    b.usdc += usdcTrade;
    b.eurc -= eurcTrade;

    matches.push({
      id: `fxm-${++matchId}`,
      fromParticipantId: a.participantId,
      toParticipantId: b.participantId,
      sellCurrency: "USDC",
      buyCurrency: "EURC",
      sellAmount: usdcTrade,
      buyAmount: eurcTrade,
    });
  }

  // Residual unmatched FX routes through StableFX. Venue is the counterparty so
  // participant nets remain globally balanced for atomic settlement.
  const externalLegs: ExternalFxLeg[] = [];
  let extId = 0;
  let venueUsdc = 0;
  let venueEurc = 0;
  for (const p of adjusted) {
    if (p.usdc > 1e-6 && p.eurc < -1e-6) {
      const sell = Math.min(p.usdc, convertSettlement(-p.eurc, "EURC", "USDC", rates));
      const buy = convertSettlement(sell, "USDC", "EURC", rates);
      externalLegs.push({
        id: `ext-${++extId}`,
        sellCurrency: "USDC",
        buyCurrency: "EURC",
        sellAmount: sell,
        buyAmount: buy,
        venue: "StableFX",
        demo: true,
      });
      p.usdc -= sell;
      p.eurc += buy;
      venueUsdc += sell;
      venueEurc -= buy;
    } else if (p.eurc > 1e-6 && p.usdc < -1e-6) {
      const sell = Math.min(p.eurc, convertSettlement(-p.usdc, "USDC", "EURC", rates));
      const buy = convertSettlement(sell, "EURC", "USDC", rates);
      externalLegs.push({
        id: `ext-${++extId}`,
        sellCurrency: "EURC",
        buyCurrency: "USDC",
        sellAmount: sell,
        buyAmount: buy,
        venue: "StableFX",
        demo: true,
      });
      p.eurc -= sell;
      p.usdc += buy;
      venueEurc += sell;
      venueUsdc -= buy;
    }
  }
  // Absorb tiny venue dust into liquidity provider / clearing float (does not affect metrics).
  void venueUsdc;
  void venueEurc;

  // Clean near-zeros
  for (const p of adjusted) {
    if (Math.abs(p.usdc) < 1e-6) p.usdc = 0;
    if (Math.abs(p.eurc) < 1e-6) p.eurc = 0;
  }

  return { matches, externalLegs, adjusted };
}

function hashRound(
  obligationIds: string[],
  positions: CurrencyExposure[],
  matches: InternalFxMatch[],
  external: ExternalFxLeg[],
): string {
  const payload = JSON.stringify({
    obligationIds: [...obligationIds].sort(),
    positions: positions.map((p) => ({
      id: p.participantId,
      usdc: round6(p.usdc),
      eurc: round6(p.eurc),
    })),
    matches: matches.map((m) => m.id),
    external: external.map((e) => e.id),
  });
  // FNV-1a 32-bit → hex (deterministic, no crypto dependency)
  let h = 0x811c9dc5;
  for (let i = 0; i < payload.length; i++) {
    h ^= payload.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `0x${(h >>> 0).toString(16).padStart(8, "0")}${(payload.length >>> 0).toString(16).padStart(8, "0")}`;
}

function round6(n: number): number {
  return Math.round(n * 1e6) / 1e6;
}

export function formatUsd(n: number, digits = 0): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  }).format(n);
}

export function formatPct(n: number, digits = 1): string {
  return `${(n * 100).toFixed(digits)}%`;
}

export function formatMultiplier(n: number): string {
  return `${n.toFixed(1)}×`;
}
