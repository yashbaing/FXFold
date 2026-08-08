export const erc20Abi = [
  {
    type: "function",
    name: "approve",
    stateMutability: "nonpayable",
    inputs: [
      { name: "spender", type: "address" },
      { name: "amount", type: "uint256" },
    ],
    outputs: [{ type: "bool" }],
  },
  {
    type: "function",
    name: "allowance",
    stateMutability: "view",
    inputs: [
      { name: "owner", type: "address" },
      { name: "spender", type: "address" },
    ],
    outputs: [{ type: "uint256" }],
  },
  {
    type: "function",
    name: "balanceOf",
    stateMutability: "view",
    inputs: [{ name: "account", type: "address" }],
    outputs: [{ type: "uint256" }],
  },
  {
    type: "function",
    name: "decimals",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "uint8" }],
  },
] as const;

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
  {
    type: "function",
    name: "getObligation",
    stateMutability: "view",
    inputs: [{ name: "obligationId", type: "uint256" }],
    outputs: [
      {
        type: "tuple",
        components: [
          { name: "invoiceId", type: "bytes32" },
          { name: "debtor", type: "address" },
          { name: "creditor", type: "address" },
          { name: "amount", type: "uint256" },
          { name: "invoiceCurrency", type: "bytes32" },
          { name: "settlementCurrency", type: "bytes32" },
          { name: "dueDate", type: "uint64" },
          { name: "status", type: "uint8" },
          { name: "debtorAccepted", type: "bool" },
          { name: "creditorAccepted", type: "bool" },
        ],
      },
    ],
  },
  {
    type: "function",
    name: "nextId",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "uint256" }],
  },
  {
    type: "event",
    name: "ObligationProposed",
    inputs: [
      { name: "obligationId", type: "uint256", indexed: true },
      { name: "invoiceId", type: "bytes32", indexed: true },
      { name: "debtor", type: "address", indexed: true },
      { name: "creditor", type: "address", indexed: false },
      { name: "amount", type: "uint256", indexed: false },
      { name: "invoiceCurrency", type: "bytes32", indexed: false },
      { name: "settlementCurrency", type: "bytes32", indexed: false },
    ],
  },
  {
    type: "event",
    name: "ObligationActivated",
    inputs: [{ name: "obligationId", type: "uint256", indexed: true }],
  },
  {
    type: "event",
    name: "ObligationStatusChanged",
    inputs: [
      { name: "obligationId", type: "uint256", indexed: true },
      { name: "status", type: "uint8", indexed: false },
    ],
  },
] as const;

export const clearingRoundAbi = [
  {
    type: "function",
    name: "proposeRound",
    stateMutability: "nonpayable",
    inputs: [
      { name: "roundHash", type: "bytes32" },
      { name: "obligationIds", type: "uint256[]" },
      { name: "participants", type: "address[]" },
      {
        name: "positions",
        type: "tuple[]",
        components: [
          { name: "participant", type: "address" },
          { name: "usdc", type: "int256" },
          { name: "eurc", type: "int256" },
        ],
      },
      {
        name: "legs",
        type: "tuple[]",
        components: [
          { name: "seller", type: "address" },
          { name: "buyer", type: "address" },
          { name: "sellCurrency", type: "bytes32" },
          { name: "buyCurrency", type: "bytes32" },
          { name: "sellAmount", type: "uint256" },
          { name: "buyAmount", type: "uint256" },
          { name: "externalLeg", type: "bool" },
        ],
      },
      { name: "depositors", type: "address[]" },
      { name: "usdcDeposits", type: "uint256[]" },
      { name: "eurcDeposits", type: "uint256[]" },
    ],
    outputs: [{ name: "roundId", type: "uint256" }],
  },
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
  {
    type: "function",
    name: "getParticipants",
    stateMutability: "view",
    inputs: [{ name: "roundId", type: "uint256" }],
    outputs: [{ type: "address[]" }],
  },
  {
    type: "function",
    name: "getNetPositions",
    stateMutability: "view",
    inputs: [{ name: "roundId", type: "uint256" }],
    outputs: [
      {
        type: "tuple[]",
        components: [
          { name: "participant", type: "address" },
          { name: "usdc", type: "int256" },
          { name: "eurc", type: "int256" },
        ],
      },
    ],
  },
  {
    type: "function",
    name: "approved",
    stateMutability: "view",
    inputs: [
      { name: "roundId", type: "uint256" },
      { name: "participant", type: "address" },
    ],
    outputs: [{ type: "bool" }],
  },
  {
    type: "function",
    name: "nextRoundId",
    stateMutability: "view",
    inputs: [],
    outputs: [{ type: "uint256" }],
  },
  {
    type: "event",
    name: "RoundProposed",
    inputs: [
      { name: "roundId", type: "uint256", indexed: true },
      { name: "roundHash", type: "bytes32", indexed: true },
      { name: "proposer", type: "address", indexed: false },
    ],
  },
  {
    type: "event",
    name: "RoundFullyApproved",
    inputs: [{ name: "roundId", type: "uint256", indexed: true }],
  },
  {
    type: "event",
    name: "RoundSettled",
    inputs: [{ name: "roundId", type: "uint256", indexed: true }],
  },
] as const;

export const atomicSettlementAbi = [
  {
    type: "function",
    name: "depositUsdc",
    stateMutability: "payable",
    inputs: [
      { name: "roundId", type: "uint256" },
      { name: "amount", type: "uint256" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "usdcDeposits",
    stateMutability: "view",
    inputs: [
      { name: "roundId", type: "uint256" },
      { name: "participant", type: "address" },
    ],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "settleRound",
    stateMutability: "nonpayable",
    inputs: [{ name: "roundId", type: "uint256" }],
    outputs: [],
  },
  {
    type: "event",
    name: "UsdcDeposited",
    inputs: [
      { name: "roundId", type: "uint256", indexed: true },
      { name: "participant", type: "address", indexed: true },
      { name: "amount", type: "uint256", indexed: false },
    ],
  },
  {
    type: "event",
    name: "SettlementExecuted",
    inputs: [
      { name: "roundId", type: "uint256", indexed: true },
      { name: "roundHash", type: "bytes32", indexed: true },
      { name: "usdcMoved", type: "uint256", indexed: false },
      { name: "eurcMoved", type: "uint256", indexed: false },
      { name: "obligationsSettled", type: "uint256", indexed: false },
    ],
  },
] as const;
