import type { Obligation, SettlementCurrency } from "@/lib/solver/types";

type Draft = {
  invoiceId: string;
  debtorId: string;
  creditorId: string;
  amount: number;
  invoiceCurrency: Obligation["invoiceCurrency"];
  settlementCurrency: SettlementCurrency;
  dueDate: string;
};

/**
 * Calibrated UAE SME trade network (~31 invoices).
 * Designed so FXFold compression is dramatic and close to the pitch story:
 * ~$1.24M gross trade, high liquidity + FX compression after fold.
 */
const DRAFTS: Draft[] = [
  // --- Cycle A (USD/USDC): Al Noor → Gulf Pearl → Meridian → Sahara → Al Noor ---
  { invoiceId: "INV-1001", debtorId: "alnoor", creditorId: "gulfpearl", amount: 98000, invoiceCurrency: "USD", settlementCurrency: "USDC", dueDate: "2026-08-20" },
  { invoiceId: "INV-1002", debtorId: "gulfpearl", creditorId: "meridian", amount: 92000, invoiceCurrency: "USD", settlementCurrency: "USDC", dueDate: "2026-08-21" },
  { invoiceId: "INV-1003", debtorId: "meridian", creditorId: "sahara", amount: 88000, invoiceCurrency: "USD", settlementCurrency: "USDC", dueDate: "2026-08-22" },
  { invoiceId: "INV-1004", debtorId: "sahara", creditorId: "alnoor", amount: 84000, invoiceCurrency: "USD", settlementCurrency: "USDC", dueDate: "2026-08-23" },

  // --- Cycle B (AED→USDC): Fresh → Crescent → Oasis → Barracuda → Fresh ---
  { invoiceId: "INV-1005", debtorId: "fresh", creditorId: "crescent", amount: 330000, invoiceCurrency: "AED", settlementCurrency: "USDC", dueDate: "2026-08-18" },
  { invoiceId: "INV-1006", debtorId: "crescent", creditorId: "oasis", amount: 310000, invoiceCurrency: "AED", settlementCurrency: "USDC", dueDate: "2026-08-19" },
  { invoiceId: "INV-1007", debtorId: "oasis", creditorId: "barracuda", amount: 295000, invoiceCurrency: "AED", settlementCurrency: "USDC", dueDate: "2026-08-20" },
  { invoiceId: "INV-1008", debtorId: "barracuda", creditorId: "fresh", amount: 280000, invoiceCurrency: "AED", settlementCurrency: "USDC", dueDate: "2026-08-21" },

  // --- Cycle C (EUR/EURC): Meridian → Fresh → Sahara → Gulf Pearl → Meridian ---
  { invoiceId: "INV-1009", debtorId: "meridian", creditorId: "fresh", amount: 42000, invoiceCurrency: "EUR", settlementCurrency: "EURC", dueDate: "2026-08-24" },
  { invoiceId: "INV-1010", debtorId: "fresh", creditorId: "sahara", amount: 39000, invoiceCurrency: "EUR", settlementCurrency: "EURC", dueDate: "2026-08-25" },
  { invoiceId: "INV-1011", debtorId: "sahara", creditorId: "gulfpearl", amount: 36000, invoiceCurrency: "EUR", settlementCurrency: "EURC", dueDate: "2026-08-26" },
  { invoiceId: "INV-1012", debtorId: "gulfpearl", creditorId: "meridian", amount: 34000, invoiceCurrency: "EUR", settlementCurrency: "EURC", dueDate: "2026-08-27" },

  // --- Cross edges creating FX tension (USD invoice settled in EURC / EUR in USDC) ---
  // Skewed so internal matching clears most FX, but a visible residual remains for StableFX.
  { invoiceId: "INV-1013", debtorId: "alnoor", creditorId: "oasis", amount: 72000, invoiceCurrency: "USD", settlementCurrency: "EURC", dueDate: "2026-08-28" },
  { invoiceId: "INV-1014", debtorId: "oasis", creditorId: "crescent", amount: 28000, invoiceCurrency: "EUR", settlementCurrency: "USDC", dueDate: "2026-08-28" },
  { invoiceId: "INV-1015", debtorId: "crescent", creditorId: "alnoor", amount: 52000, invoiceCurrency: "USD", settlementCurrency: "USDC", dueDate: "2026-08-29" },

  // --- More AED trade into USDC ---
  { invoiceId: "INV-1016", debtorId: "meridian", creditorId: "barracuda", amount: 185000, invoiceCurrency: "AED", settlementCurrency: "USDC", dueDate: "2026-08-15" },
  { invoiceId: "INV-1017", debtorId: "barracuda", creditorId: "sahara", amount: 160000, invoiceCurrency: "AED", settlementCurrency: "USDC", dueDate: "2026-08-16" },
  { invoiceId: "INV-1018", debtorId: "sahara", creditorId: "meridian", amount: 140000, invoiceCurrency: "AED", settlementCurrency: "USDC", dueDate: "2026-08-17" },

  // --- Bilateral offsets ---
  { invoiceId: "INV-1019", debtorId: "gulfpearl", creditorId: "crescent", amount: 27000, invoiceCurrency: "USD", settlementCurrency: "USDC", dueDate: "2026-08-30" },
  { invoiceId: "INV-1020", debtorId: "crescent", creditorId: "gulfpearl", amount: 21000, invoiceCurrency: "USD", settlementCurrency: "USDC", dueDate: "2026-08-30" },
  { invoiceId: "INV-1021", debtorId: "fresh", creditorId: "alnoor", amount: 31000, invoiceCurrency: "EUR", settlementCurrency: "EURC", dueDate: "2026-08-31" },
  { invoiceId: "INV-1022", debtorId: "alnoor", creditorId: "fresh", amount: 18000, invoiceCurrency: "EUR", settlementCurrency: "EURC", dueDate: "2026-08-31" },

  // --- Residual liquidity / FX shaping legs ---
  { invoiceId: "INV-1023", debtorId: "oasis", creditorId: "gulfpearl", amount: 45000, invoiceCurrency: "USD", settlementCurrency: "USDC", dueDate: "2026-09-01" },
  { invoiceId: "INV-1024", debtorId: "barracuda", creditorId: "crescent", amount: 22000, invoiceCurrency: "EUR", settlementCurrency: "EURC", dueDate: "2026-09-01" },
  { invoiceId: "INV-1025", debtorId: "crescent", creditorId: "barracuda", amount: 67000, invoiceCurrency: "AED", settlementCurrency: "USDC", dueDate: "2026-09-02" },
  { invoiceId: "INV-1026", debtorId: "sahara", creditorId: "oasis", amount: 58000, invoiceCurrency: "USD", settlementCurrency: "EURC", dueDate: "2026-09-02" },
  { invoiceId: "INV-1027", debtorId: "meridian", creditorId: "alnoor", amount: 12000, invoiceCurrency: "EUR", settlementCurrency: "USDC", dueDate: "2026-09-03" },
  { invoiceId: "INV-1028", debtorId: "alnoor", creditorId: "meridian", amount: 41000, invoiceCurrency: "USD", settlementCurrency: "USDC", dueDate: "2026-09-03" },
  { invoiceId: "INV-1029", debtorId: "gulfpearl", creditorId: "fresh", amount: 155000, invoiceCurrency: "AED", settlementCurrency: "USDC", dueDate: "2026-09-04" },
  { invoiceId: "INV-1030", debtorId: "fresh", creditorId: "oasis", amount: 26000, invoiceCurrency: "USD", settlementCurrency: "USDC", dueDate: "2026-09-04" },
  { invoiceId: "INV-1031", debtorId: "barracuda", creditorId: "oasis", amount: 45000, invoiceCurrency: "USD", settlementCurrency: "EURC", dueDate: "2026-09-05" },
];

export const OBLIGATIONS: Obligation[] = DRAFTS.map((d, i) => ({
  id: `obl-${String(i + 1).padStart(3, "0")}`,
  invoiceId: d.invoiceId,
  debtorId: d.debtorId,
  creditorId: d.creditorId,
  amount: d.amount,
  invoiceCurrency: d.invoiceCurrency,
  acceptedSettlementCurrencies: [d.settlementCurrency],
  settlementCurrency: d.settlementCurrency,
  dueDate: d.dueDate,
  status: "accepted",
}));

export function grossTradePreviewUsd(): number {
  // lightweight preview without importing solver cycle
  const aedUsd = 0.272294;
  const eurUsd = 1.085;
  return OBLIGATIONS.reduce((sum, o) => {
    if (o.invoiceCurrency === "USD") return sum + o.amount;
    if (o.invoiceCurrency === "EUR") return sum + o.amount * eurUsd;
    return sum + o.amount * aedUsd;
  }, 0);
}
