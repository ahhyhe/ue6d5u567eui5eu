const LAMPORTS_PER_SOL = 1_000_000_000;

const TREASURY_WALLET = process.env.TREASURY_WALLET || "MF9bAAQFFeybSjXjJARQCauMQnEeqfd26CLiXaYmXvB";
const DEV_WALLET = process.env.DEV_WALLET || "MF9bAAQFFeybSjXjJARQCauMQnEeqfd26CLiXaYmXvB";
const MARKETING_WALLET = process.env.MARKETING_WALLET || "MF9bAAQFFeybSjXjJARQCauMQnEeqfd26CLiXaYmXvB";
const RESALE_MULTIPLIER = 2;

export default async (req) => {
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "POST only" }), { status: 405 });
  }
  try {
    // Imports happen inside the try/catch (not as static top-of-file
    // imports) on purpose: if loading @solana/web3.js or any dependency
    // fails for any reason, this turns what would otherwise be an
    // uncaught 502 with no useful message into a normal, logged, JSON
    // error response we can actually read.
    let loadSlots, saveSlots, slotDef, txStore, verifyClaimPayment;
    try {
      ({ loadSlots, saveSlots, slotDef, txStore } = await import("./utils/blobs.js"));
      ({ verifyClaimPayment } = await import("./utils/verify.js"));
    } catch (importErr) {
      console.error("claim.js: failed to load dependencies", importErr);
      return json({ error: "Server dependency failed to load: " + importErr.message }, 500);
    }

    const body = await req.json();
    const { slotId, walletPubkeyStr, signature } = body;
    if (!slotId || !walletPubkeyStr || !signature) {
      return json({ error: "Missing slotId, walletPubkeyStr, or signature" }, 400);
    }
    if (!TREASURY_WALLET || !DEV_WALLET || !MARKETING_WALLET) {
      return json({ error: "Server not configured — missing treasury/dev/marketing wallet env vars" }, 500);
    }

    const def = slotDef(slotId);
    if (!def) return json({ error: "Unknown slot" }, 400);

    // dedupe — never apply the same signature twice
    const tStore = txStore();
    const already = await tStore.get(signature, { type: "json" });
    if (already) return json({ error: "Transaction already processed" }, 409);

    const slots = await loadSlots();
    const current = slots[slotId];
    if (!current) return json({ error: "Slot state missing" }, 500);

    const isResale = !!current.owner;
    if (isResale && current.owner === walletPubkeyStr) {
      return json({ error: "You already own this slot" }, 400);
    }
    const action = isResale ? "take" : "claim";
    const priceSol = current.price;
    const totalSol = isResale ? priceSol * RESALE_MULTIPLIER : priceSol;
    const expectedLamports = Math.round(totalSol * LAMPORTS_PER_SOL);

    const verdict = await verifyClaimPayment({
      signature,
      walletPubkeyStr,
      slotId,
      action,
      expectedLamports,
      isResale,
      treasuryWallet: TREASURY_WALLET,
      devWallet: DEV_WALLET,
      marketingWallet: MARKETING_WALLET,
      prevOwnerWallet: current.owner,
    });

    if (!verdict.ok) {
      return json({ error: "Payment could not be verified", reason: verdict.reason }, 400);
    }

    // update state — the previous owner was already paid directly on-chain
    // in the same transaction, no separate payout bookkeeping needed
    slots[slotId] = {
      ...current,
      owner: walletPubkeyStr,
      price: totalSol,
      takes: current.takes + 1,
      updatedAt: Date.now(),
      pendingStatus: "none",
    };
    await saveSlots(slots);
    await tStore.setJSON(signature, { slotId, walletPubkeyStr, action, at: Date.now() });

    return json({ ok: true, slot: slots[slotId] });
  } catch (e) {
    console.error("claim.js: unhandled error", e);
    return json({ error: e.message || String(e) }, 500);
  }
};

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json" } });
}

export const config = { path: "/api/claim" };
