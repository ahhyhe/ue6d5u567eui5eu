import { getStore } from "@netlify/blobs";
import { RAW_SLOTS } from "../../../shared/slotDefs.js";

export function slotsStore() {
  return getStore("slots-state");
}
export function pendingStore() {
  return getStore("pending-images");
}
export function txStore() {
  return getStore("processed-tx");
}

const STATE_KEY = "state";

export async function loadSlots() {
  const store = slotsStore();
  const existing = await store.get(STATE_KEY, { type: "json" });
  if (existing) return existing;

  const fresh = {};
  RAW_SLOTS.forEach((s) => {
    fresh[s.id] = {
      content: s.content,
      owner: null,
      price: s.price,
      takes: 0,
      updatedAt: Date.now(),
      pendingStatus: "none",
    };
  });
  await store.setJSON(STATE_KEY, fresh);
  return fresh;
}

export async function saveSlots(state) {
  await slotsStore().setJSON(STATE_KEY, state);
}

export function slotDef(id) {
  return RAW_SLOTS.find((s) => s.id === id) || null;
}
