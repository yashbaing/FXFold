import { createPublicClient, http, encodePacked, keccak256, pad, stringToHex } from "viem";
import { runFxFold } from "../src/lib/solver/fold.ts";
import fs from "node:fs";

const REGISTRY = "0xfEEB09bc3b20AC96B77E98604227b2Fe6e8f693e";
const abi = [
  {
    type: "function",
    name: "nextId",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "uint256" }],
  },
  {
    type: "function",
    name: "getObligation",
    stateMutability: "view",
    inputs: [{ name: "obligationId", type: "uint256" }],
    outputs: [
      {
        type: "tuple",
        components: [
          { name: "invoiceId", type: "bytes32" },
          { name: "debtor", type: "address" },
          { name: "creditor", type: "address" },
          { name: "amount", type: "uint256" },
          { name: "invoiceCurrency", type: "bytes32" },
          { name: "settlementCurrency", type: "bytes32" },
          { name: "dueDate", type: "uint64" },
          { name: "status", type: "uint8" },
          { name: "debtorAccepted", type: "bool" },
          { name: "creditorAccepted", type: "bool" },
        ],
      },
    ],
  },
];

function fromBytes32(value) {
  const hex = value.replace(/^0x/, "").replace(/(00)+$/g, "");
  let out = "";
  for (let i = 0; i < hex.length; i += 2) {
    const code = parseInt(hex.slice(i, i + 2), 16);
    if (!code) break;
    out += String.fromCharCode(code);
  }
  return out;
}

const client = createPublicClient({
  transport: http("https://rpc.testnet.arc.io"),
});

const nextId = Number(await client.readContract({ address: REGISTRY, abi, functionName: "nextId" }));
const obligations = [];
const addressSet = new Set();

for (let id = 1; id < nextId; id++) {
  const o = await client.readContract({
    address: REGISTRY,
    abi,
    functionName: "getObligation",
    args: [BigInt(id)],
  });
  if (Number(o.status) !== 2) continue;
  addressSet.add(o.debtor.toLowerCase());
  addressSet.add(o.creditor.toLowerCase());
  obligations.push({
    id: `onchain-${id}`,
    onChainId: id,
    invoiceId: o.invoiceId,
    debtorId: o.debtor.toLowerCase(),
    creditorId: o.creditor.toLowerCase(),
    amount: Number(o.amount) / 1e6,
    invoiceCurrency: fromBytes32(o.invoiceCurrency),
    acceptedSettlementCurrencies: [fromBytes32(o.settlementCurrency)],
    settlementCurrency: fromBytes32(o.settlementCurrency),
    dueDate: "2026-09-01",
    status: "accepted",
  });
}

const palette = ["#0E3428", "#C9A227", "#1A4A38"];
const participants = [...addressSet].map((addr, i) => ({
  id: addr,
  name: addr,
  shortName: addr.slice(2, 6),
  city: "UAE",
  sector: "SME",
  address: addr,
  color: palette[i % palette.length],
}));

const result = runFxFold(obligations, participants);
const out = {
  metrics: result.metrics,
  obligationIds: obligations.map((o) => o.onChainId),
  participants: participants.map((p) => p.address),
  positions: result.netPositions.map((p) => {
    const part = participants.find((x) => x.id === p.participantId);
    return {
      participant: part.address,
      usdc: Math.round(p.usdc * 1e6),
      eurc: Math.round(p.eurc * 1e6),
    };
  }),
  legs: result.externalFxLegs.map((l) => ({
    sellCurrency: l.sellCurrency,
    buyCurrency: l.buyCurrency,
    sellAmount: Math.round(l.sellAmount * 1e6),
    buyAmount: Math.round(l.buyAmount * 1e6),
  })),
  roundHash: "0x" + result.roundHash.replace(/^0x/, "").padEnd(64, "0").slice(0, 64),
};
fs.writeFileSync("/tmp/fold-result.json", JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
