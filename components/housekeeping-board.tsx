"use client";

import { useEffect, useState } from "react";
import { HK_LABELS, type HkLang } from "@/lib/hk-i18n";
import type { HkRoomCard, HousekeepingBoardData } from "@/lib/housekeeping";
import { queueOfflineAction } from "@/lib/offline-store";

type Props = {
  initialBoard: HousekeepingBoardData;
  userRole: string;
  userName: string;
};

async function compressPhoto(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = url;
    });
    const maxW = 800;
    const scale = Math.min(1, maxW / img.width);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    const ctx = canvas.getContext("2d");
    ctx?.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.65);
  } finally {
    URL.revokeObjectURL(url);
  }
}

const STATUS_STYLES: Record<HkRoomCard["housekeeping"], string> = {
  dirty: "border-l-8 border-l-rose-600 bg-rose-50/40",
  cleaning: "border-l-8 border-l-amber-500 bg-amber-50/40",
  clean: "border-l-8 border-l-sky-600 bg-sky-50/40",
  inspected: "border-l-8 border-l-emerald-600 bg-emerald-50/40",
};

export function HousekeepingBoard({ initialBoard, userRole, userName }: Props) {
  const [board, setBoard] = useState<HousekeepingBoardData>(initialBoard);
  const [lang, setLang] = useState<HkLang>("ur-Latn");
  const [tab, setTab] = useState<"board" | "maintenance" | "lost" | "report">("board");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [isOffline, setIsOffline] = useState(false);

  // Shared-device staff switcher
  const [activeStaff, setActiveStaff] = useState<{ id: string | null; name: string }>({
    id: null,
    name: userName,
  });
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pinStaffId, setPinStaffId] = useState(initialBoard.staff[0]?.id || "");
  const [pinInput, setPinInput] = useState("");
  const [newStaffName, setNewStaffName] = useState("");
  const [newStaffPin, setNewStaffPin] = useState("");

  // Maintenance modal
  const [maintRoom, setMaintRoom] = useState<HkRoomCard | null>(null);
  const [maintCat, setMaintCat] = useState("plumbing");
  const [maintDesc, setMaintDesc] = useState("");
  const [maintOoor, setMaintOoor] = useState(false);
  const [maintPhoto, setMaintPhoto] = useState<string | null>(null);

  // Lost & Found modal
  const [lfRoom, setLfRoom] = useState<HkRoomCard | null>(null);
  const [lfItem, setLfItem] = useState("");
  const [lfNotes, setLfNotes] = useState("");
  const [lfPhoto, setLfPhoto] = useState<string | null>(null);

  useEffect(() => {
    const saved = localStorage.getItem("mehmaan_hk_lang") as HkLang | null;
    if (saved && HK_LABELS[saved]) setLang(saved);
    const updateOnline = () => setIsOffline(!navigator.onLine);
    updateOnline();
    window.addEventListener("online", updateOnline);
    window.addEventListener("offline", updateOnline);
    return () => {
      window.removeEventListener("online", updateOnline);
      window.removeEventListener("offline", updateOnline);
    };
  }, []);

  function changeLang(next: HkLang) {
    setLang(next);
    localStorage.setItem("mehmaan_hk_lang", next);
  }

  async function refresh() {
    if (!navigator.onLine) return;
    const res = await fetch("/api/housekeeping/board");
    const data = await res.json();
    if (res.ok && data.board) setBoard(data.board);
  }

  async function updateStatus(card: HkRoomCard, status: HkRoomCard["housekeeping"]) {
    setErr("");
    setMsg("");
    if (!navigator.onLine) {
      queueOfflineAction("housekeeping", `Room ${card.number} → ${status}`, {
        roomId: card.roomId,
        status,
      });
      setBoard((prev) => ({
        ...prev,
        cards: prev.cards.map((c) => (c.roomId === card.roomId ? { ...c, housekeeping: status } : c)),
      }));
      setMsg(`Offline queued: Room ${card.number} → ${status}`);
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/housekeeping/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roomId: card.roomId,
          status,
          staffId: activeStaff.id,
          staffName: activeStaff.name,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed.");
      setMsg(`Room ${card.number} → ${t.status[status]}`);
      await refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Update failed.");
    } finally {
      setBusy(false);
    }
  }

  async function claimRoom(card: HkRoomCard) {
    setBusy(true);
    setErr("");
    try {
      const res = await fetch("/api/housekeeping/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "claim",
          roomId: card.roomId,
          staffId: activeStaff.id,
          staffName: activeStaff.name,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Claim failed.");
      await refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Claim failed.");
    } finally {
      setBusy(false);
    }
  }

  async function assignRoom(roomId: string, staffId: string) {
    setBusy(true);
    try {
      await fetch("/api/housekeeping/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "assign", roomId, staffId: staffId || null }),
      });
      await refresh();
    } finally {
      setBusy(false);
    }
  }

  async function switchStaffByPin(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    const res = await fetch("/api/housekeeping/staff", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "verify_pin", staffId: pinStaffId, pin: pinInput }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error || "Wrong PIN");
      return;
    }
    setActiveStaff({ id: data.staff.id, name: data.staff.name });
    setPinInput("");
    setPinModalOpen(false);
    setMsg(`Switched active staff to ${data.staff.name}`);
  }

  async function addStaffMember(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    const res = await fetch("/api/housekeeping/staff", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "create", name: newStaffName, pin: newStaffPin }),
    });
    const data = await res.json();
    if (!res.ok) {
      setErr(data.error || "Could not add staff");
      return;
    }
    setNewStaffName("");
    setNewStaffPin("");
    await refresh();
  }

  async function submitMaintenance(e: React.FormEvent) {
    e.preventDefault();
    if (!maintRoom) return;
    setBusy(true);
    setErr("");
    try {
      const res = await fetch("/api/housekeeping/maintenance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          roomId: maintRoom.roomId,
          category: maintCat,
          description: maintDesc,
          markOutOfOrder: maintOoor,
          photoData: maintPhoto,
          reportedByName: activeStaff.name,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to report issue.");
      setMaintRoom(null);
      setMaintDesc("");
      setMaintOoor(false);
      setMaintPhoto(null);
      setMsg(`Maintenance reported on Room ${maintRoom.number}`);
      await refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed.");
    } finally {
      setBusy(false);
    }
  }

  async function submitLostFound(e: React.FormEvent) {
    e.preventDefault();
    if (!lfRoom) return;
    setBusy(true);
    setErr("");
    try {
      const res = await fetch("/api/housekeeping/lost-found", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          roomId: lfRoom.roomId,
          roomNumber: lfRoom.number,
          item: lfItem,
          notes: lfNotes,
          photoData: lfPhoto,
          foundByName: activeStaff.name,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to log item.");
      setLfRoom(null);
      setLfItem("");
      setLfNotes("");
      setLfPhoto(null);
      setMsg(`Lost & Found logged in Room ${lfRoom.number}`);
      await refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed.");
    } finally {
      setBusy(false);
    }
  }

  const t = HK_LABELS[lang];
  const isSupervisor = userRole !== "HOUSEKEEPING";

  return (
    <div dir={lang === "ur" ? "rtl" : "ltr"} className="space-y-4">
      {/* Header + Language + Staff Switcher */}
      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-bold text-slate-900">{t.title}</h1>
            <p className="text-xs text-slate-600">
              {board.hotelName} · {t.subtitle}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(["ur-Latn", "ur", "en"] as HkLang[]).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => changeLang(code)}
                className={`rounded-lg px-3 py-2 text-xs font-bold ${
                  lang === code
                    ? "bg-slate-900 text-white"
                    : "border border-slate-300 bg-white text-slate-700"
                }`}
              >
                {code === "ur-Latn" ? "Roman Urdu" : code === "ur" ? "اردو" : "English"}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          <div className="text-sm font-semibold text-slate-800">
            {t.staffActive}: <span className="text-emerald-700">{activeStaff.name}</span>
          </div>
          <button
            type="button"
            onClick={() => setPinModalOpen(!pinModalOpen)}
            className="rounded-lg border-2 border-slate-900 px-3 py-2 text-xs font-bold text-slate-900"
          >
            {t.switchStaff}
          </button>
        </div>

        {isOffline && (
          <div className="mt-2 rounded-lg bg-amber-100 px-3 py-2 text-xs font-bold text-amber-900">
            {t.offlineBadge}
          </div>
        )}
      </div>

      {/* Staff PIN Switcher / Add Staff */}
      {pinModalOpen && (
        <div className="rounded-xl border border-slate-300 bg-white p-4 space-y-4">
          <form onSubmit={switchStaffByPin} className="flex flex-wrap items-end gap-2">
            <div>
              <label className="block text-xs font-semibold">Staff</label>
              <select
                value={pinStaffId}
                onChange={(e) => setPinStaffId(e.target.value)}
                className="mt-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {board.staff.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold">PIN</label>
              <input
                type="password"
                inputMode="numeric"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="4-6 digit PIN"
                className="mt-1 w-32 rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <button type="submit" className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-bold text-white">
              Switch
            </button>
          </form>

          {isSupervisor && (
            <form onSubmit={addStaffMember} className="flex flex-wrap items-end gap-2 border-t border-slate-100 pt-3">
              <div>
                <label className="block text-xs font-semibold">Add Housekeeping Staff</label>
                <input
                  type="text"
                  value={newStaffName}
                  onChange={(e) => setNewStaffName(e.target.value)}
                  placeholder="Name (e.g. Bilal)"
                  className="mt-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold">Set PIN</label>
                <input
                  type="password"
                  inputMode="numeric"
                  value={newStaffPin}
                  onChange={(e) => setNewStaffPin(e.target.value)}
                  placeholder="1234"
                  className="mt-1 w-28 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <button type="submit" className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white">
                Add Staff
              </button>
            </form>
          )}
        </div>
      )}

      {/* Disagreement Alerts */}
      {board.alerts.length > 0 && (
        <div className="rounded-xl border-2 border-rose-400 bg-rose-50 p-4">
          <div className="text-sm font-bold text-rose-900">
            ⚠ {t.alertsTitle} ({board.alerts.length})
          </div>
          <ul className="mt-1.5 space-y-1 text-xs font-medium text-rose-800">
            {board.alerts.map((a) => (
              <li key={a.id}>• {a.message}</li>
            ))}
          </ul>
        </div>
      )}

      {err && <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm font-semibold text-rose-800">{err}</div>}
      {msg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">{msg}</div>}

      {/* Tabs */}
      <div className="grid grid-cols-4 gap-2">
        {(["board", "maintenance", "lost", "report"] as const).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`rounded-xl py-3 text-xs font-bold ${
              tab === k ? "bg-slate-900 text-white" : "border border-slate-300 bg-white text-slate-800"
            }`}
          >
            {k === "board"
              ? `${t.tabs.board} (${board.cards.length})`
              : k === "maintenance"
              ? `${t.tabs.maintenance} (${board.report.ticketsOpen})`
              : k === "lost"
              ? `${t.tabs.lostFound} (${board.lostFound.length})`
              : t.tabs.report}
          </button>
        ))}
      </div>

      {/* TAB 1: ROOMS BOARD */}
      {tab === "board" && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {board.cards.map((card) => (
            <div
              key={card.roomId}
              className={`rounded-xl border border-slate-200 bg-white p-4 shadow-sm ${STATUS_STYLES[card.housekeeping]}`}
            >
              <div className="flex items-start justify-between">
                <div>
                  <div className="text-3xl font-black tracking-tight text-slate-900">
                    {card.number}
                  </div>
                  <div className="text-xs font-semibold text-slate-600">
                    {card.roomTypeName} {card.floor ? `· Fl ${card.floor}` : ""}
                  </div>
                </div>
                <div className="text-right">
                  <span className="inline-block rounded-full bg-slate-900 px-3 py-1 text-xs font-bold text-white">
                    {t.status[card.housekeeping]}
                  </span>
                  {card.maintenance && (
                    <div className="mt-1 rounded bg-rose-700 px-2 py-0.5 text-[11px] font-bold text-white">
                      {t.outOfOrder}
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5">
                <span className="rounded bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-800">
                  {t.taskType[card.taskType]}
                </span>
                {card.arrivalTime && (
                  <span className="rounded bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-900">
                    {card.arrivalTime}
                  </span>
                )}
                {card.specialNotes.map((n) => (
                  <span key={n} className="rounded bg-purple-100 px-2.5 py-1 text-xs font-bold text-purple-900">
                    {n}
                  </span>
                ))}
              </div>

              {/* Assignment */}
              <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
                <span className="font-semibold text-slate-700">
                  {card.assignedStaffName ? `${t.assignedTo}: ${card.assignedStaffName}` : t.sharedPool}
                </span>
                {isSupervisor ? (
                  <select
                    value={card.assignedStaffId || ""}
                    onChange={(e) => assignRoom(card.roomId, e.target.value)}
                    className="rounded border border-slate-300 px-2 py-1 text-xs"
                  >
                    <option value="">{t.sharedPool}</option>
                    {board.staff.map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => claimRoom(card)}
                    className="rounded-lg border border-slate-800 px-3 py-1.5 font-bold text-slate-900"
                  >
                    {t.claimRoom}
                  </button>
                )}
              </div>

              {/* One-tap big touch buttons */}
              <div className="mt-3 grid grid-cols-1 gap-2">
                {card.housekeeping === "dirty" && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => updateStatus(card, "cleaning")}
                    className="w-full rounded-xl bg-amber-500 py-3.5 text-base font-black text-white shadow hover:bg-amber-600"
                  >
                    {t.actions.startClean}
                  </button>
                )}
                {(card.housekeeping === "dirty" || card.housekeeping === "cleaning") && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => updateStatus(card, "clean")}
                    className="w-full rounded-xl bg-sky-700 py-3.5 text-base font-black text-white shadow hover:bg-sky-800"
                  >
                    {t.actions.markClean}
                  </button>
                )}
                {card.housekeeping === "clean" && isSupervisor && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => updateStatus(card, "inspected")}
                    className="w-full rounded-xl bg-emerald-700 py-3.5 text-base font-black text-white shadow hover:bg-emerald-800"
                  >
                    {t.actions.markInspected}
                  </button>
                )}
                <div className="grid grid-cols-3 gap-2 pt-1">
                  {card.housekeeping !== "dirty" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => updateStatus(card, "dirty")}
                      className="rounded-lg border border-rose-300 py-2 text-xs font-bold text-rose-800"
                    >
                      {t.actions.markDirty}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setMaintRoom(card)}
                    className="rounded-lg border border-slate-300 py-2 text-xs font-bold text-slate-800"
                  >
                    {t.actions.reportMaint}
                  </button>
                  <button
                    type="button"
                    onClick={() => setLfRoom(card)}
                    className="rounded-lg border border-slate-300 py-2 text-xs font-bold text-slate-800"
                  >
                    {t.actions.logLost}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 2: MAINTENANCE */}
      {tab === "maintenance" && (
        <div className="space-y-3">
          {board.tickets.map((tk) => (
            <div key={tk.id} className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm font-bold text-slate-900">
                  Room {tk.roomNumber} · {tk.category.toUpperCase()} ({tk.status})
                </div>
                {isSupervisor && tk.status !== "done" && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch("/api/housekeeping/maintenance", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ action: "update_status", id: tk.id, status: "in_progress" }),
                        });
                        await refresh();
                      }}
                      className="rounded bg-amber-600 px-3 py-1 text-xs font-bold text-white"
                    >
                      In Progress
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch("/api/housekeeping/maintenance", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ action: "update_status", id: tk.id, status: "done" }),
                        });
                        await refresh();
                      }}
                      className="rounded bg-emerald-700 px-3 py-1 text-xs font-bold text-white"
                    >
                      Mark Done
                    </button>
                  </div>
                )}
              </div>
              <p className="mt-1 text-xs text-slate-700">{tk.description}</p>
              <p className="mt-1 text-[11px] text-slate-500">
                By {tk.reportedByName} {tk.markOutOfOrder ? "· Room blocked Out of Order" : ""}
              </p>
              {tk.photoData && (
                <img src={tk.photoData} alt="Maintenance" className="mt-2 max-h-40 rounded-lg border border-slate-200" />
              )}
            </div>
          ))}
          {board.tickets.length === 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
              No maintenance tickets.
            </div>
          )}
        </div>
      )}

      {/* TAB 3: LOST & FOUND */}
      {tab === "lost" && (
        <div className="space-y-3">
          {board.lostFound.map((lf) => (
            <div key={lf.id} className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between">
                <div className="text-sm font-bold text-slate-900">
                  Room {lf.roomNumber}: {lf.item} ({lf.status})
                </div>
                {isSupervisor && lf.status === "found" && (
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch("/api/housekeeping/lost-found", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ action: "claim", id: lf.id, status: "returned", claimedBy: "Guest" }),
                      });
                      await refresh();
                    }}
                    className="rounded bg-slate-900 px-3 py-1 text-xs font-bold text-white"
                  >
                    Mark Returned
                  </button>
                )}
              </div>
              <p className="mt-1 text-xs text-slate-600">
                Found by {lf.foundByName} {lf.notes ? `· ${lf.notes}` : ""}
              </p>
              {lf.photoData && (
                <img src={lf.photoData} alt="Lost item" className="mt-2 max-h-40 rounded-lg border border-slate-200" />
              )}
            </div>
          ))}
          {board.lostFound.length === 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
              No lost &amp; found items logged.
            </div>
          )}
        </div>
      )}

      {/* TAB 4: DAILY REPORT */}
      {tab === "report" && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <h2 className="text-base font-bold text-slate-900">Daily Housekeeping Report ({board.report.date})</h2>
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="rounded-lg bg-slate-50 p-3">
              <div className="text-xs text-slate-500">Avg Turnaround</div>
              <div className="text-xl font-bold">
                {board.report.avgTurnaroundMinutes != null ? `${board.report.avgTurnaroundMinutes} min` : "—"}
              </div>
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <div className="text-xs text-slate-500">Tickets Open</div>
              <div className="text-xl font-bold text-rose-700">{board.report.ticketsOpen}</div>
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <div className="text-xs text-slate-500">Tickets Done</div>
              <div className="text-xl font-bold text-emerald-700">{board.report.ticketsDone}</div>
            </div>
          </div>
          <div>
            <h3 className="mb-2 text-xs font-bold uppercase text-slate-600">Rooms Cleaned Today by Staff</h3>
            {board.report.cleanedByStaff.map((s) => (
              <div key={s.staffName} className="flex justify-between border-b border-slate-100 py-2 text-sm">
                <span>{s.staffName}</span>
                <strong>{s.count}</strong>
              </div>
            ))}
            {board.report.cleanedByStaff.length === 0 && (
              <p className="text-xs text-slate-500">No rooms marked clean yet today.</p>
            )}
          </div>
        </div>
      )}

      {/* Maintenance Modal */}
      {maintRoom && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={submitMaintenance} className="w-full max-w-md space-y-3 rounded-xl bg-white p-5">
            <h3 className="text-base font-bold">Report Issue — Room {maintRoom.number}</h3>
            <select
              value={maintCat}
              onChange={(e) => setMaintCat(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="plumbing">Plumbing</option>
              <option value="electrical">Electrical</option>
              <option value="ac_heating">AC / Heating</option>
              <option value="furniture">Furniture</option>
              <option value="other">Other</option>
            </select>
            <textarea
              required
              rows={3}
              value={maintDesc}
              onChange={(e) => setMaintDesc(e.target.value)}
              placeholder="Describe the issue..."
              className="w-full rounded-lg border border-slate-300 p-2.5 text-sm"
            />
            <input
              type="file"
              accept="image/*"
              capture="environment"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) setMaintPhoto(await compressPhoto(f));
              }}
              className="text-xs"
            />
            <label className="flex items-center gap-2 text-xs font-semibold">
              <input type="checkbox" checked={maintOoor} onChange={(e) => setMaintOoor(e.target.checked)} />
              Block room Out of Order
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setMaintRoom(null)} className="rounded-lg border px-3 py-2 text-sm">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-bold text-white">
                Submit
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Lost & Found Modal */}
      {lfRoom && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form onSubmit={submitLostFound} className="w-full max-w-md space-y-3 rounded-xl bg-white p-5">
            <h3 className="text-base font-bold">Lost &amp; Found — Room {lfRoom.number}</h3>
            <input
              required
              type="text"
              value={lfItem}
              onChange={(e) => setLfItem(e.target.value)}
              placeholder="Item found (e.g. Charger, Watch)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              value={lfNotes}
              onChange={(e) => setLfNotes(e.target.value)}
              placeholder="Notes (optional)"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="file"
              accept="image/*"
              capture="environment"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) setLfPhoto(await compressPhoto(f));
              }}
              className="text-xs"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setLfRoom(null)} className="rounded-lg border px-3 py-2 text-sm">
                Cancel
              </button>
              <button type="submit" disabled={busy} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-bold text-white">
                Log Item
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
