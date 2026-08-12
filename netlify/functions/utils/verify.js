import nacl from "tweetnacl";
import bs58 from "bs58";
import { Connection } from "@solana/web3.js";

const MEMO_PROGRAM_ID = "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr";

const NETWORK = process.env.SOLANA_NETWORK || "mainnet-beta";
const RPC_URL =
  process.env.SOLANA_RPC_URL ||
  (NETWORK === "mainnet-beta" ? "https://api.mainnet-beta.solana.com" : "https://api.devnet.solana.com");

let _connection = null;
export function getConnection() {
  if (!_connection) _connection = new Connection(RPC_URL, "confirmed");
  return _connection;
}

// ---- prove a request actually came from the holder of a given wallet ----
// Client signs a short message client-side with the wallet extension;
// we verify the ed25519 signature against the claimed public key here.
// This is what gates "submit an image as the owner" and "approve/reject
// as the admin wallet" — a spoofed wallet address alone gets you nothing.
export function verifyWalletSignature(pubkeyStr, message, signatureBase64) {
  try {
    const pubkeyBytes = bs58.decode(pubkeyStr);
    const sigBytes = Buffer.from(signatureBase64, "base64");
    const msgBytes = new TextEncoder().encode(message);
    return nacl.sign.detached.verify(msgBytes, sigBytes, pubkeyBytes);
  } catch (e) {
    return false;
  }
}

function extractTransfers(parsedTx) {
  const ixs = parsedTx.transaction.message.instructions || [];
  return ixs
    .filter((ix) => ix.program === "system" && ix.parsed && ix.parsed.type === "transfer")
    .map((ix) => ({
      dest: ix.parsed.info.destination,
      source: ix.parsed.info.source,
      lamports: Number(ix.parsed.info.lamports),
    }));
}

function extractMemo(parsedTx) {
  const ixs = parsedTx.transaction.message.instructions || [];
  for (const ix of ixs) {
    const programId = ix.programId ? ix.programId.toString() : null;
    if (programId === MEMO_PROGRAM_ID) {
      if (typeof ix.parsed === "string") return ix.parsed;
      if (ix.data) {
        try {
          return bs58.decode(ix.data).toString("utf-8");
        } catch (e) {
          return null;
        }
      }
    }
  }
  return null;
}

// Small tolerance for lamport rounding across the 50/30/10/10 split.
const LAMPORT_TOLERANCE = 10;

function closeEnough(a, b) {
  return Math.abs(a - b) <= LAMPORT_TOLERANCE;
}

// ---- verify a claim/take payment actually happened on-chain, for the
// right slot, right amount, right recipients, before we ever touch
// shared state. Never trust the client's account of its own payment. ----
export async function verifyClaimPayment({
  signature,
  walletPubkeyStr,
  slotId,
  action, // 'claim' | 'take'
  expectedLamports, // total, already split-computed by the caller
  isResale,
  treasuryWallet,
  devWallet,
  marketingWallet,
  prevOwnerWallet,
}) {
  const connection = getConnection();
  let tx;
  try {
    tx = await connection.getParsedTransaction(signature, {
      commitment: "confirmed",
      maxSupportedTransactionVersion: 0,
    });
  } catch (e) {
    console.error("verify.js: RPC call failed", e);
    return { ok: false, reason: "RPC_ERROR: " + (e.message || String(e)) };
  }
  if (!tx) return { ok: false, reason: "TX_NOT_FOUND" };
  if (tx.meta && tx.meta.err) return { ok: false, reason: "TX_FAILED" };

  const feePayer = tx.transaction.message.accountKeys[0].pubkey.toString();
  if (feePayer !== walletPubkeyStr) return { ok: false, reason: "WRONG_SIGNER" };

  const memo = extractMemo(tx);
  const expectedMemo = `slots:${slotId}:${action}:${walletPubkeyStr}`;
  if (memo !== expectedMemo) return { ok: false, reason: "MEMO_MISMATCH" };

  const transfers = extractTransfers(tx);
  const totalSent = transfers.reduce((a, t) => a + t.lamports, 0);
  if (!closeEnough(totalSent, expectedLamports)) return { ok: false, reason: "AMOUNT_MISMATCH" };

  const findAmt = (dest) => transfers.filter((t) => t.dest === dest).reduce((a, t) => a + t.lamports, 0);

  if (!isResale) {
    if (!closeEnough(findAmt(treasuryWallet), expectedLamports)) return { ok: false, reason: "TREASURY_MISMATCH" };
  } else {
    // Build expected totals PER UNIQUE ADDRESS rather than per role — if
    // treasury/dev/marketing share a wallet (a common real setup), a
    // single transfer to that address legitimately covers multiple
    // roles at once. Checking each role against the address independently
    // (old approach) double/triple-counts the same transfers and rejects
    // perfectly valid payments.
    const treasuryExpected = Math.round(expectedLamports * 0.5);
    const devExpected = Math.round(expectedLamports * 0.3);
    const marketingExpected = Math.round(expectedLamports * 0.1);
    const ownerExpected = expectedLamports - treasuryExpected - devExpected - marketingExpected;

    const expectedByAddress = {};
    const add = (addr, amt) => {
      if (!addr) return;
      expectedByAddress[addr] = (expectedByAddress[addr] || 0) + amt;
    };
    add(treasuryWallet, treasuryExpected);
    add(devWallet, devExpected);
    add(marketingWallet, marketingExpected);
    add(prevOwnerWallet, ownerExpected);

    for (const [addr, expected] of Object.entries(expectedByAddress)) {
      if (!closeEnough(findAmt(addr), expected)) {
        return { ok: false, reason: `AMOUNT_MISMATCH_FOR_${addr.slice(0, 6)}` };
      }
    }
    if (!prevOwnerWallet || findAmt(prevOwnerWallet) <= 0) return { ok: false, reason: "PREV_OWNER_MISMATCH" };
  }

  return { ok: true };
}
