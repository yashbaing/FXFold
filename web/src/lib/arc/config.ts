import { defineChain } from "viem";

export const arcTestnet = defineChain({
  id: 5042002,
  name: "Arc Testnet",
  nativeCurrency: { name: "USDC", symbol: "USDC", decimals: 18 },
  rpcUrls: {
    default: {
      http: ["https://rpc.testnet.arc.io"],
      webSocket: ["wss://rpc.testnet.arc.io"],
    },
  },
  blockExplorers: {
    default: { name: "Arcscan", url: "https://testnet.arcscan.app" },
  },
  testnet: true,
});

/** @deprecated use arcTestnet */
export const ARC_TESTNET = {
  id: arcTestnet.id,
  name: arcTestnet.name,
  nativeCurrency: arcTestnet.nativeCurrency,
  rpcUrls: arcTestnet.rpcUrls,
  blockExplorers: arcTestnet.blockExplorers,
} as const;

export const ARC_TOKENS = {
  USDC: "0x3600000000000000000000000000000000000000" as const,
  EURC: "0x89B50855Aa3bE2F677cD6303Cec089B5F319D72a" as const,
  FX_ESCROW: "0xd68256f4D69C6BbEcB873D8588AE0Dc6B8E22E10" as const,
  PERMIT2: "0x000000000022D473030F116dDEE9F6B43aC78BA3" as const,
};

const FALLBACK = {
  obligationRegistry: "0xfEEB09bc3b20AC96B77E98604227b2Fe6e8f693e",
  clearingRound: "0x8f42A21CaFFAFe13100D1b6EAE0472129159c94C",
  stableFxAdapter: "0x900717256f125B8869855E1B8B37D5595aE2102e",
  atomicSettlement: "0x75AC6F76B359A7Ad0D050d1f38D958363db5BA2c",
} as const;

export const DEPLOYED = {
  obligationRegistry: (process.env.NEXT_PUBLIC_OBLIGATION_REGISTRY ||
    FALLBACK.obligationRegistry) as `0x${string}`,
  clearingRound: (process.env.NEXT_PUBLIC_CLEARING_ROUND ||
    FALLBACK.clearingRound) as `0x${string}`,
  stableFxAdapter: (process.env.NEXT_PUBLIC_STABLEFX_ADAPTER ||
    FALLBACK.stableFxAdapter) as `0x${string}`,
  atomicSettlement: (process.env.NEXT_PUBLIC_ATOMIC_SETTLEMENT ||
    FALLBACK.atomicSettlement) as `0x${string}`,
};

export function explorerAddress(address: string): string {
  return `${arcTestnet.blockExplorers.default.url}/address/${address}`;
}

export function explorerTx(hash: string): string {
  return `${arcTestnet.blockExplorers.default.url}/tx/${hash}`;
}

export function shortAddr(address: string): string {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}
