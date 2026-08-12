# Not A Website — Solana (live version)

Every visible element on this page is a real, separately-owned on-chain
slot. Claiming or taking one sends real SOL, split across treasury / dev /
marketing / the previous owner, verified server-side before anything
updates. Image slots go through an admin-approval queue before they go
live.

## How the pieces fit together

- **Frontend** (`src/`) — React + Vite, connects to a Phantom-compatible
  wallet in the browser, builds and sends the actual Solana transaction.
- **Serverless functions** (`netlify/functions/`) — verify each
  transaction against Solana's RPC before trusting it, so the frontend is
  never the source of truth for "did this payment happen."
- **State** — stored in Netlify Blobs (built into Netlify, no separate
  database to run).
- **Shared slot list** (`shared/slotDefs.js`) — the one place slot IDs and
  prices are defined, imported by both sides so they can't drift apart.

## 1. Get four wallet addresses ready

You need the **public address** (never a private key or seed phrase) for:

| Role | Gets |
|---|---|
| Treasury | 50% of every resale |
| Dev | 30% of every resale |
| Marketing | 10% of every resale |
| Admin | Nothing financial — this is the wallet allowed to approve/reject images |

The previous owner's 10% goes automatically to whoever currently owns the
slot — no separate address needed for that.

For testing, any wallet works (Phantom, Solflare, etc.) — just create one
per role, or reuse one address for treasury/dev/marketing while you're
testing solo.

## 2. Get devnet SOL (for testing — skip this on mainnet)

Devnet SOL is free and has no real value:

```
solana airdrop 2 <your-wallet-address> --url devnet
```

Or use https://faucet.solana.com if you don't have the Solana CLI
installed.

## 3. Configure environment variables

Copy `.env.example` to `.env` locally for testing, **and** add the same
values in Netlify's dashboard under Site settings → Environment variables
before deploying (the `.env` file itself should never be committed — it's
already in `.gitignore`).

You need both the `VITE_`-prefixed versions (read by the browser) and the
plain versions (read by the serverless functions) — set both, same
values.

## 4. Run it locally

```
npm install
npm run build
netlify dev
```

`netlify dev` (from the Netlify CLI — `npm install -g netlify-cli` if you
don't have it) runs the Vite frontend and the serverless functions
together, which plain `vite dev` can't do on its own since the functions
need Netlify's runtime.

## 5. Deploy directly — no GitHub needed

The Netlify CLI deploys straight from this folder on your machine,
functions and all, with no repo required.

```
npm install -g netlify-cli
cd solana-slots-live
netlify login
netlify init          # choose "Create & configure a new site"
netlify deploy --build --prod
```

`netlify init` links this folder to a new Netlify site (asks a couple of
quick questions — team, site name). `netlify deploy --build --prod`
builds and pushes everything live in one command: the frontend, the
functions in `netlify/functions`, all of it. Re-run that last command any
time you make changes and want to redeploy.

Wallet addresses and network are already baked into the code as
defaults, so you don't need to set anything in Netlify's dashboard to get
a working deploy. If you ever want to change a wallet or switch networks
later without editing code, you still can — set the variables from
`.env.example` in Site settings → Environment variables and they'll
override the defaults.

### Alternative: connect a Git repo instead
If you change your mind about GitHub later, "Import an existing project"
in Netlify's dashboard works too — same result, just auto-redeploys on
every push.

## 6. Test the full loop before trusting it

1. Connect a wallet on devnet.
2. Claim a cheap slot (a footer link, ~0.1 SOL). Confirm in your wallet.
3. Check the transaction on https://explorer.solana.com/?cluster=devnet —
   you should see the transfer(s) and a memo.
4. Upload an image to one of the image slots. It should show "PENDING
   REVIEW" and NOT be visible to other visitors yet.
5. Connect the admin wallet, open MODERATION, approve it. It should go
   live.
6. Connect a different wallet and take the slot you claimed in step 2 —
   confirm the original wallet actually received SOL directly (check its
   balance or the explorer).

## This is configured for mainnet — real money

Every default in this project points at mainnet-beta with your real
wallet addresses baked in. There's no test mode active unless you turn
one on. A few things worth knowing given that:

- The public `api.mainnet-beta.solana.com` RPC endpoint is rate-limited.
  Fine for testing and low traffic; if this gets real usage, get a
  dedicated RPC provider (Helius, QuickNode, etc.) and set
  `VITE_SOLANA_RPC_URL` / `SOLANA_RPC_URL` to it.
- This trusts the serverless function's verification against Solana's
  RPC, not an audited on-chain program. It's a real security model, not
  a fake one — but it's not the same guarantee as a smart contract that's
  been audited. Treat it accordingly for how much money flows through it.
- There's no automated NSFW image classifier — only the human
  admin-approval step. Fine to start with; if this gets real volume,
  put a real moderation API in front of `submit-image.js`.
- **If you want a safe dry run first anyway:** set
  `VITE_SOLANA_NETWORK=devnet` and `SOLANA_NETWORK=devnet` (both, in
  Netlify's dashboard) and use free devnet SOL from
  https://faucet.solana.com — same code, zero financial risk, then switch
  back by removing those two variables (or setting them to
  `mainnet-beta`) when you're ready.
