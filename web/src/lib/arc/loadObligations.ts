import { createPublicClient, http, type Address, type Hex } from "viem";
import { obligationRegistryAbi } from "./abis";
import { arcTestnet, DEPLOYED } from "./config";
import { fromBytes32String, fromMinorUnits } from "./encoding";
import type {
  InvoiceCurrency,
  Obligation,
  Participant,
  SettlementCurrency,
} from "@/lib/solver/types";

const STATUS_MAP = ["proposed", "proposed", "accepted", "included", "settled", "proposed"] as const;

export type ChainObligation = Obligation & {
  onChainId: number;
  debtor: Address;
  creditor: Address;
  debtorAccepted: boolean;
  creditorAccepted: boolean;
};

const client = createPublicClient({
  chain: arcTestnet,
  transport: http("https://rpc.testnet.arc.io"),
});

export async function loadChainObligations(): Promise<{
  obligations: ChainObligation[];
  participants: Participant[];
}> {
  const nextId = await client.readContract({
    address: DEPLOYED.obligationRegistry,
    abi: obligationRegistryAbi,
    functionName: "nextId",
  });

  const max = Number(nextId);
  const obligations: ChainObligation[] = [];
  const addressSet = new Set<Address>();

  for (let id = 1; id < max; id++) {
    const o = await client.readContract({
      address: DEPLOYED.obligationRegistry,
      abi: obligationRegistryAbi,
      functionName: "getObligation",
      args: [BigInt(id)],
    });

    const statusIdx = Number(o.status);
    // Skip empty / cancelled
    if (statusIdx === 0 || statusIdx === 5) continue;

    const invoiceCurrency = fromBytes32String(o.invoiceCurrency as Hex) as InvoiceCurrency;
    const settlementCurrency = fromBytes32String(o.settlementCurrency as Hex) as SettlementCurrency;
    const status = STATUS_MAP[statusIdx] ?? "proposed";

    addressSet.add(o.debtor);
    addressSet.add(o.creditor);

    obligations.push({
      id: `onchain-${id}`,
      onChainId: id,
      invoiceId: o.invoiceId,
      debtorId: o.debtor.toLowerCase(),
      creditorId: o.creditor.toLowerCase(),
      debtor: o.debtor,
      creditor: o.creditor,
      amount: fromMinorUnits(o.amount),
      invoiceCurrency,
      acceptedSettlementCurrencies: [settlementCurrency],
      settlementCurrency,
      dueDate: new Date(Number(o.dueDate) * 1000).toISOString().slice(0, 10),
      status: status === "included" ? "included" : status === "settled" ? "settled" : status === "accepted" ? "accepted" : "proposed",
      debtorAccepted: o.debtorAccepted,
      creditorAccepted: o.creditorAccepted,
    });
  }

  const palette = ["#0E3428", "#1A4A38", "#C9A227", "#8F6F12", "#245A45", "#3A7A62", "#E0BC4A", "#5C8A74"];
  const participants: Participant[] = [...addressSet].map((addr, i) => ({
    id: addr.toLowerCase(),
    name: `${addr.slice(0, 6)}…${addr.slice(-4)}`,
    shortName: `${addr.slice(2, 6)}`,
    city: "UAE",
    sector: "SME",
    address: addr,
    color: palette[i % palette.length],
  }));

  return { obligations, participants };
}
