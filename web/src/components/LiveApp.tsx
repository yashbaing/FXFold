"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  useAccount,
  useConnect,
  useDisconnect,
  useSwitchChain,
  useWriteContract,
  useWaitForTransactionReceipt,
  usePublicClient,
} from "wagmi";
import { maxUint256, type Address, type Hex } from "viem";
import {
  atomicSettlementAbi,
  clearingRoundAbi,
  erc20Abi,
  obligationRegistryAbi,
} from "@/lib/arc/abis";
import {
  ARC_TOKENS,
  DEPLOYED,
  arcTestnet,
  explorerAddress,
  explorerTx,
  shortAddr,
} from "@/lib/arc/config";
import {
  invoiceIdFromLabel,
  toBytes32String,
  toMinorUnits,
  toOnChainSigned,
} from "@/lib/arc/encoding";
import { loadChainObligations, type ChainObligation } from "@/lib/arc/loadObligations";
import { compactUsd, formatMultiplier, formatPct, formatUsd } from "@/lib/format";
import { runFxFold } from "@/lib/solver/fold";
import type { Participant, SolverResult } from "@/lib/solver/types";
import { Metric } from "./Metric";
import { TradeGraph } from "./TradeGraph";

type Mode = "network" | "create" | "clearing";

export function LiveApp() {
  const { address, isConnected, chainId } = useAccount();
  const { connect, connectors, isPending: connecting } = useConnect();
  const injectedConnector = connectors[0];
  const { disconnect } = useDisconnect();
  const { switchChainAsync } = useSwitchChain();
  const publicClient = usePublicClient({ chainId: arcTestnet.id });
  const { writeContractAsync } = useWriteContract();

  const [mode, setMode] = useState<Mode>("network");
  const [obligations, setObligations] = useState<ChainObligation[]>([]);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [txHash, setTxHash] = useState<Hex | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<SolverResult | null>(null);
  const [roundId, setRoundId] = useState<number | null>(null);
  const [phase, setPhase] = useState<"graph" | "folded" | "settle" | "done">("graph");

  const { isLoading: txPending, isSuccess: txSuccess } = useWaitForTransactionReceipt({
    hash: txHash ?? undefined,
    chainId: arcTestnet.id,
  });

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await loadChainObligations();
      setObligations(data.obligations);
      setParticipants(data.participants);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load obligations");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh, txSuccess]);

  const active = useMemo(
    () => obligations.filter((o) => o.status === "accepted" || o.status === "included"),
    [obligations],
  );
  const pendingForMe = useMemo(() => {
    if (!address) return [];
    const me = address.toLowerCase();
    return obligations.filter(
      (o) =>
        o.status === "proposed" &&
        ((o.debtor.toLowerCase() === me && !o.debtorAccepted) ||
          (o.creditor.toLowerCase() === me && !o.creditorAccepted)),
    );
  }, [obligations, address]);

  const wrongChain = isConnected && chainId !== arcTestnet.id;

  async function ensureArc() {
    if (wrongChain) {
      await switchChainAsync({ chainId: arcTestnet.id });
    }
  }

  async function runTx(label: string, fn: () => Promise<Hex>) {
    setBusy(true);
    setError(null);
    try {
      await ensureArc();
      const hash = await fn();
      setTxHash(hash);
    } catch (e) {
      setError(e instanceof Error ? `${label}: ${e.message}` : `${label} failed`);
    } finally {
      setBusy(false);
    }
  }

  async function onAccept(id: number) {
    await runTx("Accept", () =>
      writeContractAsync({
        address: DEPLOYED.obligationRegistry,
        abi: obligationRegistryAbi,
        functionName: "acceptObligation",
        args: [BigInt(id)],
        chainId: arcTestnet.id,
      }),
    );
  }

  function onFold() {
    if (!active.length) {
      setError("No active obligations to fold");
      return;
    }
    const solved = runFxFold(active, participants);
    setResult(solved);
    setPhase("folded");
    setMode("clearing");
  }

  async function onProposeRound() {
    if (!result || !publicClient) return;
    const obligationIds = active.map((o) => BigInt(o.onChainId));
    const participantAddrs = participants.map((p) => p.address as Address);
    const positions = result.netPositions.map((p) => {
      const part = participants.find((x) => x.id === p.participantId)!;
      return {
        participant: part.address as Address,
        usdc: toOnChainSigned(p.usdc),
        eurc: toOnChainSigned(p.eurc),
      };
    });
    const legs = result.externalFxLegs.map((leg) => ({
      seller: participantAddrs[0],
      buyer: DEPLOYED.stableFxAdapter,
      sellCurrency: toBytes32String(leg.sellCurrency),
      buyCurrency: toBytes32String(leg.buyCurrency),
      sellAmount: toMinorUnits(leg.sellAmount),
      buyAmount: toMinorUnits(leg.buyAmount),
      externalLeg: true,
    }));
    const depositors: Address[] = [];
    const usdcDeposits: bigint[] = [];
    const eurcDeposits: bigint[] = [];
    for (const p of result.netPositions) {
      const part = participants.find((x) => x.id === p.participantId)!;
      if (p.usdc < 0 || p.eurc < 0) {
        depositors.push(part.address as Address);
        usdcDeposits.push(p.usdc < 0 ? toMinorUnits(-p.usdc) : BigInt(0));
        eurcDeposits.push(p.eurc < 0 ? toMinorUnits(-p.eurc) : BigInt(0));
      }
    }
    const raw = result.roundHash.replace(/^0x/, "");
    const roundHash = (`0x${raw.padEnd(64, "0").slice(0, 64)}`) as Hex;

    const nextBefore = await publicClient.readContract({
      address: DEPLOYED.clearingRound,
      abi: clearingRoundAbi,
      functionName: "nextRoundId",
    });

    await runTx("Propose clearing round", async () => {
      const hash = await writeContractAsync({
        address: DEPLOYED.clearingRound,
        abi: clearingRoundAbi,
        functionName: "proposeRound",
        args: [
          roundHash,
          obligationIds,
          participantAddrs,
          positions,
          legs,
          depositors,
          usdcDeposits,
          eurcDeposits,
        ],
        chainId: arcTestnet.id,
      });
      setRoundId(Number(nextBefore));
      setPhase("settle");
      return hash;
    });
  }

  async function onApproveRound() {
    if (!roundId) return;
    await runTx("Approve round", () =>
      writeContractAsync({
        address: DEPLOYED.clearingRound,
        abi: clearingRoundAbi,
        functionName: "approveRound",
        args: [BigInt(roundId)],
        chainId: arcTestnet.id,
      }),
    );
  }

  async function onDepositAndSettle() {
    if (!roundId || !result || !address || !publicClient) return;
    const me = address.toLowerCase();
    const myPos = result.netPositions.find(
      (p) =>
        p.participantId === me ||
        participants.find((x) => x.id === p.participantId)?.address.toLowerCase() === me,
    );
    await runTx("Deposit & settle", async () => {
      // Arc native USDC: contracts cannot transferFrom — deposit via msg.value (18 decimals)
      if (myPos && myPos.usdc < -1e-9) {
        const amount6 = toMinorUnits(-myPos.usdc);
        const value18 = amount6 * BigInt(10) ** BigInt(12);
        await writeContractAsync({
          address: DEPLOYED.atomicSettlement,
          abi: atomicSettlementAbi,
          functionName: "depositUsdc",
          args: [BigInt(roundId), amount6],
          value: value18,
          chainId: arcTestnet.id,
        });
      }
      // EURC still uses allowance + transferFrom
      if (myPos && myPos.eurc < -1e-9) {
        await writeContractAsync({
          address: ARC_TOKENS.EURC,
          abi: erc20Abi,
          functionName: "approve",
          args: [DEPLOYED.atomicSettlement, maxUint256],
          chainId: arcTestnet.id,
        });
      }
      const fully = await publicClient.readContract({
        address: DEPLOYED.clearingRound,
        abi: clearingRoundAbi,
        functionName: "isFullyApproved",
        args: [BigInt(roundId)],
      });
      if (!fully) {
        throw new Error("Round not fully approved yet — every participant must approve");
      }
      const hash = await writeContractAsync({
        address: DEPLOYED.atomicSettlement,
        abi: atomicSettlementAbi,
        functionName: "settleRound",
        args: [BigInt(roundId)],
        chainId: arcTestnet.id,
        gas: BigInt(2_000_000),
      });
      setPhase("done");
      return hash;
    });
  }

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-5 pb-16 pt-2 md:px-10">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="font-display text-3xl font-semibold tracking-tight text-forest md:text-4xl">
            Live clearing
          </div>
          <p className="mt-1 max-w-xl text-sm text-muted md:text-base">
            Real obligations on Arc Testnet. Connect a wallet, accept invoices, fold the network,
            approve the clearing round, and settle USDC/EURC on-chain.
          </p>
        </div>
        <WalletBar
          isConnected={isConnected}
          address={address}
          connecting={connecting}
          wrongChain={wrongChain}
          canConnect={Boolean(injectedConnector)}
          onConnect={() =>
            injectedConnector && connect({ connector: injectedConnector, chainId: arcTestnet.id })
          }
          onDisconnect={() => disconnect()}
          onSwitch={() => void switchChainAsync({ chainId: arcTestnet.id })}
        />
      </div>

      <div className="flex flex-wrap gap-2 text-sm">
        {(
          [
            ["network", "Network"],
            ["create", "New invoice"],
            ["clearing", "Clearing"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setMode(id)}
            className={`rounded-md px-3 py-1.5 ${
              mode === id ? "bg-forest text-cream" : "bg-cream-deep text-muted hover:text-forest"
            }`}
          >
            {label}
          </button>
        ))}
        <button
          type="button"
          onClick={() => void refresh()}
          className="rounded-md border border-forest/15 px-3 py-1.5 text-muted hover:text-forest"
        >
          Refresh chain
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">
          {error}
        </div>
      )}
      {(txHash || txPending) && (
        <div className="rounded-lg border border-forest/15 bg-parchment px-4 py-3 text-sm text-muted">
          {txPending ? "Transaction pending…" : "Transaction confirmed."}{" "}
          {txHash && (
            <a href={explorerTx(txHash)} target="_blank" rel="noreferrer" className="text-forest underline">
              View on Arcscan
            </a>
          )}
        </div>
      )}

      {mode === "create" && (
        <CreateInvoice
          address={address}
          busy={busy || !isConnected || wrongChain}
          onSubmit={async (form) => {
            if (!address) return;
            const invoiceId = invoiceIdFromLabel(form.invoiceLabel);
            await runTx("Propose obligation", () =>
              writeContractAsync({
                address: DEPLOYED.obligationRegistry,
                abi: obligationRegistryAbi,
                functionName: "proposeObligation",
                args: [
                  invoiceId,
                  form.iAmDebtor ? address : (form.counterparty as Address),
                  form.iAmDebtor ? (form.counterparty as Address) : address,
                  toMinorUnits(form.amount),
                  toBytes32String(form.invoiceCurrency),
                  toBytes32String(form.settlementCurrency),
                  BigInt(Math.floor(Date.now() / 1000) + form.dueDays * 86400),
                ],
                chainId: arcTestnet.id,
              }),
            );
            setMode("network");
          }}
        />
      )}

      {mode === "network" && (
        <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
          {loading ? (
            <div className="flex aspect-[16/11] items-center justify-center rounded-2xl border border-forest/15 bg-parchment text-muted">
              Loading obligations from Arc…
            </div>
          ) : (
            <TradeGraph
              participants={participants}
              obligations={active.length ? active : obligations}
              phase={phase === "done" ? "done" : phase === "folded" || phase === "settle" ? "folded" : "graph"}
              matchedObligationIds={
                phase === "graph" ? undefined : new Set(active.map((o) => o.id))
              }
            />
          )}

          <div className="flex flex-col gap-4">
            <div className="rounded-2xl border border-forest/12 bg-parchment/90 p-5">
              <div className="grid grid-cols-2 gap-4">
                <Metric label="On-chain obligations" value={String(obligations.length)} />
                <Metric label="Active" value={String(active.length)} accent="forest" />
                <Metric label="Participants" value={String(participants.length)} />
                <Metric
                  label="Pending for you"
                  value={String(pendingForMe.length)}
                  accent="gold"
                />
              </div>
              <button
                type="button"
                disabled={!active.length || busy}
                onClick={onFold}
                className="fold-pulse mt-6 w-full rounded-md bg-forest px-6 py-4 font-display text-xl font-bold tracking-[0.3em] text-cream disabled:opacity-40"
              >
                FOLD
              </button>
              <p className="mt-3 text-xs text-muted">
                Runs the FXFold solver on active Arc obligations, then lets you propose an on-chain
                clearing round.
              </p>
            </div>

            {pendingForMe.length > 0 && (
              <div className="rounded-2xl border border-gold/30 bg-gold/10 p-5">
                <div className="font-display text-lg font-semibold text-gold-deep">
                  Awaiting your acceptance
                </div>
                <ul className="mt-3 space-y-2">
                  {pendingForMe.map((o) => (
                    <li
                      key={o.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-forest/10 bg-parchment px-3 py-2 text-sm"
                    >
                      <span>
                        #{o.onChainId} · {o.amount.toLocaleString()} {o.invoiceCurrency} →{" "}
                        {o.settlementCurrency}
                      </span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void onAccept(o.onChainId)}
                        className="rounded-md bg-forest px-3 py-1 text-cream"
                      >
                        Accept
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <ContractsCard />
          </div>
        </div>
      )}

      {mode === "clearing" && (
        <ClearingPanel
          result={result}
          phase={phase}
          roundId={roundId}
          busy={busy || !isConnected}
          onPropose={() => void onProposeRound()}
          onApprove={() => void onApproveRound()}
          onSettle={() => void onDepositAndSettle()}
          address={address}
          participants={participants}
        />
      )}

      {obligations.length > 0 && mode === "network" && (
        <ObligationTable obligations={obligations} />
      )}
    </div>
  );
}

function WalletBar(props: {
  isConnected: boolean;
  address?: Address;
  connecting: boolean;
  wrongChain: boolean;
  canConnect: boolean;
  onConnect: () => void;
  onDisconnect: () => void;
  onSwitch: () => void;
}) {
  if (!props.isConnected) {
    return (
      <button
        type="button"
        disabled={props.connecting || !props.canConnect}
        onClick={props.onConnect}
        className="rounded-md bg-forest px-4 py-2.5 text-sm font-semibold text-cream"
      >
        {props.connecting ? "Connecting…" : "Connect wallet"}
      </button>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      {props.wrongChain && (
        <button
          type="button"
          onClick={props.onSwitch}
          className="rounded-md bg-gold px-3 py-2 text-sm font-semibold text-charcoal"
        >
          Switch to Arc Testnet
        </button>
      )}
      <span className="rounded-md border border-forest/15 bg-parchment px-3 py-2 font-mono text-xs text-forest">
        {shortAddr(props.address!)}
      </span>
      <button
        type="button"
        onClick={props.onDisconnect}
        className="rounded-md border border-forest/15 px-3 py-2 text-xs text-muted"
      >
        Disconnect
      </button>
    </div>
  );
}

function CreateInvoice({
  address,
  busy,
  onSubmit,
}: {
  address?: Address;
  busy: boolean;
  onSubmit: (form: {
    invoiceLabel: string;
    counterparty: string;
    amount: number;
    invoiceCurrency: "AED" | "USD" | "EUR";
    settlementCurrency: "USDC" | "EURC";
    iAmDebtor: boolean;
    dueDays: number;
  }) => Promise<void>;
}) {
  const [invoiceLabel, setInvoiceLabel] = useState(`INV-${Date.now()}`);
  const [counterparty, setCounterparty] = useState("");
  const [amount, setAmount] = useState("1000");
  const [invoiceCurrency, setInvoiceCurrency] = useState<"AED" | "USD" | "EUR">("USD");
  const [settlementCurrency, setSettlementCurrency] = useState<"USDC" | "EURC">("USDC");
  const [iAmDebtor, setIAmDebtor] = useState(true);
  const [dueDays, setDueDays] = useState(30);

  return (
    <form
      className="max-w-xl rounded-2xl border border-forest/12 bg-parchment p-6"
      onSubmit={(e) => {
        e.preventDefault();
        void onSubmit({
          invoiceLabel,
          counterparty,
          amount: Number(amount),
          invoiceCurrency,
          settlementCurrency,
          iAmDebtor,
          dueDays,
        });
      }}
    >
      <h2 className="font-display text-xl font-semibold text-forest">Create obligation</h2>
      <p className="mt-1 text-sm text-muted">
        Both parties must accept on-chain. You are connected as{" "}
        {address ? shortAddr(address) : "—"}.
      </p>
      <div className="mt-4 grid gap-3">
        <label className="text-sm">
          Invoice ID
          <input
            className="mt-1 w-full rounded-md border border-forest/15 bg-cream px-3 py-2"
            value={invoiceLabel}
            onChange={(e) => setInvoiceLabel(e.target.value)}
            required
          />
        </label>
        <label className="text-sm">
          Counterparty address
          <input
            className="mt-1 w-full rounded-md border border-forest/15 bg-cream px-3 py-2 font-mono text-xs"
            value={counterparty}
            onChange={(e) => setCounterparty(e.target.value)}
            placeholder="0x…"
            required
          />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm">
            Amount
            <input
              type="number"
              min="0.01"
              step="0.01"
              className="mt-1 w-full rounded-md border border-forest/15 bg-cream px-3 py-2"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
          </label>
          <label className="text-sm">
            Due (days)
            <input
              type="number"
              min="1"
              className="mt-1 w-full rounded-md border border-forest/15 bg-cream px-3 py-2"
              value={dueDays}
              onChange={(e) => setDueDays(Number(e.target.value))}
            />
          </label>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm">
            Invoice currency
            <select
              className="mt-1 w-full rounded-md border border-forest/15 bg-cream px-3 py-2"
              value={invoiceCurrency}
              onChange={(e) => setInvoiceCurrency(e.target.value as "AED" | "USD" | "EUR")}
            >
              <option value="AED">AED</option>
              <option value="USD">USD</option>
              <option value="EUR">EUR</option>
            </select>
          </label>
          <label className="text-sm">
            Settlement asset
            <select
              className="mt-1 w-full rounded-md border border-forest/15 bg-cream px-3 py-2"
              value={settlementCurrency}
              onChange={(e) => setSettlementCurrency(e.target.value as "USDC" | "EURC")}
            >
              <option value="USDC">USDC</option>
              <option value="EURC">EURC</option>
            </select>
          </label>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={iAmDebtor} onChange={(e) => setIAmDebtor(e.target.checked)} />
          I am the debtor (I owe the counterparty)
        </label>
      </div>
      <button
        type="submit"
        disabled={busy}
        className="mt-5 w-full rounded-md bg-forest px-4 py-3 font-semibold text-cream disabled:opacity-40"
      >
        Propose on Arc
      </button>
    </form>
  );
}

function ClearingPanel({
  result,
  phase,
  roundId,
  busy,
  onPropose,
  onApprove,
  onSettle,
  address,
  participants,
}: {
  result: SolverResult | null;
  phase: string;
  roundId: number | null;
  busy: boolean;
  onPropose: () => void;
  onApprove: () => void;
  onSettle: () => void;
  address?: Address;
  participants: Participant[];
}) {
  if (!result) {
    return (
      <div className="rounded-2xl border border-forest/12 bg-parchment p-6 text-muted">
        Run <span className="text-forest">FOLD</span> on the Network tab first.
      </div>
    );
  }
  const m = result.metrics;
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="rounded-2xl border border-forest/12 bg-parchment p-6">
        <div className="grid grid-cols-2 gap-4">
          <Metric label="External liquidity" value={compactUsd(m.externalLiquidityUsd)} accent="forest" large />
          <Metric label="External FX" value={compactUsd(m.externalFxUsd)} accent="gold" large />
          <Metric label="Liquidity compression" value={formatPct(m.liquidityCompression)} />
          <Metric label="FX compression" value={formatPct(m.fxCompression)} accent="gold" />
        </div>
        <div className="mt-5 rounded-xl border border-forest/20 bg-forest/5 px-4 py-4">
          <div className="text-[11px] uppercase tracking-[0.18em] text-forest">Trade multiplier</div>
          <div className="metric-value font-display text-5xl font-bold text-forest">
            {formatMultiplier(m.tradeMultiplier)}
          </div>
          <div className="mt-1 text-sm text-muted">
            {formatUsd(m.grossTradeUsd, 0)} cleared / {formatUsd(m.externalLiquidityUsd, 0)} liquidity
          </div>
        </div>
      </div>
      <div className="rounded-2xl border border-forest/12 bg-parchment p-6">
        <h3 className="font-display text-xl font-semibold text-forest">On-chain settlement</h3>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-muted">
          <li>Propose clearing round (solver output)</li>
          <li>Each participant approves</li>
          <li>Net USDC payers deposit native USDC; EURC payers approve → settle</li>
        </ol>
        {roundId != null && (
          <p className="mt-3 text-sm text-forest">Clearing round #{roundId}</p>
        )}
        <div className="mt-5 flex flex-col gap-2">
          {phase === "folded" && (
            <button
              type="button"
              disabled={busy}
              onClick={onPropose}
              className="rounded-md bg-forest px-4 py-3 font-semibold text-cream disabled:opacity-40"
            >
              Propose clearing round
            </button>
          )}
          {(phase === "settle" || roundId != null) && phase !== "done" && (
            <>
              <button
                type="button"
                disabled={busy || roundId == null}
                onClick={onApprove}
                className="rounded-md border border-forest/30 bg-forest/10 px-4 py-3 font-semibold text-forest disabled:opacity-40"
              >
                Approve round {address ? `as ${shortAddr(address)}` : ""}
              </button>
              <button
                type="button"
                disabled={busy || roundId == null}
                onClick={onSettle}
                className="rounded-md bg-gold px-4 py-3 font-semibold text-charcoal disabled:opacity-40"
              >
                Deposit USDC & SETTLE
              </button>
            </>
          )}
          {phase === "done" && (
            <div className="rounded-lg border border-forest/20 bg-forest/5 px-4 py-4 text-center">
              <div className="font-display text-3xl font-bold text-forest">
                {compactUsd(m.externalLiquidityUsd)} MOVED
              </div>
              <div className="mt-1 text-charcoal">{compactUsd(m.grossTradeUsd)} trade cleared</div>
            </div>
          )}
        </div>
        <div className="mt-4 text-xs text-muted">
          Participants: {participants.map((p) => shortAddr(p.address)).join(", ")}
        </div>
      </div>
    </div>
  );
}

function ObligationTable({ obligations }: { obligations: ChainObligation[] }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-forest/12 bg-parchment">
      <table className="min-w-full text-left text-sm">
        <thead className="border-b border-forest/10 text-xs uppercase tracking-wider text-muted">
          <tr>
            <th className="px-4 py-3">ID</th>
            <th className="px-4 py-3">Debtor</th>
            <th className="px-4 py-3">Creditor</th>
            <th className="px-4 py-3">Amount</th>
            <th className="px-4 py-3">Settle</th>
            <th className="px-4 py-3">Status</th>
          </tr>
        </thead>
        <tbody>
          {obligations.map((o) => (
            <tr key={o.id} className="border-b border-forest/5">
              <td className="px-4 py-2 font-mono text-xs">#{o.onChainId}</td>
              <td className="px-4 py-2 font-mono text-xs">{shortAddr(o.debtor)}</td>
              <td className="px-4 py-2 font-mono text-xs">{shortAddr(o.creditor)}</td>
              <td className="px-4 py-2">
                {o.amount.toLocaleString()} {o.invoiceCurrency}
              </td>
              <td className="px-4 py-2">{o.settlementCurrency}</td>
              <td className="px-4 py-2 capitalize text-forest">{o.status}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ContractsCard() {
  return (
    <div className="rounded-xl border border-forest/10 bg-cream-deep/50 px-4 py-3 text-xs text-muted">
      <div className="mb-1 uppercase tracking-[0.16em]">Arc Testnet · live</div>
      <div className="space-y-1 font-mono">
        <div>
          Registry{" "}
          <a className="text-forest underline" href={explorerAddress(DEPLOYED.obligationRegistry)} target="_blank" rel="noreferrer">
            {shortAddr(DEPLOYED.obligationRegistry)}
          </a>
        </div>
        <div>
          Clearing{" "}
          <a className="text-forest underline" href={explorerAddress(DEPLOYED.clearingRound)} target="_blank" rel="noreferrer">
            {shortAddr(DEPLOYED.clearingRound)}
          </a>
        </div>
        <div>
          Settlement{" "}
          <a className="text-forest underline" href={explorerAddress(DEPLOYED.atomicSettlement)} target="_blank" rel="noreferrer">
            {shortAddr(DEPLOYED.atomicSettlement)}
          </a>
        </div>
      </div>
    </div>
  );
}
