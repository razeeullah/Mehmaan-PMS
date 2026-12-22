import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { audit } from "@/lib/data";
import { newId, nowISO, repo } from "@/lib/db";
import { toPaisa } from "@/lib/core";
import {
  chargePosOrderToRoom,
  createPosOrder,
  getSanitizedInHouseRooms,
  settlePosOrder,
  voidOrDiscountPosOrder,
} from "@/lib/pos-ledger";

const ALLOWED = ["OWNER", "MANAGER", "FRONT_DESK", "RESTAURANT", "ACCOUNTANT"];

export async function GET() {
  const session = await getSession();
  if (!session || !ALLOWED.includes(session.role)) {
    return NextResponse.json({ error: "Not authorized for Restaurant POS." }, { status: 403 });
  }
  const [menu, orders, inHouseRooms] = await Promise.all([
    repo.menuItems(session.hotelId),
    repo.posOrders(session.hotelId),
    getSanitizedInHouseRooms(session.hotelId),
  ]);
  return NextResponse.json({ menu, orders, inHouseRooms });
}

export async function POST(req: Request) {
  const session = await getSession();
  if (!session || !ALLOWED.includes(session.role)) {
    return NextResponse.json({ error: "Not authorized for Restaurant POS." }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "");

  if (action === "add_menu_item") {
    const name = String(body.name || "").trim();
    const category = String(body.category || "Main Course").trim();
    const pricePaisa = toPaisa(Number(body.priceRs));
    const taxCategory = body.taxCategory === "services" ? "services" : "food";
    if (!name || pricePaisa <= 0) {
      return NextResponse.json({ error: "Item name and positive price required." }, { status: 400 });
    }
    const item = {
      id: newId(),
      hotelId: session.hotelId,
      category,
      name,
      pricePaisa,
      taxCategory,
      available: 1,
      isSample: body.isSample ? 1 : 0,
      createdAt: nowISO(),
    };
    await repo.insertMenuItem(item);
    await audit(session.hotelId, session, `POS menu item added: ${name}`);
    return NextResponse.json({ ok: true, item });
  }

  if (action === "toggle_menu_item") {
    await repo.toggleMenuItem(session.hotelId, String(body.id || ""), body.available ? 1 : 0);
    return NextResponse.json({ ok: true });
  }

  if (action === "create_order") {
    const res = await createPosOrder(
      session.hotelId,
      {
        orderType: ["dine_in", "room_service", "takeaway"].includes(body.orderType) ? body.orderType : "dine_in",
        tableOrRoom: String(body.tableOrRoom || "Table 1"),
        items: Array.isArray(body.items) ? body.items : [],
      },
      session
    );
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
    return NextResponse.json({ ok: true, order: res.order });
  }

  if (action === "kot_status") {
    const orderId = String(body.orderId || "");
    const status = String(body.status || "");
    if (!["new", "preparing", "served"].includes(status)) {
      return NextResponse.json({ error: "Invalid KOT status." }, { status: 400 });
    }
    await repo.updatePosOrder(session.hotelId, orderId, { status });
    return NextResponse.json({ ok: true });
  }

  if (action === "charge_to_room") {
    const res = await chargePosOrderToRoom(
      session.hotelId,
      String(body.orderId || ""),
      String(body.reservationId || ""),
      session
    );
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
    return NextResponse.json({ ok: true });
  }

  if (action === "settle") {
    const res = await settlePosOrder(
      session.hotelId,
      String(body.orderId || ""),
      Array.isArray(body.splits) ? body.splits : [],
      session
    );
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
    return NextResponse.json({ ok: true });
  }

  if (action === "void" || action === "discount") {
    const res = await voidOrDiscountPosOrder(
      session.hotelId,
      String(body.orderId || ""),
      action,
      String(body.reason || ""),
      Number(body.discountRs || 0),
      session
    );
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unknown POS action." }, { status: 400 });
}
