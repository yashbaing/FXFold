import { createPublicClient, formatUnits, http, type Address } from "viem";
import { erc20Abi } from "./abis";
import { ARC_TOKENS, arcTestnet } from "./config";

const client = createPublicClient({
  chain: arcTestnet,
  transport: http("https://rpc.testnet.arc.io"),
});

export type WalletBalances = {
  usdc: number;
  eurc: number;
  usdcRaw: bigint;
  eurcRaw: bigint;
};

export async function loadWalletBalances(address: Address): Promise<WalletBalances> {
  const [usdcRaw, eurcRaw] = await Promise.all([
    client.readContract({
      address: ARC_TOKENS.USDC,
      abi: erc20Abi,
      functionName: "balanceOf",
      args: [address],
    }),
    client.readContract({
      address: ARC_TOKENS.EURC,
      abi: erc20Abi,
      functionName: "balanceOf",
      args: [address],
    }),
  ]);

  return {
    usdcRaw,
    eurcRaw,
    usdc: Number(formatUnits(usdcRaw, 6)),
    eurc: Number(formatUnits(eurcRaw, 6)),
  };
}

export const CIRCLE_FAUCET_URL = "https://faucet.circle.com/";
