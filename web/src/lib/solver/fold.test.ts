import { describe, expect, it } from "vitest";
import { OBLIGATIONS } from "@/lib/data/obligations";
import { PARTICIPANTS } from "@/lib/data/participants";
import { formatMultiplier, formatPct, formatUsd, runFxFold } from "./fold";

describe("FXFold solver", () => {
  it("compresses the UAE demo network dramatically", () => {
    const result = runFxFold(OBLIGATIONS, PARTICIPANTS);
    const m = result.metrics;

    // eslint-disable-next-line no-console
    console.log({
      grossTrade: formatUsd(m.grossTradeUsd),
      grossFx: formatUsd(m.grossFxDemandUsd),
      externalLiquidity: formatUsd(m.externalLiquidityUsd),
      externalFx: formatUsd(m.externalFxUsd),
      internalFx: formatUsd(m.internalFxMatchedUsd),
      liqComp: formatPct(m.liquidityCompression),
      fxComp: formatPct(m.fxCompression),
      multiplier: formatMultiplier(m.tradeMultiplier),
      obligations: m.obligationCount,
      matches: result.internalFxMatches.length,
      externalLegs: result.externalFxLegs.length,
    });

    expect(m.obligationCount).toBe(31);
    expect(m.participantCount).toBe(8);
    expect(m.grossTradeUsd).toBeGreaterThan(1_000_000);
    expect(m.externalLiquidityUsd).toBeLessThan(m.grossTradeUsd * 0.25);
    expect(m.liquidityCompression).toBeGreaterThan(0.7);
    expect(m.tradeMultiplier).toBeGreaterThan(4);
    expect(result.roundHash.startsWith("0x")).toBe(true);

    // Participant nets + StableFX venue inventory remain balanced
    let usdc = result.netPositions.reduce((s, p) => s + p.usdc, 0);
    let eurc = result.netPositions.reduce((s, p) => s + p.eurc, 0);
    for (const leg of result.externalFxLegs) {
      if (leg.sellCurrency === "USDC") {
        usdc += leg.sellAmount;
        eurc -= leg.buyAmount;
      } else {
        eurc += leg.sellAmount;
        usdc -= leg.buyAmount;
      }
    }
    expect(Math.abs(usdc)).toBeLessThan(0.05);
    expect(Math.abs(eurc)).toBeLessThan(0.05);
  });
});
