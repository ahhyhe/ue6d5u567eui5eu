import { loadSlots, pendingStore } from "./utils/blobs.js";

export default async () => {
  try {
    const slots = await loadSlots();

    // attach pending-image metadata (not the raw image bytes — keep the
    // main state payload small) so the frontend knows what's in review
    const pStore = pendingStore();
    const { blobs } = await pStore.list();
    const pendingMeta = {};
    for (const b of blobs) {
      const meta = await pStore.get(b.key, { type: "json" });
      if (meta) pendingMeta[b.key] = { submittedBy: meta.submittedBy, submittedAt: meta.submittedAt };
    }

    return new Response(JSON.stringify({ slots, pending: pendingMeta }), {
      headers: { "content-type": "application/json" },
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: e.message }), {
      status: 500,
      headers: { "content-type": "application/json" },
    });
  }
};

export const config = { path: "/api/slots" };
