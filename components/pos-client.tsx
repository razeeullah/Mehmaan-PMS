"use client";

import { useState } from "react";
import { money } from "@/lib/core";
import type { MenuItem, PosOrder } from "@/lib/db";

type RoomOption = {
  reservationId: string;
  roomNumber: string;
  guestFirstName: string;
};

export function PosClient({
  initialMenu,
  initialOrders,
  inHouseRooms,
  hotelName,
}: {
  initialMenu: MenuItem[];
  initialOrders: PosOrder[];
  inHouseRooms: RoomOption[];
  hotelName: string;
}) {
  const [menu, setMenu] = useState<MenuItem[]>(initialMenu);
  const [orders, setOrders] = useState<PosOrder[]>(initialOrders);
  const [rooms, setRooms] = useState<RoomOption[]>(inHouseRooms);
  const [tab, setTab] = useState<"pos" | "kot" | "menu">("pos");

  // Order builder
  const [orderType, setOrderType] = useState<"dine_in" | "room_service" | "takeaway">("dine_in");
  const [tableOrRoom, setTableOrRoom] = useState("Table 1");
  const [cart, setCart] = useState<Record<string, number>>({});

  // Charge to room / Settle
  const [chargeResMap, setChargeResMap] = useState<Record<string, string>>({});
  const [settleMethodMap, setSettleMethodMap] = useState<Record<string, string>>({});

  // New menu item
  const [newName, setNewName] = useState("");
  const [newCat, setNewCat] = useState("Main Course");
  const [newPriceRs, setNewPriceRs] = useState(500);
  const [newTaxCat, setNewTaxCat] = useState<"food" | "services">("food");

  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function refresh() {
    const res = await fetch("/api/pos");
    const data = await res.json();
    if (res.ok) {
      setMenu(data.menu);
      setOrders(data.orders);
      setRooms(data.inHouseRooms);
    }
  }

  async function postPos(payload: Record<string, unknown>, okText: string) {
    setBusy(true);
    setErr("");
    setMsg("");
    try {
      const res = await fetch("/api/pos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "POS action failed.");
      setMsg(okText);
      await refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "POS action failed.");
    } finally {
      setBusy(false);
    }
  }

  const cartItems = Object.entries(cart)
    .filter(([, qty]) => qty > 0)
    .map(([menuItemId, qty]) => ({ menuItemId, qty }));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Restaurant POS &amp; KOT</h1>
          <p className="text-xs text-slate-600">{hotelName} · Dine-in, Room Service &amp; Charge-to-Room</p>
        </div>
        <div className="flex gap-2">
          {(["pos", "kot", "menu"] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`rounded-lg px-3 py-2 text-xs font-bold ${
                tab === k ? "bg-slate-900 text-white" : "border bg-white text-slate-800"
              }`}
            >
              {k === "pos" ? "Take Order" : k === "kot" ? `KOT & Bills (${orders.length})` : `Menu (${menu.length})`}
            </button>
          ))}
        </div>
      </div>

      {err && <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-800">{err}</div>}
      {msg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-900">{msg}</div>}

      {tab === "pos" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="rounded-xl border bg-white p-4 lg:col-span-2">
            <h2 className="mb-3 text-sm font-bold">Menu Items</h2>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {menu.filter((m) => m.available === 1).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setCart({ ...cart, [item.id]: (cart[item.id] || 0) + 1 })}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-left hover:bg-slate-100"
                >
                  <div className="text-xs font-bold text-slate-900">
                    {item.name} {item.isSample ? "(Sample)" : ""}
                  </div>
                  <div className="text-[11px] text-slate-500">{item.category}</div>
                  <div className="mt-1 text-sm font-black text-emerald-800">{money(item.pricePaisa)}</div>
                </button>
              ))}
              {menu.filter((m) => m.available === 1).length === 0 && (
                <p className="col-span-3 text-xs text-slate-500">No menu items yet. Add items in the Menu tab.</p>
              )}
            </div>
          </div>

          <div className="rounded-xl border bg-white p-4 space-y-3 text-xs">
            <h2 className="text-sm font-bold">Current Order</h2>
            <select value={orderType} onChange={(e) => setOrderType(e.target.value as "dine_in" | "room_service" | "takeaway")} className="w-full rounded border px-2 py-1.5">
              <option value="dine_in">Dine-in Table</option>
              <option value="room_service">Room Service</option>
              <option value="takeaway">Takeaway</option>
            </select>
            <input value={tableOrRoom} onChange={(e) => setTableOrRoom(e.target.value)} placeholder="Table 1 / Room 101" className="w-full rounded border px-2 py-1.5" />
            <div className="space-y-1 border-t pt-2">
              {cartItems.map((ci) => {
                const m = menu.find((x) => x.id === ci.menuItemId);
                return (
                  <div key={ci.menuItemId} className="flex justify-between">
                    <span>{ci.qty}× {m?.name}</span>
                    <strong>{money((m?.pricePaisa || 0) * ci.qty)}</strong>
                  </div>
                );
              })}
            </div>
            <button
              type="button"
              disabled={busy || cartItems.length === 0}
              onClick={() =>
                postPos({ action: "create_order", orderType, tableOrRoom, items: cartItems }, "KOT created!").then(() => setCart({}))
              }
              className="w-full rounded-xl bg-slate-900 py-3 font-bold text-white disabled:opacity-50"
            >
              Send to Kitchen (KOT)
            </button>
          </div>
        </div>
      )}

      {tab === "kot" && (
        <div className="space-y-3">
          {orders.map((o) => (
            <div key={o.id} className="rounded-xl border bg-white p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <strong className="text-sm">{o.orderNumber}</strong> · {o.orderType} ({o.tableOrRoom}) ·{" "}
                  <span className="rounded bg-slate-100 px-2 py-0.5 font-bold">{o.status}</span> ·{" "}
                  <span className="font-bold">{o.paymentStatus}</span>
                </div>
                <div className="text-sm font-black">{money(o.totalPaisa)}</div>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {o.status === "new" && (
                  <button type="button" onClick={() => postPos({ action: "kot_status", orderId: o.id, status: "preparing" }, "Preparing")} className="rounded bg-amber-600 px-2.5 py-1 font-bold text-white">
                    Preparing
                  </button>
                )}
                {o.status === "preparing" && (
                  <button type="button" onClick={() => postPos({ action: "kot_status", orderId: o.id, status: "served" }, "Served")} className="rounded bg-emerald-700 px-2.5 py-1 font-bold text-white">
                    Served
                  </button>
                )}
                {o.paymentStatus === "unpaid" && (
                  <>
                    <select
                      value={chargeResMap[o.id] || rooms[0]?.reservationId || ""}
                      onChange={(e) => setChargeResMap({ ...chargeResMap, [o.id]: e.target.value })}
                      className="rounded border px-2 py-1"
                    >
                      {rooms.map((r) => (
                        <option key={r.reservationId} value={r.reservationId}>
                          Room {r.roomNumber} ({r.guestFirstName})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={busy || rooms.length === 0}
                      onClick={() =>
                        postPos(
                          { action: "charge_to_room", orderId: o.id, reservationId: chargeResMap[o.id] || rooms[0]?.reservationId },
                          `${o.orderNumber} charged to room folio.`
                        )
                      }
                      className="rounded bg-slate-900 px-3 py-1 font-bold text-white"
                    >
                      Charge to Room
                    </button>
                    <select
                      value={settleMethodMap[o.id] || "Cash"}
                      onChange={(e) => setSettleMethodMap({ ...settleMethodMap, [o.id]: e.target.value })}
                      className="rounded border px-2 py-1"
                    >
                      <option value="Cash">Cash</option>
                      <option value="Card">Card</option>
                      <option value="JazzCash">JazzCash</option>
                      <option value="Easypaisa">Easypaisa</option>
                    </select>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        postPos(
                          {
                            action: "settle",
                            orderId: o.id,
                            splits: [{ method: settleMethodMap[o.id] || "Cash", amountRs: Math.round(o.totalPaisa / 100) }],
                          },
                          `${o.orderNumber} settled.`
                        )
                      }
                      className="rounded bg-emerald-700 px-3 py-1 font-bold text-white"
                    >
                      Settle Now
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const reason = window.prompt("Void reason:");
                        if (reason) postPos({ action: "void", orderId: o.id, reason }, `${o.orderNumber} voided.`);
                      }}
                      className="rounded border border-rose-300 px-2.5 py-1 font-bold text-rose-700"
                    >
                      Void
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === "menu" && (
        <div className="rounded-xl border bg-white p-4 space-y-4 text-xs">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              postPos({ action: "add_menu_item", name: newName, category: newCat, priceRs: newPriceRs, taxCategory: newTaxCat }, "Menu item added.").then(() => setNewName(""));
            }}
            className="flex flex-wrap items-end gap-2"
          >
            <input required value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Item name" className="rounded border px-2 py-1.5" />
            <input value={newCat} onChange={(e) => setNewCat(e.target.value)} placeholder="Category" className="w-28 rounded border px-2 py-1.5" />
            <input type="number" min={1} value={newPriceRs} onChange={(e) => setNewPriceRs(Number(e.target.value))} className="w-24 rounded border px-2 py-1.5" />
            <select value={newTaxCat} onChange={(e) => setNewTaxCat(e.target.value as "food" | "services")} className="rounded border px-2 py-1.5">
              <option value="food">Food Tax</option>
              <option value="services">Services Tax</option>
            </select>
            <button type="submit" className="rounded bg-slate-900 px-3 py-1.5 font-bold text-white">Add Item</button>
          </form>
          <div className="space-y-1.5">
            {menu.map((m) => (
              <div key={m.id} className="flex items-center justify-between border-b py-1.5">
                <span><strong>{m.name}</strong> ({m.category}, {m.taxCategory}) — {money(m.pricePaisa)}</span>
                <button type="button" onClick={() => postPos({ action: "toggle_menu_item", id: m.id, available: m.available !== 1 }, "Updated")} className="rounded border px-2 py-1">
                  {m.available === 1 ? "Available" : "Disabled"}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
