export type InvoiceCurrency = "AED" | "USD" | "EUR";
export type SettlementCurrency = "USDC" | "EURC";

export interface Participant {
  id: string;
  name: string;
  shortName: string;
  city: string;
  sector: string;
  /** Deterministic demo wallet (not a real key). */
  address: `0x${string}`;
  color: string;
}

export interface Obligation {
  id: string;
  invoiceId: string;
  debtorId: string;
  creditorId: string;
  amount: number; // major units in invoice currency
  invoiceCurrency: InvoiceCurrency;
  acceptedSettlementCurrencies: SettlementCurrency[];
  settlementCurrency: SettlementCurrency;
  dueDate: string;
  status: "proposed" | "accepted" | "included" | "settled";
}

export interface FxRates {
  /** USD per 1 AED */
  aedUsd: number;
  /** USD per 1 EUR */
  eurUsd: number;
  /** EURC per 1 USDC */
  usdcEurc: number;
}

export interface CurrencyExposure {
  participantId: string;
  usdc: number; // positive = surplus / receive
  eurc: number;
}

export interface InternalFxMatch {
  id: string;
  fromParticipantId: string; // provides sellCurrency
  toParticipantId: string;
  sellCurrency: SettlementCurrency;
  buyCurrency: SettlementCurrency;
  sellAmount: number;
  buyAmount: number;
}

export interface ExternalFxLeg {
  id: string;
  sellCurrency: SettlementCurrency;
  buyCurrency: SettlementCurrency;
  sellAmount: number;
  buyAmount: number;
  venue: "StableFX";
  demo: boolean;
}

export interface SettlementLeg {
  fromParticipantId: string;
  toParticipantId: string;
  currency: SettlementCurrency;
  amount: number;
}

export interface CompressionMetrics {
  grossTradeUsd: number;
  grossFxDemandUsd: number;
  externalLiquidityUsd: number;
  externalFxUsd: number;
  internalFxMatchedUsd: number;
  liquidityCompression: number; // 0..1
  fxCompression: number; // 0..1
  tradeMultiplier: number;
  obligationCount: number;
  participantCount: number;
  settlementLegCount: number;
}

export interface SolverResult {
  rates: FxRates;
  grossTradeUsd: number;
  netPositions: CurrencyExposure[];
  internalFxMatches: InternalFxMatch[];
  externalFxLegs: ExternalFxLeg[];
  settlementLegs: SettlementLeg[];
  includedObligationIds: string[];
  metrics: CompressionMetrics;
  roundHash: string;
}
