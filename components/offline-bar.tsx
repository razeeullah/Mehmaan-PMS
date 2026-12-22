"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  getOutbox,
  getSnapshot,
  saveSnapshot,
  setActiveOfflineContext,
  setOutbox,
  type OfflineSnapshot,
  type OutboxItem,
} from "@/lib/offline-store";

type ConflictItem = {
  id: string;
  summary: string;
  conflictReason: string;
};

export function OfflineBar({
  hotelId,
  userId,
  userName,
}: {
  hotelId: string;
  userId: string;
  userName: string;
}) {
  const router = useRouter();
  const [online, setOnline] = useState(true);
  const [outbox, setLocalOutbox] = useState<OutboxItem[]>([]);
  const [snap, setSnap] = useState<OfflineSnapshot | null>(null);
  const [conflicts, setConflicts] = useState<ConflictItem[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState("");
  const [showQueue, setShowQueue] = useState(false);
  const [targetRoomByConflict, setTargetRoomByConflict] = useState<Record<string, string>>({});
  const [cancelReasonByConflict, setCancelReasonByConflict] = useState<Record<string, string>>({});

  const refreshLocal = useCallback(() => {
    setLocalOutbox(getOutbox(hotelId, userId));
    setSnap(getSnapshot(hotelId, userId));
  }, [hotelId, userId]);

  const fetchSnapshot = useCallback(async () => {
    if (typeof navigator !== "undefined" && !navigator.onLine) return;
    try {
      const res = await fetch("/api/offline/snapshot");
      if (!res.ok) return;
      const data = await res.json();
      saveSnapshot(data);
      setSnap(data);
      setConflicts(data.conflicts || []);
    } catch {}
  }, []);

  const syncNow = useCallback(async () => {
    const items = getOutbox(hotelId, userId);
    if (!items.length || (typeof navigator !== "undefined" && !navigator.onLine)) return;
    setSyncing(true); setSyncMsg("");
    try {
      const res = await fetch("/api/offline/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data.results)) {
        const doneKeys = new Set(
          data.results
            .filter((r: { status: string }) => ["synced", "replayed", "conflict", "denied"].includes(r.status))
            .map((r: { idempotencyKey: string }) => r.idempotencyKey)
        );
        const remaining = items.filter((i) => !doneKeys.has(i.idempotencyKey));
        setOutbox(hotelId, userId, remaining);
        const conflictCount = data.results.filter((r: { status: string }) => r.status === "conflict").length;
        setSyncMsg(
          conflictCount > 0
            ? `Synced ${doneKeys.size - conflictCount} item(s); ${conflictCount} conflict(s) need review.`
            : `Synced ${doneKeys.size} offline change(s).`
        );
        await fetchSnapshot();
        router.refresh();
      }
    } catch {}
    setSyncing(false);
  }, [hotelId, userId, fetchSnapshot, router]);

  useEffect(() => {
    setActiveOfflineContext(hotelId, userId, userName);
    setOnline(typeof navigator !== "undefined" ? navigator.onLine : true);
    refreshLocal();
    fetchSnapshot();

    const onOnline = () => { setOnline(true); syncNow(); };
    const onOffline = () => { setOnline(false); };
    const onUpdate = () => refreshLocal();

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    window.addEventListener("mehmaan-offline-update", onUpdate);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("mehmaan-offline-update", onUpdate);
    };
  }, [hotelId, userId, userName, refreshLocal, fetchSnapshot, syncNow]);

  const syncedTime = snap?.syncedAt ? snap.syncedAt.slice(11, 16) : "—";

  return (
    <div className="no-print" style={{ display: "grid", gap: 10, marginBottom: 16 }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 10,
          flexWrap: "wrap",
          padding: "8px 14px",
          borderRadius: 12,
          fontSize: 13,
          background: !online ? "#fff3e0" : outbox.length > 0 ? "#fbf5e6" : "#eef5f0",
          border: `1px solid ${!online ? "#f3c78b" : "var(--line)"}`,
        }}
      >
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <span className={`badge ${!online ? "warn" : ""}`}>
            {!online ? `Offline — ${outbox.length} waiting to sync` : "Online"}
          </span>
          <span className="hint">Last synced: {syncedTime}</span>
          {!online && (
            <span className="hint">· Refunds, exports &amp; settings internet anay par honge</span>
          )}
          {syncMsg && <strong style={{ color: "var(--green2)" }}>{syncMsg}</strong>}
        </div>
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          {outbox.length > 0 && (
            <>
              <button type="button" className="mini" onClick={() => setShowQueue(!showQueue)}>
                {showQueue ? "Hide queue" : `Queue (${outbox.length})`}
              </button>
              {online && (
                <button type="button" className="mini primary-mini" disabled={syncing} onClick={syncNow}>
                  {syncing ? "Syncing…" : "Sync Now"}
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {showQueue && outbox.length > 0 && (
        <div className="card" style={{ padding: 14 }}>
          <h3 style={{ margin: "0 0 8px" }}>Offline Outbox Queue ({outbox.length})</h3>
          <div style={{ display: "grid", gap: 6 }}>
            {outbox.map((item) => (
              <div key={item.idempotencyKey} style={{ display: "flex", justifyContent: "space-between", fontSize: 13, padding: "6px 8px", background: "#f6f8f6", borderRadius: 8 }}>
                <span><strong>{item.type}</strong> · {item.label}</span>
                <span className="hint">{item.clientTimestamp.slice(11, 16)} · Queued</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {conflicts.length > 0 && (
        <div className="error" style={{ display: "grid", gap: 10 }}>
          <strong>Sync Conflict Inbox ({conflicts.length}) — Human review required:</strong>
          {conflicts.map((c) => (
            <div key={c.id} style={{ background: "#fff", color: "var(--ink)", padding: 10, borderRadius: 10, display: "grid", gap: 8 }}>
              <div><strong>{c.summary}</strong> — <span style={{ color: "var(--red)" }}>{c.conflictReason}</span></div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                <select
                  style={{ width: "auto" }}
                  value={targetRoomByConflict[c.id] || snap?.rooms[0]?.id || ""}
                  onChange={(e) => setTargetRoomByConflict({ ...targetRoomByConflict, [c.id]: e.target.value })}
                >
                  {(snap?.rooms || []).filter((r) => !r.maintenance).map((r) => (
                    <option key={r.id} value={r.id}>Room {r.number} ({r.housekeeping})</option>
                  ))}
                </select>
                <button
                  type="button"
                  className="mini primary-mini"
                  onClick={async () => {
                    const targetRoomId = targetRoomByConflict[c.id] || snap?.rooms[0]?.id;
                    await fetch(`/api/offline/conflicts/${c.id}`, {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ action: "reassign", targetRoomId }),
                    });
                    await fetchSnapshot();
                    router.refresh();
                  }}
                >
                  Reassign Room
                </button>
                <input
                  style={{ maxWidth: 200 }}
                  placeholder="Cancel reason…"
                  value={cancelReasonByConflict[c.id] || ""}
                  onChange={(e) => setCancelReasonByConflict({ ...cancelReasonByConflict, [c.id]: e.target.value })}
                />
                <button
                  type="button"
                  className="mini danger"
                  onClick={async () => {
                    const reason = cancelReasonByConflict[c.id] || "";
                    if (!reason.trim()) return;
                    await fetch(`/api/offline/conflicts/${c.id}`, {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ action: "cancel", reason }),
                    });
                    await fetchSnapshot();
                    router.refresh();
                  }}
                >
                  Cancel with Reason
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
