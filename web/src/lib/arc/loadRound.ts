import { createPublicClient, http, type Address } from "viem";
import { atomicSettlementAbi, clearingRoundAbi } from "./abis";
import { DEPLOYED, arcTestnet } from "./config";
import { fromMinorUnits } from "./encoding";

const client = createPublicClient({
  chain: arcTestnet,
  transport: http("https://rpc.testnet.arc.io"),
});

export type RoundSnapshot = {
  roundId: number;
  participants: Address[];
  positions: { participant: Address; usdc: number; eurc: number }[];
  approvals: Record<string, boolean>;
  fullyApproved: boolean;
  usdcDeposits: Record<string, number>;
};

export async function loadLatestRoundId(): Promise<number | null> {
  const next = await client.readContract({
    address: DEPLOYED.clearingRound,
    abi: clearingRoundAbi,
    functionName: "nextRoundId",
  });
  const id = Number(next) - 1;
  return id >= 1 ? id : null;
}

export async function loadRoundSnapshot(roundId: number): Promise<RoundSnapshot | null> {
  if (roundId < 1) return null;

  const [participants, positions, fullyApproved] = await Promise.all([
    client.readContract({
      address: DEPLOYED.clearingRound,
      abi: clearingRoundAbi,
      functionName: "getParticipants",
      args: [BigInt(roundId)],
    }),
    client.readContract({
      address: DEPLOYED.clearingRound,
      abi: clearingRoundAbi,
      functionName: "getNetPositions",
      args: [BigInt(roundId)],
    }),
    client.readContract({
      address: DEPLOYED.clearingRound,
      abi: clearingRoundAbi,
      functionName: "isFullyApproved",
      args: [BigInt(roundId)],
    }),
  ]);

  if (!participants.length) return null;

  const approvals: Record<string, boolean> = {};
  const usdcDeposits: Record<string, number> = {};

  await Promise.all(
    participants.map(async (addr) => {
      const [ok, deposited] = await Promise.all([
        client.readContract({
          address: DEPLOYED.clearingRound,
          abi: clearingRoundAbi,
          functionName: "approved",
          args: [BigInt(roundId), addr],
        }),
        client.readContract({
          address: DEPLOYED.atomicSettlement,
          abi: atomicSettlementAbi,
          functionName: "usdcDeposits",
          args: [BigInt(roundId), addr],
        }),
      ]);
      approvals[addr.toLowerCase()] = Boolean(ok);
      usdcDeposits[addr.toLowerCase()] = fromMinorUnits(deposited);
    }),
  );

  return {
    roundId,
    participants: [...participants],
    positions: positions.map((p) => ({
      participant: p.participant,
      usdc: fromMinorUnits(p.usdc),
      eurc: fromMinorUnits(p.eurc),
    })),
    approvals,
    fullyApproved: Boolean(fullyApproved),
    usdcDeposits,
  };
}
