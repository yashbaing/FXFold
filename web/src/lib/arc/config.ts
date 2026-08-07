export const ARC_TESTNET = {
  id: 5042002,
  name: "Arc Testnet",
  nativeCurrency: { name: "USDC", symbol: "USDC", decimals: 18 },
  rpcUrls: {
    default: { http: ["https://rpc.testnet.arc.io"] },
  },
  blockExplorers: {
    default: { name: "Arcscan", url: "https://testnet.arcscan.app" },
  },
} as const;

export const ARC_TOKENS = {
  USDC: "0x3600000000000000000000000000000000000000" as const,
  EURC: "0x89B50855Aa3bE2F677cD6303Cec089B5F319D72a" as const,
  FX_ESCROW: "0xd68256f4D69C6BbEcB873D8588AE0Dc6B8E22E10" as const,
  PERMIT2: "0x000000000022D473030F116dDEE9F6B43aC78BA3" as const,
};

export const DEPLOYED = {
  obligationRegistry: (process.env.NEXT_PUBLIC_OBLIGATION_REGISTRY ?? "") as `0x${string}` | "",
  clearingRound: (process.env.NEXT_PUBLIC_CLEARING_ROUND ?? "") as `0x${string}` | "",
  stableFxAdapter: (process.env.NEXT_PUBLIC_STABLEFX_ADAPTER ?? "") as `0x${string}` | "",
  atomicSettlement: (process.env.NEXT_PUBLIC_ATOMIC_SETTLEMENT ?? "") as `0x${string}` | "",
};

export function explorerAddress(address: string): string {
  return `${ARC_TESTNET.blockExplorers.default.url}/address/${address}`;
}

export function explorerTx(hash: string): string {
  return `${ARC_TESTNET.blockExplorers.default.url}/tx/${hash}`;
}
