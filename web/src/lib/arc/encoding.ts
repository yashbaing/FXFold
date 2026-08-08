import { encodePacked, keccak256, pad, stringToHex, type Hex } from "viem";

export function toBytes32String(value: string): Hex {
  return pad(stringToHex(value), { size: 32 });
}

export function fromBytes32String(value: Hex): string {
  const hex = value.replace(/^0x/, "").replace(/(00)+$/g, "");
  if (!hex) return "";
  let out = "";
  for (let i = 0; i < hex.length; i += 2) {
    const code = parseInt(hex.slice(i, i + 2), 16);
    if (code === 0) break;
    out += String.fromCharCode(code);
  }
  return out;
}

export function invoiceIdFromLabel(label: string): Hex {
  return keccak256(encodePacked(["string"], [label]));
}

/** Convert major units to 6-decimal on-chain amount. */
export function toMinorUnits(amount: number): bigint {
  return BigInt(Math.round(amount * 1e6));
}

export function fromMinorUnits(amount: bigint): number {
  return Number(amount) / 1e6;
}

export function toOnChainSigned(amount: number): bigint {
  // 6-decimal fixed point as int256
  return BigInt(Math.round(amount * 1e6));
}
