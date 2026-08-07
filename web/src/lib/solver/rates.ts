import type { FxRates, InvoiceCurrency, SettlementCurrency } from "./types";

export const DEFAULT_RATES: FxRates = {
  aedUsd: 0.272294, // 1 AED ≈ 0.2723 USD (3.6725 AED/USD)
  eurUsd: 1.085,
  usdcEurc: 0.921659, // 1/1.085
};

export function toUsd(
  amount: number,
  currency: InvoiceCurrency | SettlementCurrency,
  rates: FxRates = DEFAULT_RATES,
): number {
  switch (currency) {
    case "USD":
    case "USDC":
      return amount;
    case "EUR":
    case "EURC":
      return amount * rates.eurUsd;
    case "AED":
      return amount * rates.aedUsd;
    default:
      return amount;
  }
}

export function invoiceToSettlementAmount(
  amount: number,
  invoiceCurrency: InvoiceCurrency,
  settlementCurrency: SettlementCurrency,
  rates: FxRates = DEFAULT_RATES,
): number {
  const usd = toUsd(amount, invoiceCurrency, rates);
  if (settlementCurrency === "USDC") return usd;
  return usd / rates.eurUsd; // EURC
}

export function convertSettlement(
  amount: number,
  from: SettlementCurrency,
  to: SettlementCurrency,
  rates: FxRates = DEFAULT_RATES,
): number {
  if (from === to) return amount;
  if (from === "USDC" && to === "EURC") return amount * rates.usdcEurc;
  return amount / rates.usdcEurc;
}
