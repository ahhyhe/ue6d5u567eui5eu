import {
  Connection,
  PublicKey,
  Transaction,
  SystemProgram,
  TransactionInstruction,
  LAMPORTS_PER_SOL,
} from "@solana/web3.js";

// ---- network config ----
// Set to mainnet-beta with real wallet defaults baked in below, so this
// works with zero environment-variable setup. You can still override any
// of this via env vars (VITE_SOLANA_NETWORK etc.) without touching code.
export const NETWORK = import.meta.env.VITE_SOLANA_NETWORK || "mainnet-beta";
export const RPC_URL =
  import.meta.env.VITE_SOLANA_RPC_URL ||
  (NETWORK === "mainnet-beta"
    ? "https://api.mainnet-beta.solana.com"
    : "https://api.devnet.solana.com");

// Public wallet addresses only — safe to bake in, these are not secrets.
export const TREASURY_WALLET =
  import.meta.env.VITE_TREASURY_WALLET || "MF9bAAQFFeybSjXjJARQCauMQnEeqfd26CLiXaYmXvB";
export const DEV_WALLET =
  import.meta.env.VITE_DEV_WALLET || "MF9bAAQFFeybSjXjJARQCauMQnEeqfd26CLiXaYmXvB";
export const MARKETING_WALLET =
  import.meta.env.VITE_MARKETING_WALLET || "MF9bAAQFFeybSjXjJARQCauMQnEeqfd26CLiXaYmXvB";
export const ADMIN_WALLET =
  import.meta.env.VITE_ADMIN_WALLET || "BKaAwYwzwpmCWpt498XfXT89Y4tdgVpzAhemjHbMFB8A";

export const SPLIT_TREASURY = 0.5;
export const SPLIT_DEV = 0.3;
export const SPLIT_MARKETING = 0.1;
export const SPLIT_PREV_OWNER = 0.1;
export const RESALE_MULTIPLIER = 2;

const MEMO_PROGRAM_ID = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");

let _connection = null;
export function getConnection() {
  if (!_connection) _connection = new Connection(RPC_URL, "confirmed");
  return _connection;
}

// ---- wallet detection & connect ----
// Supports any wallet that injects a Phantom-compatible provider at
// window.solana (Phantom, Backpack in Phantom-compat mode, etc).
// Solflare injects window.solflare with the same method shape — checked
// as a fallback.
export function getProvider() {
  if (typeof window === "undefined") return null;
  if (window.solana && window.solana.isPhantom) return window.solana;
  if (window.solflare) return window.solflare;
  if (window.solana) return window.solana;
  return null;
}

export function isWalletAvailable() {
  return !!getProvider();
}

export async function connectWallet() {
  const provider = getProvider();
  if (!provider) {
    throw new Error("NO_WALLET");
  }
  const resp = await provider.connect();
  const pubkey = (resp && resp.publicKey ? resp.publicKey : provider.publicKey).toString();
  return pubkey;
}

export async function disconnectWallet() {
  const provider = getProvider();
  if (provider && provider.disconnect) {
    try {
      await provider.disconnect();
    } catch (e) {}
  }
}

export async function getSolBalance(pubkeyStr) {
  const conn = getConnection();
  const lamports = await conn.getBalance(new PublicKey(pubkeyStr), "confirmed");
  return lamports / LAMPORTS_PER_SOL;
}

// ---- sign an arbitrary message to prove wallet ownership ----
// Used for: submitting an image as the current slot owner, and for admin
// approve/reject actions. No SOL moves for this — it's just a signature
// the serverless function verifies against the claimed public key.
export async function signAuthMessage(message) {
  const provider = getProvider();
  if (!provider) throw new Error("NO_WALLET");
  const encoded = new TextEncoder().encode(message);
  const { signature } = await provider.signMessage(encoded, "utf8");
  // signature is a Uint8Array — base64 it for easy JSON transport
  return btoa(String.fromCharCode(...signature));
}

// ---- build + send the real payment transaction for claiming/taking a slot ----
// unclaimed slot: single transfer, full price, to treasury.
// owned slot: price*2 total, split 50/30/10/10 across
//   treasury / dev / marketing / previous-owner-wallet.
// A memo instruction tags the transaction so the verifying function can
// match it to the right slot + action without trusting the client.
export async function sendClaimPayment({ walletPubkeyStr, slotId, priceSol, prevOwnerPubkeyStr }) {
  const provider = getProvider();
  if (!provider) throw new Error("NO_WALLET");
  const conn = getConnection();
  const from = new PublicKey(walletPubkeyStr);

  const isResale = !!prevOwnerPubkeyStr;
  const totalSol = isResale ? priceSol * RESALE_MULTIPLIER : priceSol;
  const lamportsTotal = Math.round(totalSol * LAMPORTS_PER_SOL);

  const tx = new Transaction();

  if (!isResale) {
    tx.add(
      SystemProgram.transfer({
        fromPubkey: from,
        toPubkey: new PublicKey(TREASURY_WALLET),
        lamports: lamportsTotal,
      })
    );
  } else {
    const treasuryLamports = Math.round(lamportsTotal * SPLIT_TREASURY);
    const devLamports = Math.round(lamportsTotal * SPLIT_DEV);
    const marketingLamports = Math.round(lamportsTotal * SPLIT_MARKETING);
    // remainder to previous owner avoids rounding dust getting lost
    const ownerLamports = lamportsTotal - treasuryLamports - devLamports - marketingLamports;

    tx.add(
      SystemProgram.transfer({ fromPubkey: from, toPubkey: new PublicKey(TREASURY_WALLET), lamports: treasuryLamports }),
      SystemProgram.transfer({ fromPubkey: from, toPubkey: new PublicKey(DEV_WALLET), lamports: devLamports }),
      SystemProgram.transfer({ fromPubkey: from, toPubkey: new PublicKey(MARKETING_WALLET), lamports: marketingLamports }),
      SystemProgram.transfer({ fromPubkey: from, toPubkey: new PublicKey(prevOwnerPubkeyStr), lamports: ownerLamports })
    );
  }

  const memoText = `slots:${slotId}:${isResale ? "take" : "claim"}:${walletPubkeyStr}`;
  tx.add(
    new TransactionInstruction({
      keys: [],
      programId: MEMO_PROGRAM_ID,
      data: Buffer.from(memoText, "utf-8"),
    })
  );

  const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash("confirmed");
  tx.recentBlockhash = blockhash;
  tx.feePayer = from;

  const { signature } = await provider.signAndSendTransaction(tx);
  await conn.confirmTransaction({ signature, blockhash, lastValidBlockHeight }, "confirmed");
  return signature;
}

export function solscanUrl(signature) {
  const cluster = NETWORK === "mainnet-beta" ? "" : `?cluster=${NETWORK}`;
  return `https://solscan.io/tx/${signature}${cluster}`;
}
