import { loadSlots, pendingStore } from "./utils/blobs.js";
import { verifyWalletSignature } from "./utils/verify.js";

const MAX_BYTES = 2 * 1024 * 1024; // 2MB raw image cap

export default async (req) => {
  if (req.method !== "POST") {
    return json({ error: "POST only" }, 405);
  }
  try {
    const body = await req.json();
    const { slotId, walletPubkeyStr, signature, message, imageDataUrl } = body;
    if (!slotId || !walletPubkeyStr || !signature || !message || !imageDataUrl) {
      return json({ error: "Missing required fields" }, 400);
    }
    if (!imageDataUrl.startsWith("data:image/")) {
      return json({ error: "Not an image" }, 400);
    }
    const approxBytes = Math.round((imageDataUrl.length * 3) / 4);
    if (approxBytes > MAX_BYTES) {
      return json({ error: `Image too large — keep it under ${Math.round(MAX_BYTES / 1024 / 1024)}MB` }, 400);
    }

    // message must be the exact one the client was told to sign, tied to
    // this slot and a recent timestamp, so a captured signature can't be
    // replayed against a different slot or reused much later
    const expectedPrefix = `submit-image:${slotId}:${walletPubkeyStr}:`;
    if (!message.startsWith(expectedPrefix)) return json({ error: "Message mismatch" }, 400);
    const ts = Number(message.slice(expectedPrefix.length));
    if (!ts || Math.abs(Date.now() - ts) > 5 * 60 * 1000) return json({ error: "Signed message expired" }, 400);

    if (!verifyWalletSignature(walletPubkeyStr, message, signature)) {
      return json({ error: "Signature does not match wallet" }, 401);
    }

    const slots = await loadSlots();
    const slot = slots[slotId];
    if (!slot) return json({ error: "Unknown slot" }, 400);
    if (slot.owner !== walletPubkeyStr) {
      return json({ error: "You don't own this slot" }, 403);
    }

    await pendingStore().setJSON(slotId, {
      image: imageDataUrl,
      submittedBy: walletPubkeyStr,
      submittedAt: Date.now(),
    });

    // reflect "pending" in slot state so the frontend can show a badge
    // without a second round trip
    slot.pendingStatus = "pending";
    const { saveSlots } = await import("./utils/blobs.js");
    await saveSlots(slots);

    return json({ ok: true });
  } catch (e) {
    return json({ error: e.message }, 500);
  }
};

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json" } });
}

export const config = { path: "/api/submit-image" };
