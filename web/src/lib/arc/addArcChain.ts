import { arcTestnet } from "./config";

/** Add / switch the browser wallet to Arc Testnet. */
export async function ensureArcInWallet(): Promise<void> {
  const ethereum = (globalThis as { ethereum?: { request: (args: { method: string; params?: unknown[] }) => Promise<unknown> } })
    .ethereum;
  if (!ethereum?.request) {
    throw new Error("No injected wallet found. Install MetaMask or use WalletConnect.");
  }

  const chainIdHex = `0x${arcTestnet.id.toString(16)}`;

  try {
    await ethereum.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: chainIdHex }],
    });
  } catch (err) {
    const code = (err as { code?: number })?.code;
    // 4902 = unrecognized chain
    if (code !== 4902 && code !== -32603) throw err;

    await ethereum.request({
      method: "wallet_addEthereumChain",
      params: [
        {
          chainId: chainIdHex,
          chainName: arcTestnet.name,
          nativeCurrency: arcTestnet.nativeCurrency,
          rpcUrls: [arcTestnet.rpcUrls.default.http[0]],
          blockExplorerUrls: [arcTestnet.blockExplorers.default.url],
        },
      ],
    });
  }
}
