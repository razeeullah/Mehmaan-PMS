import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { newId, nowISO, repo } from "@/lib/db";
import { audit } from "@/lib/data";

const CATEGORIES = ["plumbing", "electrical", "ac_heating", "furniture", "other"];

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Not authorized." }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "create");

  if (action === "create") {
    const roomId = String(body.roomId || "");
    const category = CATEGORIES.includes(body.category) ? String(body.category) : "other";
    const description = String(body.description || "").trim();
    const markOutOfOrder = Boolean(body.markOutOfOrder);
    const photoData = body.photoData ? String(body.photoData).slice(0, 350000) : null;
    const reportedByName = String(body.reportedByName || session.name || "Staff").trim();

    if (!roomId || !description) {
      return NextResponse.json({ error: "Room and issue description are required." }, { status: 400 });
    }
    const room = await repo.roomById(session.hotelId, roomId);
    if (!room) return NextResponse.json({ error: "Room not found." }, { status: 404 });

    const now = nowISO();
    const ticket = {
      id: newId(),
      hotelId: session.hotelId,
      roomId,
      roomNumber: room.number,
      category,
      description,
      photoData,
      status: "open",
      markOutOfOrder: markOutOfOrder ? 1 : 0,
      reportedByName,
      resolvedByName: null,
      createdAt: now,
      updatedAt: now,
    };
    await repo.insertMaintenanceTicket(ticket);
    if (markOutOfOrder) {
      await repo.setRoomMaintenance(roomId, 1);
    }
    await audit(
      session.hotelId,
      session,
      `Maintenance ticket (${category}) on Room ${room.number} by ${reportedByName}${markOutOfOrder ? " [Out of Order]" : ""}`
    );
    return NextResponse.json({ ok: true, ticketId: ticket.id });
  }

  if (action === "update_status") {
    if (session.role === "HOUSEKEEPING") {
      return NextResponse.json({ error: "Only Manager or Front Desk can update ticket status." }, { status: 403 });
    }
    const id = String(body.id || "");
    const status = String(body.status || "");
    if (!["open", "in_progress", "done"].includes(status)) {
      return NextResponse.json({ error: "Invalid ticket status." }, { status: 400 });
    }
    const ticket = await repo.maintenanceTicketById(session.hotelId, id);
    if (!ticket) return NextResponse.json({ error: "Ticket not found." }, { status: 404 });

    await repo.updateMaintenanceTicketStatus(
      session.hotelId,
      id,
      status,
      status === "done" ? session.name : null
    );
    if (status === "done" && ticket.markOutOfOrder) {
      await repo.setRoomMaintenance(ticket.roomId, 0);
    }
    await audit(session.hotelId, session, `Maintenance ticket on Room ${ticket.roomNumber} marked ${status}`);
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unknown maintenance action." }, { status: 400 });
}
