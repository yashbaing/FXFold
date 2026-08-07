import { DEFAULT_RATES } from "@/lib/solver/rates";
import type { ExternalFxLeg, SettlementCurrency } from "@/lib/solver/types";

export interface RfqQuote {
  sellCurrency: SettlementCurrency;
  buyCurrency: SettlementCurrency;
  sellAmount: number;
  buyAmount: number;
  rate: number;
  venue: "StableFX";
  demo: boolean;
  quotedAt: string;
}

/**
 * Demo StableFX adapter — mock RFQ interface for residual FX.
 * Labelled clearly as a demo adapter when live credentials are unavailable.
 */
export async function quoteResidualFx(leg: ExternalFxLeg): Promise<RfqQuote> {
  await delay(480);
  const rate =
    leg.sellCurrency === "USDC" ? DEFAULT_RATES.usdcEurc : 1 / DEFAULT_RATES.usdcEurc;
  return {
    sellCurrency: leg.sellCurrency,
    buyCurrency: leg.buyCurrency,
    sellAmount: leg.sellAmount,
    buyAmount: leg.buyAmount,
    rate,
    venue: "StableFX",
    demo: true,
    quotedAt: new Date().toISOString(),
  };
}

export async function executeResidualFx(quote: RfqQuote): Promise<{
  status: "filled";
  demo: boolean;
  txHash: `0x${string}`;
  fillId: string;
}> {
  await delay(720);
  const fillId = `sfx-demo-${Date.now().toString(36)}`;
  // Deterministic-looking fake hash for demo settlement receipt
  const txHash = (`0x` +
    Array.from(fillId)
      .map((c) => c.charCodeAt(0).toString(16).padStart(2, "0"))
      .join("")
      .padEnd(64, "0")
      .slice(0, 64)) as `0x${string}`;
  return { status: "filled", demo: true, txHash, fillId };
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
