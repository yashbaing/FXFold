/** Minimal ABIs for frontend reads / future wallet wiring. */
export const obligationRegistryAbi = [
  {
    type: "function",
    name: "proposeObligation",
    stateMutability: "nonpayable",
    inputs: [
      { name: "invoiceId", type: "bytes32" },
      { name: "debtor", type: "address" },
      { name: "creditor", type: "address" },
      { name: "amount", type: "uint256" },
      { name: "invoiceCurrency", type: "bytes32" },
      { name: "settlementCurrency", type: "bytes32" },
      { name: "dueDate", type: "uint64" },
    ],
    outputs: [{ name: "obligationId", type: "uint256" }],
  },
  {
    type: "function",
    name: "acceptObligation",
    stateMutability: "nonpayable",
    inputs: [{ name: "obligationId", type: "uint256" }],
    outputs: [],
  },
] as const;

export const clearingRoundAbi = [
  {
    type: "function",
    name: "approveRound",
    stateMutability: "nonpayable",
    inputs: [{ name: "roundId", type: "uint256" }],
    outputs: [],
  },
  {
    type: "function",
    name: "isFullyApproved",
    stateMutability: "view",
    inputs: [{ name: "roundId", type: "uint256" }],
    outputs: [{ type: "bool" }],
  },
] as const;

export const atomicSettlementAbi = [
  {
    type: "function",
    name: "settleRound",
    stateMutability: "nonpayable",
    inputs: [{ name: "roundId", type: "uint256" }],
    outputs: [],
  },
] as const;
