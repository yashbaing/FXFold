"use client";

import { http, createConfig, type CreateConnectorFn } from "wagmi";
import { injected, metaMask, walletConnect } from "wagmi/connectors";
import { arcTestnet } from "./config";

const projectId = process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID?.trim() ?? "";

const connectors: CreateConnectorFn[] = [
  metaMask({
    dappMetadata: {
      name: "FXFold",
      url: typeof window !== "undefined" ? window.location.origin : "https://fxfold.app",
      iconUrl: "/brand/logo-mark.svg",
    },
  }),
  injected({ shimDisconnect: true }),
];

if (projectId) {
  connectors.push(
    walletConnect({
      projectId,
      showQrModal: true,
      metadata: {
        name: "FXFold",
        description: "Multicurrency trade compression on Arc",
        url: "https://fxfold.app",
        icons: ["https://fxfold.app/brand/logo-mark.svg"],
      },
    }),
  );
}

export const wagmiConfig = createConfig({
  chains: [arcTestnet],
  connectors,
  transports: {
    [arcTestnet.id]: http("https://rpc.testnet.arc.io"),
  },
  ssr: true,
});

export const hasWalletConnect = Boolean(projectId);
