"use client";

import { useState } from "react";
import Link from "next/link";
import { money } from "@/lib/core";
import type { InboxThread } from "@/lib/whatsapp-journey";
import type { WhatsAppHold } from "@/lib/db";

type InboxData = {
  metaConfigured: boolean;
  automationEnabled: boolean;
  holdMinutes: number;
  holds: WhatsAppHold[];
  threads: InboxThread[];
};

export function WhatsAppInbox({
  initialInbox,
  userRole,
}: {
  initialInbox: InboxData;
  userRole: string;
}) {
  const [inbox, setInbox] = useState<InboxData>(initialInbox);
  const [selectedPhone, setSelectedPhone] = useState<string>(
    initialInbox.threads[0]?.normalizedPhone || ""
  );
  const [replyText, setReplyText] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  // Simulator
  const [simPhone, setSimPhone] = useState("03000000099");
  const [simName, setSimName] = useState("Test Guest");
  const [simText, setSimText] = useState("");

  // Deposit confirmation method
  const [depMethod, setDepMethod] = useState("JazzCash");

  const activeThread =
    inbox.threads.find((t) => t.normalizedPhone === selectedPhone) || inbox.threads[0] || null;

  async function refresh() {
    const res = await fetch("/api/whatsapp/inbox");
    const data = await res.json();
    if (res.ok && data.inbox) {
      setInbox(data.inbox);
      if (!selectedPhone && data.inbox.threads[0]) {
        setSelectedPhone(data.inbox.threads[0].normalizedPhone);
      }
    }
  }

  async function postAction(payload: Record<string, unknown>, successMsg: string) {
    setBusy(true);
    setErr("");
    setMsg("");
    try {
      const res = await fetch("/api/whatsapp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Action failed.");
      setMsg(successMsg);
      await refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Action failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Status & Kill Switch Banner */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="text-sm font-bold text-slate-900">
            Meta WhatsApp Cloud API:{" "}
            {inbox.metaConfigured ? (
              <span className="text-emerald-700">Connected</span>
            ) : (
              <span className="text-amber-700">Not Configured — Using Human-Approved wa.me Fallback</span>
            )}
          </div>
          <p className="text-xs text-slate-600">
            Hold duration: {inbox.holdMinutes} min · See{" "}
            <code>docs/WHATSAPP_SETUP.md</code> for Meta Business &amp; webhook setup.
          </p>
        </div>
        {userRole === "OWNER" && (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              postAction(
                { action: "kill_switch", enabled: !inbox.automationEnabled },
                `Automation ${!inbox.automationEnabled ? "enabled" : "disabled (Kill Switch)"}.`
              )
            }
            className={`rounded-lg px-4 py-2 text-xs font-bold text-white ${
              inbox.automationEnabled ? "bg-rose-700 hover:bg-rose-800" : "bg-emerald-700 hover:bg-emerald-800"
            }`}
          >
            {inbox.automationEnabled ? "Owner Kill Switch: Disable Automation" : "Re-enable Automation"}
          </button>
        )}
      </div>

      {err && <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-800">{err}</div>}
      {msg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-900">{msg}</div>}

      {/* Synthetic Message Simulator */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!simText.trim()) return;
          postAction(
            { action: "simulate_inbound", phone: simPhone, guestName: simName, text: simText },
            "Simulated inbound message processed."
          ).then(() => setSimText(""));
        }}
        className="flex flex-wrap items-end gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs"
      >
        <div>
          <label className="block font-semibold text-slate-700">Simulate Guest Phone</label>
          <input
            value={simPhone}
            onChange={(e) => setSimPhone(e.target.value)}
            className="mt-1 w-36 rounded border border-slate-300 bg-white px-2 py-1.5"
          />
        </div>
        <div>
          <label className="block font-semibold text-slate-700">Name</label>
          <input
            value={simName}
            onChange={(e) => setSimName(e.target.value)}
            className="mt-1 w-32 rounded border border-slate-300 bg-white px-2 py-1.5"
          />
        </div>
        <div className="flex-1 min-w-[200px]">
          <label className="block font-semibold text-slate-700">Incoming Message (Test Inquiry / Complaint)</label>
          <input
            value={simText}
            onChange={(e) => setSimText(e.target.value)}
            placeholder="e.g. Room available 2026-12-28 to 2026-12-30 for 2 guests?"
            className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-1.5"
          />
        </div>
        <button type="submit" disabled={busy} className="rounded-lg bg-slate-900 px-3 py-2 font-bold text-white">
          Simulate Inbound
        </button>
      </form>

      {/* Unified Inbox Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Left: Conversations */}
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="mb-3 text-sm font-bold text-slate-900">
            Unified Inbox ({inbox.threads.length})
          </h2>
          <div className="space-y-2">
            {inbox.threads.map((t) => (
              <button
                key={t.normalizedPhone}
                type="button"
                onClick={() => setSelectedPhone(t.normalizedPhone)}
                className={`w-full rounded-lg border p-3 text-left text-xs ${
                  activeThread?.normalizedPhone === t.normalizedPhone
                    ? "border-slate-900 bg-slate-50"
                    : "border-slate-200 bg-white hover:bg-slate-50"
                }`}
              >
                <div className="flex items-center justify-between font-bold text-slate-900">
                  <span>{t.guestName}</span>
                  {t.pendingApprovalCount > 0 && (
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] text-amber-900">
                      {t.pendingApprovalCount} approval
                    </span>
                  )}
                </div>
                <div className="mt-0.5 text-slate-500">
                  {t.phone} {t.roomNumber ? `· Rm ${t.roomNumber}` : ""}
                </div>
                {t.humanTakeover && (
                  <span className="mt-1 inline-block rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-800">
                    Human Takeover
                  </span>
                )}
                {t.activeHold && (
                  <span className="mt-1 ml-1 inline-block rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-bold text-sky-800">
                    Active Hold
                  </span>
                )}
              </button>
            ))}
            {inbox.threads.length === 0 && (
              <p className="text-xs text-slate-500">No conversations yet.</p>
            )}
          </div>
        </div>

        {/* Right: Active Thread */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 lg:col-span-2">
          {activeThread ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900">{activeThread.guestName}</h3>
                  <div className="text-xs text-slate-600">
                    {activeThread.phone}
                    {activeThread.reservationId && (
                      <>
                        {" · "}
                        <Link href={`/reservations`} className="underline">
                          Booking ({activeThread.reservationStatus}, Rm {activeThread.roomNumber})
                        </Link>
                        {" · Balance: "}
                        <strong>{money(activeThread.balancePaisa)}</strong>
                      </>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    postAction(
                      { action: "takeover", phone: activeThread.phone, takeover: !activeThread.humanTakeover },
                      activeThread.humanTakeover ? "Automation resumed." : "Human takeover active."
                    )
                  }
                  className="rounded-lg border border-slate-800 px-3 py-1.5 text-xs font-bold text-slate-900"
                >
                  {activeThread.humanTakeover ? "Resume Automation" : "Take Over"}
                </button>
              </div>

              {/* Active Hold Card */}
              {activeThread.activeHold && (
                <div className="rounded-lg border border-sky-200 bg-sky-50 p-3 text-xs">
                  <div className="font-bold text-sky-900">
                    Active Room Hold: {activeThread.activeHold.checkIn} → {activeThread.activeHold.checkOut} · Total{" "}
                    {money(activeThread.activeHold.totalPaisa)} (Deposit {money(activeThread.activeHold.depositAmountPaisa)})
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <select
                      value={depMethod}
                      onChange={(e) => setDepMethod(e.target.value)}
                      className="rounded border border-slate-300 bg-white px-2 py-1"
                    >
                      <option value="JazzCash">JazzCash</option>
                      <option value="Easypaisa">Easypaisa</option>
                      <option value="Bank transfer">Bank / Raast</option>
                      <option value="Cash">Cash</option>
                    </select>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        postAction(
                          {
                            action: "confirm_deposit",
                            holdId: activeThread.activeHold!.id,
                            paymentMethod: depMethod,
                          },
                          "Deposit confirmed & reservation created!"
                        )
                      }
                      className="rounded bg-emerald-700 px-3 py-1.5 font-bold text-white"
                    >
                      Confirm Deposit → Create Reservation
                    </button>
                  </div>
                </div>
              )}

              {/* Messages */}
              <div className="max-h-96 space-y-2 overflow-y-auto">
                {activeThread.messages.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-lg border p-3 text-xs ${
                      m.direction === "inbound"
                        ? "border-slate-200 bg-slate-50"
                        : m.needsApproval === 1
                        ? "border-amber-300 bg-amber-50"
                        : "border-emerald-200 bg-emerald-50/40"
                    }`}
                  >
                    <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500">
                      <span>
                        <strong>{m.direction === "inbound" ? "Guest" : "Hotel / AI"}</strong> · {m.template} ({m.status})
                      </span>
                      <span>{m.createdAt.slice(0, 16).replace("T", " ")}</span>
                    </div>
                    <pre className="whitespace-pre-wrap font-sans text-slate-800">{m.message}</pre>
                    {m.needsApproval === 1 && (
                      <div className="mt-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            postAction({ action: "approve_draft", logId: m.id }, "Draft approved & sent.")
                          }
                          className="rounded bg-amber-700 px-3 py-1 font-bold text-white"
                        >
                          Approve &amp; Send
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Manual Reply */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!replyText.trim()) return;
                  postAction(
                    { action: "reply", phone: activeThread.phone, message: replyText },
                    "Human reply sent (automation paused)."
                  ).then(() => setReplyText(""));
                }}
                className="flex gap-2 border-t border-slate-100 pt-3"
              >
                <input
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Write manual reply (pauses AI)..."
                  className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
                <button type="submit" disabled={busy} className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white">
                  Send Reply
                </button>
              </form>
            </div>
          ) : (
            <p className="text-xs text-slate-500">Select a conversation or simulate an inbound message above.</p>
          )}
        </div>
      </div>
    </div>
  );
}
