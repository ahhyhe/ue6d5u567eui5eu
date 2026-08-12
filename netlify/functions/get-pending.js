import { pendingStore } from "./utils/blobs.js";
import { verifyWalletSignature } from "./utils/verify.js";

const ADMIN_WALLET = process.env.ADMIN_WALLET || "BKaAwYwzwpmCWpt498XfXT89Y4tdgVpzAhemjHbMFB8A";

export default async (req) => {
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  try {
    const { walletPubkeyStr, signature, message } = await req.json();
    if (!walletPubkeyStr || !signature || !message) return json({ error: "Missing fields" }, 400);
    if (!ADMIN_WALLET) return json({ error: "Server not configured — missing ADMIN_WALLET" }, 500);
    if (walletPubkeyStr !== ADMIN_WALLET) return json({ error: "Not the admin wallet" }, 403);

    const expectedPrefix = `moderation-queue:${walletPubkeyStr}:`;
    if (!message.startsWith(expectedPrefix)) return json({ error: "Message mismatch" }, 400);
    const ts = Number(message.slice(expectedPrefix.length));
    if (!ts || Math.abs(Date.now() - ts) > 5 * 60 * 1000) return json({ error: "Signed message expired" }, 400);

    if (!verifyWalletSignature(walletPubkeyStr, message, signature)) {
      return json({ error: "Signature does not match wallet" }, 401);
    }

    const store = pendingStore();
    const { blobs } = await store.list();
    const items = [];
    for (const b of blobs) {
      const item = await store.get(b.key, { type: "json" });
      if (item) items.push({ slotId: b.key, ...item });
    }

    return json({ ok: true, items });
  } catch (e) {
    return json({ error: e.message }, 500);
  }
};

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json" } });
}

export const config = { path: "/api/get-pending" };
