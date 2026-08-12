import { loadSlots, saveSlots, pendingStore } from "./utils/blobs.js";
import { verifyWalletSignature } from "./utils/verify.js";

const ADMIN_WALLET = process.env.ADMIN_WALLET || "BKaAwYwzwpmCWpt498XfXT89Y4tdgVpzAhemjHbMFB8A";

export default async (req) => {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  try {
    const { walletPubkeyStr, signature, message, slotId, action } = await req.json();
    if (!walletPubkeyStr || !signature || !message || !slotId || !action) {
      return json({ error: "Missing fields" }, 400);
    }
    if (action !== "approve" && action !== "reject") return json({ error: "Bad action" }, 400);
    if (!ADMIN_WALLET) return json({ error: "Server not configured — missing ADMIN_WALLET" }, 500);
    if (walletPubkeyStr !== ADMIN_WALLET) return json({ error: "Not the admin wallet" }, 403);

    const expectedPrefix = `moderate:${slotId}:${action}:${walletPubkeyStr}:`;
    if (!message.startsWith(expectedPrefix)) return json({ error: "Message mismatch" }, 400);
    const ts = Number(message.slice(expectedPrefix.length));
    if (!ts || Math.abs(Date.now() - ts) > 5 * 60 * 1000) return json({ error: "Signed message expired" }, 400);

    if (!verifyWalletSignature(walletPubkeyStr, message, signature)) {
      return json({ error: "Signature does not match wallet" }, 401);
    }

    const pStore = pendingStore();
    const pending = await pStore.get(slotId, { type: "json" });
    if (!pending) return json({ error: "Nothing pending for that slot" }, 404);

    const slots = await loadSlots();
    const slot = slots[slotId];
    if (!slot) return json({ error: "Unknown slot" }, 400);

    if (action === "approve") {
      slots[slotId] = { ...slot, content: pending.image, pendingStatus: "none", updatedAt: Date.now() };
    } else {
      slots[slotId] = { ...slot, pendingStatus: "none" };
    }
    await saveSlots(slots);
    await pStore.delete(slotId);

    return json({ ok: true });
  } catch (e) {
    return json({ error: e.message }, 500);
  }
};

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json" } });
}

export const config = { path: "/api/moderate" };
