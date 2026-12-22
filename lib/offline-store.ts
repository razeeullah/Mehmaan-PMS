"use client";

export type OfflineActionType =
  | "checkin"
  | "checkout"
  | "walkin"
  | "folio_charge"
  | "folio_payment"
  | "housekeeping";

export type OutboxItem = {
  idempotencyKey: string;
  type: OfflineActionType;
  label: string;
  payload: Record<string, unknown>;
  clientTimestamp: string;
  userId: string;
  userName: string;
  deviceId: string;
};

export type OfflineSnapshot = {
  syncedAt: string;
  hotelId: string;
  hotelName: string;
  userId: string;
  userName: string;
  role: string;
  roomTypes: { id: string; name: string; baseRate: number }[];
  rooms: { id: string; number: string; roomTypeId: string; housekeeping: string; maintenance: boolean }[];
  reservations: {
    id: string;
    roomId: string;
    checkIn: string;
    checkOut: string;
    status: string;
    guestName: string;
    phone: string;
    balancePaisa: number;
  }[];
};

const ACTIVE_KEY = "mehmaan_active_ctx";

export function setActiveOfflineContext(hotelId: string, userId: string, userName: string) {
  if (typeof window === "undefined") return;
  localStorage.setItem(ACTIVE_KEY, JSON.stringify({ hotelId, userId, userName }));
}

export function getActiveOfflineContext(): { hotelId: string; userId: string; userName: string } | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(ACTIVE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function getDeviceId(): string {
  if (typeof window === "undefined") return "server";
  let id = localStorage.getItem("mehmaan_device_id");
  if (!id) {
    id = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : String(Date.now());
    localStorage.setItem("mehmaan_device_id", id);
  }
  return id;
}

function outboxKey(hotelId: string, userId: string) {
  return `mehmaan_outbox_${hotelId}_${userId}`;
}

function snapshotKey(hotelId: string, userId: string) {
  return `mehmaan_snapshot_${hotelId}_${userId}`;
}

export function notifyOfflineChange() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("mehmaan-offline-update"));
  }
}

export function getOutbox(hotelId: string, userId: string): OutboxItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(outboxKey(hotelId, userId));
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function setOutbox(hotelId: string, userId: string, items: OutboxItem[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem(outboxKey(hotelId, userId), JSON.stringify(items));
  notifyOfflineChange();
}

export function queueOfflineAction(
  type: OfflineActionType,
  label: string,
  payload: Record<string, unknown>
): OutboxItem | null {
  const ctx = getActiveOfflineContext();
  if (!ctx) return null;
  const item: OutboxItem = {
    idempotencyKey: typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
    type,
    label,
    payload,
    clientTimestamp: new Date().toISOString(),
    userId: ctx.userId,
    userName: ctx.userName,
    deviceId: getDeviceId(),
  };
  const current = getOutbox(ctx.hotelId, ctx.userId);
  setOutbox(ctx.hotelId, ctx.userId, [...current, item]);
  return item;
}

export function saveSnapshot(snap: OfflineSnapshot) {
  if (typeof window === "undefined") return;
  localStorage.setItem(snapshotKey(snap.hotelId, snap.userId), JSON.stringify(snap));
  notifyOfflineChange();
}

export function getSnapshot(hotelId: string, userId: string): OfflineSnapshot | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(snapshotKey(hotelId, userId));
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function clearTenantOfflineStorage(hotelId: string, userId: string) {
  if (typeof window === "undefined") return;
  localStorage.removeItem(outboxKey(hotelId, userId));
  localStorage.removeItem(snapshotKey(hotelId, userId));
  localStorage.removeItem(ACTIVE_KEY);
  notifyOfflineChange();
}
