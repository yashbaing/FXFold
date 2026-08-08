"use client";

import { useEffect, useState } from "react";
import { useAccount, useConnect, useDisconnect, useSwitchChain } from "wagmi";
import { arcTestnet, explorerAddress, shortAddr } from "@/lib/arc/config";
import { ensureArcInWallet } from "@/lib/arc/addArcChain";
import { hasWalletConnect } from "@/lib/arc/wagmi";
import { CIRCLE_FAUCET_URL } from "@/lib/arc/balances";

function connectorLabel(id: string, name: string): string {
  const key = id.toLowerCase();
  if (key.includes("metamask")) return "MetaMask";
  if (key.includes("walletconnect")) return "WalletConnect";
  if (key.includes("injected")) return "Browser wallet";
  if (key.includes("coinbase")) return "Coinbase Wallet";
  return name;
}

export function ConnectWalletButton({
  className = "",
  label = "Connect wallet",
}: {
  className?: string;
  label?: string;
}) {
  const { address, isConnected, chainId } = useAccount();
  const { disconnect } = useDisconnect();
  const { switchChainAsync } = useSwitchChain();
  const [open, setOpen] = useState(false);
  const wrongChain = isConnected && chainId !== arcTestnet.id;

  if (!isConnected) {
    return (
      <>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={
            className ||
            "rounded-md bg-forest px-4 py-2.5 text-sm font-semibold text-cream"
          }
        >
          {label}
        </button>
        {open && <ConnectModal onClose={() => setOpen(false)} />}
      </>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {wrongChain && (
        <button
          type="button"
          onClick={() => void switchChainAsync({ chainId: arcTestnet.id })}
          className="rounded-md bg-gold px-3 py-2 text-sm font-semibold text-charcoal"
        >
          Switch to Arc
        </button>
      )}
      <a
        href={explorerAddress(address!)}
        target="_blank"
        rel="noreferrer"
        className="rounded-md border border-forest/15 bg-parchment px-3 py-2 font-mono text-xs text-forest"
      >
        {shortAddr(address!)}
      </a>
      <button
        type="button"
        onClick={() => disconnect()}
        className="rounded-md border border-forest/15 px-3 py-2 text-xs text-muted"
      >
        Disconnect
      </button>
    </div>
  );
}

function ConnectModal({ onClose }: { onClose: () => void }) {
  const { connect, connectors, isPending, error, reset } = useConnect();
  const { isConnected } = useAccount();
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  useEffect(() => {
    if (isConnected) onClose();
  }, [isConnected, onClose]);

  // De-dupe connectors by type preference
  const unique = connectors.filter((c, i, arr) => {
    const label = connectorLabel(c.id, c.name);
    return arr.findIndex((x) => connectorLabel(x.id, x.name) === label) === i;
  });

  async function onAddArc() {
    setAdding(true);
    setAddError(null);
    try {
      await ensureArcInWallet();
    } catch (e) {
      setAddError(e instanceof Error ? e.message : "Failed to add Arc Testnet");
    } finally {
      setAdding(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-charcoal/40 p-4 sm:items-center"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-forest/15 bg-parchment p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-semibold text-forest">Connect wallet</h2>
            <p className="mt-1 text-sm text-muted">
              Use your wallet on Arc Testnet to create invoices, approve rounds, and settle.
            </p>
          </div>
          <button type="button" onClick={onClose} className="text-sm text-muted">
            Close
          </button>
        </div>

        <div className="mt-4 flex flex-col gap-2">
          {unique.map((connector) => (
            <button
              key={connector.uid}
              type="button"
              disabled={isPending}
              onClick={() => {
                reset();
                connect({ connector, chainId: arcTestnet.id });
              }}
              className="flex items-center justify-between rounded-lg border border-forest/15 bg-cream px-4 py-3 text-left text-sm font-semibold text-charcoal transition hover:border-forest/40 disabled:opacity-50"
            >
              <span>{connectorLabel(connector.id, connector.name)}</span>
              <span className="text-xs font-normal text-muted">
                {connector.id.toLowerCase().includes("walletconnect") ? "QR / mobile" : "Extension"}
              </span>
            </button>
          ))}
        </div>

        {!hasWalletConnect && (
          <p className="mt-3 text-xs text-muted">
            WalletConnect QR needs{" "}
            <code className="text-forest">NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID</code> in env.
            MetaMask / browser wallets work without it.
          </p>
        )}

        {(error || addError) && (
          <p className="mt-3 text-sm text-coral">{error?.message || addError}</p>
        )}

        <div className="mt-5 grid gap-2 border-t border-forest/10 pt-4">
          <button
            type="button"
            disabled={adding}
            onClick={() => void onAddArc()}
            className="rounded-md border border-forest/20 px-4 py-2.5 text-sm font-semibold text-forest disabled:opacity-40"
          >
            {adding ? "Adding Arc…" : "Add Arc Testnet to wallet"}
          </button>
          <a
            href={CIRCLE_FAUCET_URL}
            target="_blank"
            rel="noreferrer"
            className="rounded-md bg-forest/10 px-4 py-2.5 text-center text-sm font-semibold text-forest"
          >
            Get testnet USDC / EURC
          </a>
        </div>
      </div>
    </div>
  );
}
