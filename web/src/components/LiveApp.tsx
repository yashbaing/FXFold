"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  useAccount,
  useConnect,
  useDisconnect,
  useSwitchChain,
  useWriteContract,
  useWaitForTransactionReceipt,
  usePublicClient,
} from "wagmi";
import { isAddress, maxUint256, type Address, type Hex } from "viem";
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
import { CIRCLE_FAUCET_URL, loadWalletBalances, type WalletBalances } from "@/lib/arc/balances";
import {
  invoiceIdFromLabel,
  toBytes32String,
  toMinorUnits,
  toOnChainSigned,
} from "@/lib/arc/encoding";
import { loadChainObligations, type ChainObligation } from "@/lib/arc/loadObligations";
import { loadRoundSnapshot, type RoundSnapshot } from "@/lib/arc/loadRound";
import { compactUsd, formatMultiplier, formatPct, formatUsd } from "@/lib/format";
import { runFxFold } from "@/lib/solver/fold";
import type { Participant, SolverResult } from "@/lib/solver/types";
import { Metric } from "./Metric";
import { TradeGraph } from "./TradeGraph";

type Step = "fund" | "invoices" | "fold" | "settle";
type TxItem = { label: string; hash: Hex; at: number };

const STEPS: { id: Step; label: string; hint: string }[] = [
  { id: "fund", label: "1 · Fund", hint: "Connect wallet & get testnet USDC/EURC" },
  { id: "invoices", label: "2 · Invoices", hint: "Create & accept your own obligations" },
  { id: "fold", label: "3 · Fold", hint: "Compress selected invoices with the solver" },
  { id: "settle", label: "4 · Settle", hint: "Approve, deposit, settle on Arc" },
];

export function LiveApp() {
  const searchParams = useSearchParams();
  const { address, isConnected, chainId } = useAccount();
  const { connect, connectors, isPending: connecting } = useConnect();
  const injectedConnector = connectors.find((c) => c.type === "injected") ?? connectors[0];
  const { disconnect } = useDisconnect();
  const { switchChainAsync } = useSwitchChain();
  const publicClient = usePublicClient({ chainId: arcTestnet.id });
  const { writeContractAsync } = useWriteContract();

  const [step, setStep] = useState<Step>("fund");
  const [obligations, setObligations] = useState<ChainObligation[]>([]);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [balances, setBalances] = useState<WalletBalances | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [txLog, setTxLog] = useState<TxItem[]>([]);
  const [pendingHash, setPendingHash] = useState<Hex | null>(null);
  const [result, setResult] = useState<SolverResult | null>(null);
  const [roundId, setRoundId] = useState<number | null>(null);
  const [roundSnap, setRoundSnap] = useState<RoundSnapshot | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [approvals, setApprovals] = useState<Record<string, boolean>>({});
  const [fullyApproved, setFullyApproved] = useState(false);
  const [myUsdcDeposit, setMyUsdcDeposit] = useState(0);
  const [filterMine, setFilterMine] = useState(false);
  const [inviteText, setInviteText] = useState<string | null>(null);
  const [bootedFromUrl, setBootedFromUrl] = useState(false);

  const { isLoading: txPending, isSuccess: txSuccess } = useWaitForTransactionReceipt({
    hash: pendingHash ?? undefined,
    chainId: arcTestnet.id,
  });

  const wrongChain = isConnected && chainId !== arcTestnet.id;
  const me = address?.toLowerCase() ?? "";

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await loadChainObligations();
      setObligations(data.obligations);
      setParticipants(data.participants);
      if (address) {
        setBalances(await loadWalletBalances(address));
      } else {
        setBalances(null);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load chain state");
    } finally {
      setLoading(false);
    }
  }, [address]);

  useEffect(() => {
    void refresh();
  }, [refresh, txSuccess]);

  useEffect(() => {
    if (bootedFromUrl) return;
    const stepParam = searchParams.get("step") as Step | null;
    const roundParam = searchParams.get("round");
    const validStep = STEPS.some((s) => s.id === stepParam);

    async function boot() {
      if (roundParam && Number(roundParam) > 0) {
        const snap = await loadRoundSnapshot(Number(roundParam));
        if (snap) {
          setRoundId(snap.roundId);
          setRoundSnap(snap);
          setApprovals(snap.approvals);
          setFullyApproved(snap.fullyApproved);
          setStep("settle");
          setBootedFromUrl(true);
          return;
        }
      }
      if (validStep && stepParam) {
        setStep(stepParam);
        setBootedFromUrl(true);
      }
    }
    void boot();
  }, [searchParams, bootedFromUrl]);

  useEffect(() => {
    if (!isConnected) {
      if (!bootedFromUrl) setStep("fund");
      return;
    }
    if (step === "fund" && !bootedFromUrl) setStep("invoices");
  }, [isConnected]); // eslint-disable-line react-hooks/exhaustive-deps

  const mine = useMemo(() => {
    if (!me) return [];
    return obligations.filter(
      (o) => o.debtor.toLowerCase() === me || o.creditor.toLowerCase() === me,
    );
  }, [obligations, me]);

  const active = useMemo(
    () => obligations.filter((o) => o.status === "accepted" || o.status === "included"),
    [obligations],
  );

  const foldable = useMemo(() => {
    const base = filterMine && me
      ? active.filter((o) => o.debtor.toLowerCase() === me || o.creditor.toLowerCase() === me)
      : active;
    return base;
  }, [active, filterMine, me]);

  const pendingForMe = useMemo(() => {
    if (!me) return [];
    return obligations.filter(
      (o) =>
        o.status === "proposed" &&
        ((o.debtor.toLowerCase() === me && !o.debtorAccepted) ||
          (o.creditor.toLowerCase() === me && !o.creditorAccepted)),
    );
  }, [obligations, me]);

  const myPosition = useMemo(() => {
    if (me && result) {
      const fromSolver = result.netPositions.find((p) => {
        const part = participants.find((x) => x.id === p.participantId);
        return p.participantId === me || part?.address.toLowerCase() === me;
      });
      if (fromSolver) return fromSolver;
    }
    if (me && roundSnap) {
      const pos = roundSnap.positions.find((p) => p.participant.toLowerCase() === me);
      if (pos) return { participantId: me, usdc: pos.usdc, eurc: pos.eurc };
    }
    return null;
  }, [result, me, participants, roundSnap]);

  const refreshRoundState = useCallback(async () => {
    if (!roundId) return;
    const snap = await loadRoundSnapshot(roundId);
    if (!snap) return;
    setRoundSnap(snap);
    setApprovals(snap.approvals);
    setFullyApproved(snap.fullyApproved);
    if (address) {
      setMyUsdcDeposit(snap.usdcDeposits[address.toLowerCase()] ?? 0);
    }
  }, [roundId, address]);

  useEffect(() => {
    void refreshRoundState();
    if (!roundId) return;
    const id = setInterval(() => void refreshRoundState(), 8000);
    return () => clearInterval(id);
  }, [refreshRoundState, roundId, txSuccess]);

  async function ensureArc() {
    if (wrongChain) await switchChainAsync({ chainId: arcTestnet.id });
  }

  async function runTx(label: string, fn: () => Promise<Hex>) {
    setBusy(true);
    setError(null);
    try {
      await ensureArc();
      const hash = await fn();
      setPendingHash(hash);
      setTxLog((prev) => [{ label, hash, at: Date.now() }, ...prev].slice(0, 8));
      return hash;
    } catch (e) {
      const msg = e instanceof Error ? e.message : `${label} failed`;
      setError(`${label}: ${msg}`);
      throw e;
    } finally {
      setBusy(false);
    }
  }

  async function onAccept(id: number) {
    await runTx("Accept obligation", () =>
      writeContractAsync({
        address: DEPLOYED.obligationRegistry,
        abi: obligationRegistryAbi,
        functionName: "acceptObligation",
        args: [BigInt(id)],
        chainId: arcTestnet.id,
      }),
    );
  }

  function toggleSelect(onChainId: number) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(onChainId)) next.delete(onChainId);
      else next.add(onChainId);
      return next;
    });
  }

  function selectAllFoldable() {
    setSelectedIds(new Set(foldable.map((o) => o.onChainId)));
  }

  function onFold() {
    const chosen = foldable.filter((o) => selectedIds.has(o.onChainId));
    const set = chosen.length ? chosen : foldable;
    if (!set.length) {
      setError("Select at least one accepted obligation to fold");
      return;
    }
    const partIds = new Set<string>();
    for (const o of set) {
      partIds.add(o.debtorId);
      partIds.add(o.creditorId);
    }
    const parts = participants.filter((p) => partIds.has(p.id));
    const solved = runFxFold(set, parts);
    setResult(solved);
    setStep("settle");
  }

  async function onProposeRound() {
    if (!result || !publicClient) return;
    const chosen = foldable.filter((o) => selectedIds.has(o.onChainId));
    const set = chosen.length ? chosen : foldable;
    const obligationIds = set.map((o) => BigInt(o.onChainId));
    const partIds = new Set<string>();
    for (const o of set) {
      partIds.add(o.debtorId);
      partIds.add(o.creditorId);
    }
    const parts = participants.filter((p) => partIds.has(p.id));
    const participantAddrs = parts.map((p) => p.address as Address);

    const positions = result.netPositions
      .filter((p) => partIds.has(p.participantId))
      .map((p) => {
        const part = parts.find((x) => x.id === p.participantId)!;
        return {
          participant: part.address as Address,
          usdc: toOnChainSigned(p.usdc),
          eurc: toOnChainSigned(p.eurc),
        };
      });

    const legs = result.externalFxLegs.map((leg) => {
      const sellerId =
        leg.sellCurrency === "USDC"
          ? result.netPositions.find((p) => p.usdc < 0)?.participantId
          : result.netPositions.find((p) => p.eurc < 0)?.participantId;
      const seller =
        (parts.find((p) => p.id === sellerId)?.address as Address | undefined) ??
        participantAddrs[0];
      return {
        seller,
        buyer: DEPLOYED.stableFxAdapter,
        sellCurrency: toBytes32String(leg.sellCurrency),
        buyCurrency: toBytes32String(leg.buyCurrency),
        sellAmount: toMinorUnits(leg.sellAmount),
        buyAmount: toMinorUnits(leg.buyAmount),
        externalLeg: true,
      };
    });

    const depositors: Address[] = [];
    const usdcDeposits: bigint[] = [];
    const eurcDeposits: bigint[] = [];
    for (const p of result.netPositions) {
      if (!partIds.has(p.participantId)) continue;
      const part = parts.find((x) => x.id === p.participantId)!;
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
      const id = Number(nextBefore);
      setRoundId(id);
      if (typeof window !== "undefined") {
        const url = new URL(window.location.href);
        url.searchParams.set("step", "settle");
        url.searchParams.set("round", String(id));
        window.history.replaceState({}, "", url.toString());
      }
      return hash;
    });
    await refreshRoundState();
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
    await refreshRoundState();
  }

  async function onDepositUsdc() {
    if (!roundId || !myPosition || myPosition.usdc >= -1e-9) {
      setError("You do not owe USDC in this round");
      return;
    }
    const amount6 = toMinorUnits(-myPosition.usdc);
    const value18 = amount6 * BigInt(10) ** BigInt(12);
    if (balances && balances.usdc + 1e-9 < -myPosition.usdc) {
      setError(
        `Need ${(-myPosition.usdc).toFixed(2)} USDC — you have ${balances.usdc.toFixed(2)}. Fund via Circle faucet.`,
      );
      return;
    }
    await runTx(`Deposit ${(-myPosition.usdc).toFixed(2)} USDC`, () =>
      writeContractAsync({
        address: DEPLOYED.atomicSettlement,
        abi: atomicSettlementAbi,
        functionName: "depositUsdc",
        args: [BigInt(roundId), amount6],
        value: value18,
        chainId: arcTestnet.id,
      }),
    );
    await refreshRoundState();
    if (address) setBalances(await loadWalletBalances(address));
  }

  async function onApproveEurc() {
    if (!myPosition || myPosition.eurc >= -1e-9) {
      setError("You do not owe EURC in this round");
      return;
    }
    if (balances && balances.eurc + 1e-9 < -myPosition.eurc) {
      setError(
        `Need ${(-myPosition.eurc).toFixed(2)} EURC — you have ${balances.eurc.toFixed(2)}. Fund via Circle faucet.`,
      );
      return;
    }
    await runTx(`Approve ${(-myPosition.eurc).toFixed(2)} EURC`, () =>
      writeContractAsync({
        address: ARC_TOKENS.EURC,
        abi: erc20Abi,
        functionName: "approve",
        args: [DEPLOYED.atomicSettlement, maxUint256],
        chainId: arcTestnet.id,
      }),
    );
  }

  async function onSettle() {
    if (!roundId || !publicClient) return;
    if (!fullyApproved) {
      setError("Round not fully approved — every participant must approve");
      return;
    }
    if (myPosition && myPosition.usdc < -1e-9 && myUsdcDeposit + 1e-9 < -myPosition.usdc) {
      setError(
        `Deposit ${(-myPosition.usdc).toFixed(2)} USDC first (credited ${myUsdcDeposit.toFixed(2)})`,
      );
      return;
    }
    await runTx("Settle round", () =>
      writeContractAsync({
        address: DEPLOYED.atomicSettlement,
        abi: atomicSettlementAbi,
        functionName: "settleRound",
        args: [BigInt(roundId)],
        chainId: arcTestnet.id,
        gas: BigInt(2_000_000),
      }),
    );
    await refresh();
  }

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-5 pb-16 pt-2 md:px-10">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="font-display text-3xl font-semibold tracking-tight text-forest md:text-4xl">
            Live clearing
          </div>
          <p className="mt-1 max-w-xl text-sm text-muted md:text-base">
            Your wallets. Your invoice amounts. Real Arc Testnet settlement — not a seeded demo.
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
      </header>

      <nav className="grid gap-2 sm:grid-cols-4">
        {STEPS.map((s) => {
          const activeStep = step === s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setStep(s.id)}
              className={`rounded-lg border px-3 py-3 text-left transition ${
                activeStep
                  ? "border-forest bg-forest text-cream"
                  : "border-forest/12 bg-parchment text-muted hover:border-forest/30 hover:text-forest"
              }`}
            >
              <div className="font-display text-sm font-semibold">{s.label}</div>
              <div className={`mt-0.5 text-[11px] leading-snug ${activeStep ? "text-cream/80" : ""}`}>
                {s.hint}
              </div>
            </button>
          );
        })}
      </nav>

      {isConnected && (
        <BalanceStrip
          balances={balances}
          address={address}
          onRefresh={() => void refresh()}
        />
      )}

      {error && (
        <div className="rounded-lg border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">
          {error}
          <button
            type="button"
            className="ml-3 underline"
            onClick={() => setError(null)}
          >
            Dismiss
          </button>
        </div>
      )}

      {(pendingHash || txPending) && (
        <div className="rounded-lg border border-forest/15 bg-parchment px-4 py-3 text-sm text-muted">
          {txPending ? "Confirming on Arc…" : "Transaction confirmed."}{" "}
          {pendingHash && (
            <a href={explorerTx(pendingHash)} target="_blank" rel="noreferrer" className="text-forest underline">
              View on Arcscan
            </a>
          )}
        </div>
      )}

      {txLog.length > 0 && (
        <div className="rounded-lg border border-forest/10 bg-cream-deep/40 px-4 py-3">
          <div className="text-[11px] uppercase tracking-[0.16em] text-muted">Recent txs</div>
          <ul className="mt-2 space-y-1 text-xs">
            {txLog.map((t) => (
              <li key={t.hash} className="flex flex-wrap items-center gap-2">
                <span className="text-charcoal">{t.label}</span>
                <a
                  href={explorerTx(t.hash)}
                  target="_blank"
                  rel="noreferrer"
                  className="font-mono text-forest underline"
                >
                  {shortAddr(t.hash)}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}

      {step === "fund" && (
        <FundStep
          isConnected={isConnected}
          connecting={connecting}
          canConnect={Boolean(injectedConnector)}
          onConnect={() =>
            injectedConnector && connect({ connector: injectedConnector, chainId: arcTestnet.id })
          }
          balances={balances}
          onContinue={() => setStep("invoices")}
        />
      )}

      {inviteText && (
        <div className="rounded-lg border border-forest/20 bg-forest/5 px-4 py-3 text-sm">
          <div className="font-semibold text-forest">Share with counterparty</div>
          <pre className="mt-2 whitespace-pre-wrap font-mono text-xs text-charcoal">{inviteText}</pre>
          <button
            type="button"
            className="mt-2 rounded-md bg-forest px-3 py-1.5 text-xs font-semibold text-cream"
            onClick={() => void navigator.clipboard.writeText(inviteText)}
          >
            Copy invite
          </button>
        </div>
      )}

      {step === "invoices" && (
        <InvoicesStep
          address={address}
          isConnected={isConnected}
          wrongChain={wrongChain}
          busy={busy || loading}
          obligations={filterMine ? mine : obligations}
          pendingForMe={pendingForMe}
          filterMine={filterMine}
          onFilterMine={setFilterMine}
          onAccept={(id) => void onAccept(id)}
          onCreated={() => void refresh()}
          runPropose={async (form) => {
            if (!address) return;
            if (!isAddress(form.counterparty)) {
              setError("Counterparty must be a valid 0x address");
              return;
            }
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
            const origin = typeof window !== "undefined" ? window.location.origin : "";
            setInviteText(
              [
                `FXFold obligation on Arc Testnet`,
                `Amount: ${form.amount} ${form.invoiceCurrency} → ${form.settlementCurrency}`,
                `Counterparty: connect wallet and open ${origin}/app?step=invoices`,
                `Accept the pending invoice, then both parties Fold → Settle.`,
                `Registry: ${DEPLOYED.obligationRegistry}`,
              ].join("\n"),
            );
          }}
          onGoFold={() => {
            selectAllFoldable();
            setStep("fold");
          }}
        />
      )}

      {step === "fold" && (
        <FoldStep
          loading={loading}
          foldable={foldable}
          participants={participants}
          selectedIds={selectedIds}
          filterMine={filterMine}
          onFilterMine={setFilterMine}
          onToggle={toggleSelect}
          onSelectAll={selectAllFoldable}
          onFold={onFold}
          busy={busy}
          result={result}
          onGoSettle={() => setStep("settle")}
        />
      )}

      {step === "settle" && (
        <SettleStep
          result={result}
          roundSnap={roundSnap}
          roundId={roundId}
          busy={busy || !isConnected}
          address={address}
          participants={participants}
          myPosition={myPosition}
          myUsdcDeposit={myUsdcDeposit}
          approvals={approvals}
          fullyApproved={fullyApproved}
          balances={balances}
          onPropose={() => void onProposeRound()}
          onApprove={() => void onApproveRound()}
          onDepositUsdc={() => void onDepositUsdc()}
          onApproveEurc={() => void onApproveEurc()}
          onSettle={() => void onSettle()}
          onBackFold={() => setStep("fold")}
          onLoadRound={async (id) => {
            const snap = await loadRoundSnapshot(id);
            if (!snap) {
              setError(`Round #${id} not found on Arc`);
              return;
            }
            setRoundId(id);
            setRoundSnap(snap);
            setApprovals(snap.approvals);
            setFullyApproved(snap.fullyApproved);
            if (typeof window !== "undefined") {
              const url = new URL(window.location.href);
              url.searchParams.set("step", "settle");
              url.searchParams.set("round", String(id));
              window.history.replaceState({}, "", url.toString());
            }
          }}
        />
      )}

      <ContractsCard />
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
        className="rounded-md bg-forest px-4 py-2.5 text-sm font-semibold text-cream disabled:opacity-40"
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
      <a
        href={explorerAddress(props.address!)}
        target="_blank"
        rel="noreferrer"
        className="rounded-md border border-forest/15 bg-parchment px-3 py-2 font-mono text-xs text-forest"
      >
        {shortAddr(props.address!)}
      </a>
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

function BalanceStrip({
  balances,
  address,
  onRefresh,
}: {
  balances: WalletBalances | null;
  address?: Address;
  onRefresh: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border border-forest/12 bg-parchment px-4 py-3">
      <div className="text-[11px] uppercase tracking-[0.16em] text-muted">Arc balances</div>
      <div className="font-display text-lg font-semibold text-forest">
        {balances ? balances.usdc.toLocaleString(undefined, { maximumFractionDigits: 2 }) : "—"}{" "}
        <span className="text-sm font-medium text-muted">USDC</span>
      </div>
      <div className="font-display text-lg font-semibold text-gold-deep">
        {balances ? balances.eurc.toLocaleString(undefined, { maximumFractionDigits: 2 }) : "—"}{" "}
        <span className="text-sm font-medium text-muted">EURC</span>
      </div>
      <a
        href={CIRCLE_FAUCET_URL}
        target="_blank"
        rel="noreferrer"
        className="rounded-md bg-forest/10 px-3 py-1.5 text-xs font-semibold text-forest"
      >
        Circle faucet
      </a>
      {address && (
        <button
          type="button"
          onClick={() => void navigator.clipboard.writeText(address)}
          className="rounded-md border border-forest/15 px-3 py-1.5 text-xs text-muted"
        >
          Copy address
        </button>
      )}
      <button type="button" onClick={onRefresh} className="ml-auto text-xs text-muted underline">
        Refresh
      </button>
    </div>
  );
}

function FundStep({
  isConnected,
  connecting,
  canConnect,
  onConnect,
  balances,
  onContinue,
}: {
  isConnected: boolean;
  connecting: boolean;
  canConnect: boolean;
  onConnect: () => void;
  balances: WalletBalances | null;
  onContinue: () => void;
}) {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="rounded-2xl border border-forest/12 bg-parchment p-6">
        <h2 className="font-display text-xl font-semibold text-forest">Connect & fund</h2>
        <ol className="mt-4 list-decimal space-y-3 pl-5 text-sm text-muted">
          <li>Connect MetaMask (or any injected wallet) on Arc Testnet (chain 5042002).</li>
          <li>
            Get test USDC &amp; EURC from the{" "}
            <a href={CIRCLE_FAUCET_URL} target="_blank" rel="noreferrer" className="text-forest underline">
              Circle faucet
            </a>
            .
          </li>
          <li>Continue to create invoices with your own amounts and counterparties.</li>
        </ol>
        <div className="mt-6 flex flex-wrap gap-2">
          {!isConnected ? (
            <button
              type="button"
              disabled={connecting || !canConnect}
              onClick={onConnect}
              className="rounded-md bg-forest px-5 py-3 font-semibold text-cream disabled:opacity-40"
            >
              {connecting ? "Connecting…" : "Connect wallet"}
            </button>
          ) : (
            <button
              type="button"
              onClick={onContinue}
              className="rounded-md bg-forest px-5 py-3 font-semibold text-cream"
            >
              Continue to invoices
            </button>
          )}
          <a
            href={CIRCLE_FAUCET_URL}
            target="_blank"
            rel="noreferrer"
            className="rounded-md border border-forest/20 px-5 py-3 text-sm font-medium text-forest"
          >
            Open faucet
          </a>
        </div>
      </div>
      <div className="rounded-2xl border border-forest/12 bg-cream-deep/50 p-6">
        <h3 className="font-display text-lg font-semibold text-charcoal">Why this is real</h3>
        <ul className="mt-3 space-y-2 text-sm text-muted">
          <li>Obligations are written to ObligationRegistry on Arc.</li>
          <li>You enter the amount, currency, and counterparty address.</li>
          <li>Settlement moves native USDC / EURC between wallets.</li>
          <li>Pitch walkthrough stays at /demo — this path uses your values.</li>
        </ul>
        {isConnected && balances && (
          <p className="mt-4 text-sm text-forest">
            Wallet funded: {balances.usdc.toFixed(2)} USDC · {balances.eurc.toFixed(2)} EURC
          </p>
        )}
      </div>
    </div>
  );
}

function InvoicesStep({
  address,
  isConnected,
  wrongChain,
  busy,
  obligations,
  pendingForMe,
  filterMine,
  onFilterMine,
  onAccept,
  runPropose,
  onCreated,
  onGoFold,
}: {
  address?: Address;
  isConnected: boolean;
  wrongChain: boolean;
  busy: boolean;
  obligations: ChainObligation[];
  pendingForMe: ChainObligation[];
  filterMine: boolean;
  onFilterMine: (v: boolean) => void;
  onAccept: (id: number) => void;
  runPropose: (form: {
    invoiceLabel: string;
    counterparty: string;
    amount: number;
    invoiceCurrency: "AED" | "USD" | "EUR";
    settlementCurrency: "USDC" | "EURC";
    iAmDebtor: boolean;
    dueDays: number;
  }) => Promise<void>;
  onCreated: () => void;
  onGoFold: () => void;
}) {
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.1fr]">
      <CreateInvoice
        address={address}
        busy={busy || !isConnected || wrongChain}
        onSubmit={async (form) => {
          await runPropose(form);
          onCreated();
        }}
      />
      <div className="flex flex-col gap-4">
        {pendingForMe.length > 0 && (
          <div className="rounded-2xl border border-gold/30 bg-gold/10 p-5">
            <div className="font-display text-lg font-semibold text-gold-deep">
              Awaiting your acceptance
            </div>
            <ul className="mt-3 space-y-2">
              {pendingForMe.map((o) => (
                <li
                  key={o.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-forest/10 bg-parchment px-3 py-2 text-sm"
                >
                  <span>
                    #{o.onChainId} · {o.amount.toLocaleString()} {o.invoiceCurrency} →{" "}
                    {o.settlementCurrency}
                    <span className="ml-2 text-xs text-muted">
                      {o.debtor.toLowerCase() === address?.toLowerCase() ? "you owe" : "you receive"}
                    </span>
                  </span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onAccept(o.onChainId)}
                    className="rounded-md bg-forest px-3 py-1 text-cream"
                  >
                    Accept
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="rounded-2xl border border-forest/12 bg-parchment p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-lg font-semibold text-forest">On-chain obligations</h3>
            <label className="flex items-center gap-2 text-xs text-muted">
              <input
                type="checkbox"
                checked={filterMine}
                onChange={(e) => onFilterMine(e.target.checked)}
              />
              Mine only
            </label>
          </div>
          {obligations.length === 0 ? (
            <p className="mt-4 text-sm text-muted">
              No obligations yet. Create one with your amount and a counterparty address — they accept
              from their wallet.
            </p>
          ) : (
            <ObligationTable obligations={obligations} />
          )}
          <button
            type="button"
            onClick={onGoFold}
            className="mt-4 w-full rounded-md bg-forest px-4 py-3 font-semibold text-cream"
          >
            Continue to fold
          </button>
        </div>
      </div>
    </div>
  );
}

function FoldStep({
  loading,
  foldable,
  participants,
  selectedIds,
  filterMine,
  onFilterMine,
  onToggle,
  onSelectAll,
  onFold,
  busy,
  result,
  onGoSettle,
}: {
  loading: boolean;
  foldable: ChainObligation[];
  participants: Participant[];
  selectedIds: Set<number>;
  filterMine: boolean;
  onFilterMine: (v: boolean) => void;
  onToggle: (id: number) => void;
  onSelectAll: () => void;
  onFold: () => void;
  busy: boolean;
  result: SolverResult | null;
  onGoSettle: () => void;
}) {
  const selected = foldable.filter((o) => selectedIds.has(o.onChainId));
  const graphSet = selected.length ? selected : foldable;

  return (
    <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
      {loading ? (
        <div className="flex aspect-[16/11] items-center justify-center rounded-2xl border border-forest/15 bg-parchment text-muted">
          Loading obligations from Arc…
        </div>
      ) : graphSet.length === 0 ? (
        <div className="flex aspect-[16/11] flex-col items-center justify-center gap-3 rounded-2xl border border-forest/15 bg-parchment px-6 text-center">
          <p className="font-display text-xl text-forest">Nothing to fold yet</p>
          <p className="max-w-sm text-sm text-muted">
            Create invoices and have both parties accept them. Then select which ones to compress.
          </p>
        </div>
      ) : (
        <TradeGraph
          participants={participants}
          obligations={graphSet}
          phase={result ? "folded" : "graph"}
          matchedObligationIds={result ? new Set(graphSet.map((o) => o.id)) : undefined}
        />
      )}

      <div className="flex flex-col gap-4">
        <div className="rounded-2xl border border-forest/12 bg-parchment p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-lg font-semibold text-forest">Select invoices</h3>
            <div className="flex gap-3 text-xs">
              <label className="flex items-center gap-1 text-muted">
                <input
                  type="checkbox"
                  checked={filterMine}
                  onChange={(e) => onFilterMine(e.target.checked)}
                />
                Mine
              </label>
              <button type="button" onClick={onSelectAll} className="text-forest underline">
                Select all
              </button>
            </div>
          </div>
          <ul className="mt-3 max-h-64 space-y-2 overflow-y-auto">
            {foldable.map((o) => (
              <li key={o.id}>
                <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-forest/10 px-3 py-2 text-sm hover:bg-cream">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={selectedIds.has(o.onChainId)}
                    onChange={() => onToggle(o.onChainId)}
                  />
                  <span>
                    <span className="font-mono text-xs text-muted">#{o.onChainId}</span>{" "}
                    {o.amount.toLocaleString()} {o.invoiceCurrency} → {o.settlementCurrency}
                    <br />
                    <span className="font-mono text-[11px] text-muted">
                      {shortAddr(o.debtor)} → {shortAddr(o.creditor)}
                    </span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <button
            type="button"
            disabled={!foldable.length || busy}
            onClick={onFold}
            className="fold-pulse mt-5 w-full rounded-md bg-forest px-6 py-4 font-display text-xl font-bold tracking-[0.3em] text-cream disabled:opacity-40"
          >
            FOLD
          </button>
          {result && (
            <button
              type="button"
              onClick={onGoSettle}
              className="mt-2 w-full rounded-md border border-forest/20 px-4 py-2 text-sm font-semibold text-forest"
            >
              Review settlement →
            </button>
          )}
        </div>
        {result && (
          <div className="rounded-2xl border border-forest/12 bg-parchment p-5">
            <div className="grid grid-cols-2 gap-3">
              <Metric label="External liquidity" value={compactUsd(result.metrics.externalLiquidityUsd)} accent="forest" />
              <Metric label="External FX" value={compactUsd(result.metrics.externalFxUsd)} accent="gold" />
              <Metric label="Liq. compression" value={formatPct(result.metrics.liquidityCompression)} />
              <Metric label="Trade multiplier" value={formatMultiplier(result.metrics.tradeMultiplier)} accent="gold" />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function SettleStep({
  result,
  roundSnap,
  roundId,
  busy,
  address,
  participants,
  myPosition,
  myUsdcDeposit,
  approvals,
  fullyApproved,
  balances,
  onPropose,
  onApprove,
  onDepositUsdc,
  onApproveEurc,
  onSettle,
  onBackFold,
  onLoadRound,
}: {
  result: SolverResult | null;
  roundSnap: RoundSnapshot | null;
  roundId: number | null;
  busy: boolean;
  address?: Address;
  participants: Participant[];
  myPosition: { usdc: number; eurc: number } | null;
  myUsdcDeposit: number;
  approvals: Record<string, boolean>;
  fullyApproved: boolean;
  balances: WalletBalances | null;
  onPropose: () => void;
  onApprove: () => void;
  onDepositUsdc: () => void;
  onApproveEurc: () => void;
  onSettle: () => void;
  onBackFold: () => void;
  onLoadRound: (id: number) => Promise<void>;
}) {
  const [roundInput, setRoundInput] = useState(roundId ? String(roundId) : "");

  if (!result && !roundSnap) {
    return (
      <div className="rounded-2xl border border-forest/12 bg-parchment p-6">
        <p className="text-muted">
          Run{" "}
          <button type="button" onClick={onBackFold} className="text-forest underline">
            FOLD
          </button>{" "}
          first, or resume an existing clearing round.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <input
            className="rounded-md border border-forest/15 bg-cream px-3 py-2 font-mono text-sm"
            placeholder="Round id"
            value={roundInput}
            onChange={(e) => setRoundInput(e.target.value)}
          />
          <button
            type="button"
            disabled={busy || !Number(roundInput)}
            onClick={() => void onLoadRound(Number(roundInput))}
            className="rounded-md bg-forest px-4 py-2 text-sm font-semibold text-cream disabled:opacity-40"
          >
            Load round
          </button>
        </div>
      </div>
    );
  }

  const m = result?.metrics;
  const oweUsdc = myPosition && myPosition.usdc < -1e-9 ? -myPosition.usdc : 0;
  const oweEurc = myPosition && myPosition.eurc < -1e-9 ? -myPosition.eurc : 0;
  const recvUsdc = myPosition && myPosition.usdc > 1e-9 ? myPosition.usdc : 0;
  const recvEurc = myPosition && myPosition.eurc > 1e-9 ? myPosition.eurc : 0;
  const usdcReady = oweUsdc === 0 || myUsdcDeposit + 1e-9 >= oweUsdc;

  const approvalRows =
    roundSnap?.participants.map((addr) => ({
      address: addr,
      ok: approvals[addr.toLowerCase()] ?? false,
    })) ??
    result?.netPositions
      .map((p) => {
        const part = participants.find((x) => x.id === p.participantId);
        if (!part) return null;
        return { address: part.address as Address, ok: approvals[part.address.toLowerCase()] ?? false };
      })
      .filter(Boolean) ??
    [];

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="rounded-2xl border border-forest/12 bg-parchment p-6">
        {m ? (
          <>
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
          </>
        ) : (
          <div className="rounded-xl border border-forest/15 bg-cream px-4 py-4 text-sm text-muted">
            Resumed clearing round #{roundId} from Arc. Solver metrics unavailable after refresh —
            deposits and approvals still work from on-chain state.
          </div>
        )}

        <div className="mt-5 rounded-xl border border-forest/10 bg-cream px-4 py-3 text-sm">
          <div className="text-[11px] uppercase tracking-[0.16em] text-muted">Your net position</div>
          {!myPosition ? (
            <p className="mt-1 text-muted">Connect a participant wallet to see your deposit.</p>
          ) : (
            <ul className="mt-2 space-y-1 text-charcoal">
              {oweUsdc > 0 && (
                <li>
                  Pay <strong>{oweUsdc.toFixed(2)} USDC</strong>
                  {balances && (
                    <span className="text-muted"> · wallet {balances.usdc.toFixed(2)}</span>
                  )}
                  {myUsdcDeposit > 0 && (
                    <span className="text-forest"> · deposited {myUsdcDeposit.toFixed(2)}</span>
                  )}
                </li>
              )}
              {oweEurc > 0 && (
                <li>
                  Pay <strong>{oweEurc.toFixed(2)} EURC</strong>
                  {balances && (
                    <span className="text-muted"> · wallet {balances.eurc.toFixed(2)}</span>
                  )}
                </li>
              )}
              {recvUsdc > 0 && <li>Receive {recvUsdc.toFixed(2)} USDC</li>}
              {recvEurc > 0 && <li>Receive {recvEurc.toFixed(2)} EURC</li>}
              {oweUsdc === 0 && oweEurc === 0 && recvUsdc === 0 && recvEurc === 0 && (
                <li className="text-muted">Flat — approve only, no deposit required.</li>
              )}
            </ul>
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-forest/12 bg-parchment p-6">
        <h3 className="font-display text-xl font-semibold text-forest">On-chain settlement</h3>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-muted">
          <li>Propose the clearing round (solver output → Arc).</li>
          <li>Each participant approves from their wallet.</li>
          <li>USDC payers deposit native USDC; EURC payers approve EURC.</li>
          <li>Anyone settles — atomic transfers on Arc.</li>
        </ol>

        {roundId != null && (
          <p className="mt-3 text-sm text-forest">
            Clearing round #{roundId}
            {fullyApproved ? " · fully approved" : " · awaiting approvals"}
            <button
              type="button"
              className="ml-2 text-xs underline"
              onClick={() => {
                const url = `${window.location.origin}/app?step=settle&round=${roundId}`;
                void navigator.clipboard.writeText(url);
              }}
            >
              Copy round link
            </button>
          </p>
        )}

        {roundId != null && approvalRows.length > 0 && (
          <ul className="mt-3 space-y-1 text-xs">
            {approvalRows.map((row) =>
              row ? (
                <li key={row.address} className="flex items-center justify-between gap-2">
                  <a
                    href={explorerAddress(row.address)}
                    target="_blank"
                    rel="noreferrer"
                    className="font-mono text-forest underline"
                  >
                    {shortAddr(row.address)}
                  </a>
                  <span className={row.ok ? "text-forest" : "text-muted"}>
                    {row.ok ? "Approved" : "Pending"}
                  </span>
                </li>
              ) : null,
            )}
          </ul>
        )}

        <div className="mt-5 flex flex-col gap-2">
          {roundId == null && result && (
            <button
              type="button"
              disabled={busy}
              onClick={onPropose}
              className="rounded-md bg-forest px-4 py-3 font-semibold text-cream disabled:opacity-40"
            >
              Propose clearing round
            </button>
          )}
          {roundId != null && (
            <>
              <button
                type="button"
                disabled={busy || (address ? approvals[address.toLowerCase()] : false)}
                onClick={onApprove}
                className="rounded-md border border-forest/30 bg-forest/10 px-4 py-3 font-semibold text-forest disabled:opacity-40"
              >
                {address && approvals[address.toLowerCase()]
                  ? "You approved"
                  : `Approve round${address ? ` as ${shortAddr(address)}` : ""}`}
              </button>
              {oweUsdc > 0 && (
                <button
                  type="button"
                  disabled={busy || usdcReady}
                  onClick={onDepositUsdc}
                  className="rounded-md border border-gold/40 bg-gold/15 px-4 py-3 font-semibold text-charcoal disabled:opacity-40"
                >
                  {usdcReady
                    ? `USDC deposited (${myUsdcDeposit.toFixed(2)})`
                    : `Deposit ${oweUsdc.toFixed(2)} USDC`}
                </button>
              )}
              {oweEurc > 0 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={onApproveEurc}
                  className="rounded-md border border-forest/20 px-4 py-3 font-semibold text-forest disabled:opacity-40"
                >
                  Approve {oweEurc.toFixed(2)} EURC
                </button>
              )}
              <button
                type="button"
                disabled={busy || !fullyApproved || !usdcReady}
                onClick={onSettle}
                className="rounded-md bg-gold px-4 py-3 font-semibold text-charcoal disabled:opacity-40"
              >
                SETTLE on Arc
              </button>
            </>
          )}
        </div>

        <p className="mt-4 text-xs text-muted">
          Multi-wallet: share the round link, switch accounts (or another browser), connect each
          participant, approve, and deposit what they owe. Arc USDC uses native deposit — not ERC-20
          approve.
        </p>
      </div>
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
  const [invoiceLabel, setInvoiceLabel] = useState("");
  const [counterparty, setCounterparty] = useState("");
  const [amount, setAmount] = useState("");
  const [invoiceCurrency, setInvoiceCurrency] = useState<"AED" | "USD" | "EUR">("USD");
  const [settlementCurrency, setSettlementCurrency] = useState<"USDC" | "EURC">("USDC");
  const [iAmDebtor, setIAmDebtor] = useState(true);
  const [dueDays, setDueDays] = useState(30);

  const validAddr = !counterparty || isAddress(counterparty);
  const amountNum = Number(amount);

  return (
    <form
      className="rounded-2xl border border-forest/12 bg-parchment p-6"
      onSubmit={(e) => {
        e.preventDefault();
        const label = invoiceLabel.trim() || `INV-${Date.now()}`;
        void onSubmit({
          invoiceLabel: label,
          counterparty,
          amount: amountNum,
          invoiceCurrency,
          settlementCurrency,
          iAmDebtor,
          dueDays,
        });
      }}
    >
      <h2 className="font-display text-xl font-semibold text-forest">Create obligation</h2>
      <p className="mt-1 text-sm text-muted">
        Enter your own values. Both parties must accept on-chain.
        {address ? (
          <>
            {" "}
            You are{" "}
            <a href={explorerAddress(address)} className="text-forest underline" target="_blank" rel="noreferrer">
              {shortAddr(address)}
            </a>
            .
          </>
        ) : (
          " Connect a wallet first."
        )}
      </p>
      <div className="mt-4 grid gap-3">
        <label className="text-sm">
          Invoice label
          <input
            className="mt-1 w-full rounded-md border border-forest/15 bg-cream px-3 py-2"
            value={invoiceLabel}
            onChange={(e) => setInvoiceLabel(e.target.value)}
            placeholder="e.g. INV-ACME-042"
          />
        </label>
        <label className="text-sm">
          Counterparty address
          <input
            className={`mt-1 w-full rounded-md border bg-cream px-3 py-2 font-mono text-xs ${
              validAddr ? "border-forest/15" : "border-coral"
            }`}
            value={counterparty}
            onChange={(e) => setCounterparty(e.target.value.trim())}
            placeholder="0x…"
            required
          />
          {!validAddr && <span className="text-xs text-coral">Invalid address</span>}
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
              placeholder="0.00"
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
        {address && isAddress(counterparty) && amountNum > 0 && (
          <div className="rounded-lg border border-forest/10 bg-cream px-3 py-2 text-xs text-muted">
            Preview: {iAmDebtor ? shortAddr(address) : shortAddr(counterparty)} owes{" "}
            <strong className="text-charcoal">
              {amountNum.toLocaleString()} {invoiceCurrency}
            </strong>{" "}
            settled in {settlementCurrency} to{" "}
            {iAmDebtor ? shortAddr(counterparty) : shortAddr(address)}
          </div>
        )}
      </div>
      <button
        type="submit"
        disabled={busy || !validAddr || !(amountNum > 0)}
        className="mt-5 w-full rounded-md bg-forest px-4 py-3 font-semibold text-cream disabled:opacity-40"
      >
        Propose on Arc
      </button>
    </form>
  );
}

function ObligationTable({ obligations }: { obligations: ChainObligation[] }) {
  return (
    <div className="mt-3 max-h-80 overflow-auto">
      <table className="min-w-full text-left text-sm">
        <thead className="sticky top-0 bg-parchment text-xs uppercase tracking-wider text-muted">
          <tr>
            <th className="px-2 py-2">ID</th>
            <th className="px-2 py-2">Parties</th>
            <th className="px-2 py-2">Amount</th>
            <th className="px-2 py-2">Status</th>
          </tr>
        </thead>
        <tbody>
          {obligations.map((o) => (
            <tr key={o.id} className="border-t border-forest/5">
              <td className="px-2 py-2 font-mono text-xs">
                <a
                  href={explorerAddress(DEPLOYED.obligationRegistry)}
                  target="_blank"
                  rel="noreferrer"
                  className="text-forest underline"
                >
                  #{o.onChainId}
                </a>
              </td>
              <td className="px-2 py-2 font-mono text-[11px]">
                {shortAddr(o.debtor)} → {shortAddr(o.creditor)}
              </td>
              <td className="px-2 py-2">
                {o.amount.toLocaleString()} {o.invoiceCurrency}
                <div className="text-[11px] text-muted">{o.settlementCurrency}</div>
              </td>
              <td className="px-2 py-2 capitalize text-forest">{o.status}</td>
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
      <div className="mb-1 uppercase tracking-[0.16em]">Arc Testnet · live contracts</div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono">
        <span>
          Registry{" "}
          <a className="text-forest underline" href={explorerAddress(DEPLOYED.obligationRegistry)} target="_blank" rel="noreferrer">
            {shortAddr(DEPLOYED.obligationRegistry)}
          </a>
        </span>
        <span>
          Clearing{" "}
          <a className="text-forest underline" href={explorerAddress(DEPLOYED.clearingRound)} target="_blank" rel="noreferrer">
            {shortAddr(DEPLOYED.clearingRound)}
          </a>
        </span>
        <span>
          Settlement{" "}
          <a className="text-forest underline" href={explorerAddress(DEPLOYED.atomicSettlement)} target="_blank" rel="noreferrer">
            {shortAddr(DEPLOYED.atomicSettlement)}
          </a>
        </span>
      </div>
    </div>
  );
}
