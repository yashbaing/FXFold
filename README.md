# FXFold

**Multicurrency trade compression for UAE SMEs.**

> Net first. FX the rest. Settle once.

FXFold nets SME trade obligations across currencies, matches opposing FX demand internally, and settles only the remaining liquidity and FX gap on [Arc](https://docs.arc.io).

## Why FXFold

UAE companies often owe money and are owed money at the same time — across AED, USD, and EUR. Paying every invoice independently creates:

1. **Excess liquidity** — cash moves even when the network already owes you
2. **Excess FX** — firms buy/sell currency even when another participant needs the opposite

**Cycles** asks how little cash can settle the network.  
**FXFold** asks how little cash **and FX** can settle the network.

## Demo metrics (live solver)

The `/demo` experience runs the real TypeScript optimization engine on a calibrated 8-SME / 31-invoice UAE trade graph and surfaces:

- Liquidity compression
- FX compression
- Trade multiplier
- Residual StableFX RFQ (demo adapter)
- Arc atomic settlement flow

## Monorepo

```
web/                 Next.js app (UI + solver + StableFX demo adapter)
contracts/           Foundry contracts for Arc Testnet
```

### Apps

```bash
npm install
npm run dev          # http://localhost:3000
npm run build
npm run test:solver
```

### Contracts

```bash
cd contracts
forge test
forge script script/Deploy.s.sol \
  --rpc-url https://rpc.testnet.arc.io \
  --broadcast \
  --private-key $DEPLOYER_PRIVATE_KEY
```

Arc Testnet:

| Item | Value |
|------|-------|
| Chain ID | `5042002` |
| RPC | `https://rpc.testnet.arc.io` |
| Explorer | `https://testnet.arcscan.app` |
| USDC | `0x3600000000000000000000000000000000000000` |
| EURC | `0x89B50855Aa3bE2F677cD6303Cec089B5F319D72a` |
| StableFX FxEscrow | `0xd68256f4D69C6BbEcB873D8588AE0Dc6B8E22E10` |
| Faucet | https://faucet.circle.com |

After deploy, set frontend env:

```bash
NEXT_PUBLIC_OBLIGATION_REGISTRY=0x...
NEXT_PUBLIC_CLEARING_ROUND=0x...
NEXT_PUBLIC_STABLEFX_ADAPTER=0x...
NEXT_PUBLIC_ATOMIC_SETTLEMENT=0x...
```

## Solver

Three stages:

1. **Same-currency bilateral netting**
2. **Multilateral cycle compression**
3. **Cross-currency surplus/deficit matching** → residual to StableFX

Objective: minimize external liquidity, external FX notional, and settlement legs — subject to balanced settlement and accepted settlement currencies.

## Contracts

- `ObligationRegistry.sol` — bilaterally accepted obligations
- `ClearingRound.sol` — solver output + participant approvals
- `AtomicSettlement.sol` — atomic USDC/EURC settlement on Arc
- `StableFXAdapter.sol` — residual FX (demo RFQ; live path stubs to FxEscrow)

## Run locally (default)

No Vercel or Arc deploy keys required for the demo UI + solver:

```bash
npm install
npm run dev          # http://localhost:3000
npm run test:solver
cd contracts && forge test
```

Optional local contract stack (Anvil + mocks):

```bash
anvil
cd contracts && forge script script/DeployLocal.s.sol \
  --rpc-url http://127.0.0.1:8545 --broadcast \
  --private-key 0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80
```

## Deploy to Vercel

The Next.js app lives in `web/` and is **self-contained** (own `package.json` + lockfile).

### One-click (GitHub)

1. Go to [vercel.com/new](https://vercel.com/new)
2. Import `yashbaing/FXFold`
3. Set **Root Directory** to `web` ← required
4. Framework preset: **Next.js** (auto)
5. Leave env vars empty for the demo (optional Arc addresses below)
6. Deploy

### CLI

```bash
cd web
npx vercel          # preview
npx vercel --prod   # production
```

When prompted, set the project root to `web` (or run the commands from inside `web/`).

### Optional env vars (Vercel Project → Settings → Environment Variables)

| Name | Required | Notes |
|------|----------|-------|
| `NEXT_PUBLIC_OBLIGATION_REGISTRY` | No | Arc contract address after deploy |
| `NEXT_PUBLIC_CLEARING_ROUND` | No | Arc contract address |
| `NEXT_PUBLIC_STABLEFX_ADAPTER` | No | Arc contract address |
| `NEXT_PUBLIC_ATOMIC_SETTLEMENT` | No | Arc contract address |

The demo UI runs fully without these — they only unlock live contract links in the footer.

### Optional: Arc Testnet contracts

```bash
cd contracts && forge script script/Deploy.s.sol \
  --rpc-url https://rpc.testnet.arc.io \
  --broadcast --private-key $DEPLOYER_PRIVATE_KEY
```

Fund the deployer with Arc Testnet USDC from [faucet.circle.com](https://faucet.circle.com).

## Positioning

**Primary track:** SME Trade Finance  

Not “more credit for SMEs” — **less credit required**, because less money and FX need to move.

**Tagline:** Move less money. Exchange less currency. Clear more trade.
