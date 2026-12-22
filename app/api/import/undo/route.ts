import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { repo } from "@/lib/db";
import { audit } from "@/lib/data";

export async function POST(req: Request) {
  const session = await getSession();
  if (!session || !["OWNER", "MANAGER"].includes(session.role)) {
    return NextResponse.json({ error: "Only Owner or Manager can undo imports." }, { status: 403 });
  }
  const { batchId } = await req.json().catch(() => ({}));
  const batch = await repo.importBatchById(session.hotelId, String(batchId || ""));
  if (!batch) return NextResponse.json({ error: "Import batch not found." }, { status: 404 });
  if (batch.status === "undone") {
    return NextResponse.json({ error: "This batch has already been undone." }, { status: 400 });
  }

  const ids = JSON.parse(batch.createdIdsJson || "{}") as {
    paymentIds?: string[];
    chargeIds?: string[];
    reservationIds?: string[];
    guestIds?: string[];
    roomIds?: string[];
    roomTypeIds?: string[];
  };

  for (const id of ids.paymentIds || []) await repo.deleteById("Payment", session.hotelId, id);
  for (const id of ids.chargeIds || []) await repo.deleteById("FolioCharge", session.hotelId, id);
  for (const id of ids.reservationIds || []) await repo.deleteById("Reservation", session.hotelId, id);
  for (const id of ids.guestIds || []) await repo.deleteById("Guest", session.hotelId, id);
  for (const id of ids.roomIds || []) await repo.deleteById("Room", session.hotelId, id);
  for (const id of ids.roomTypeIds || []) await repo.deleteById("RoomType", session.hotelId, id);

  await repo.markImportBatchUndone(session.hotelId, batch.id);
  await audit(session.hotelId, session, `Import batch undone (${batch.kind}, ${batch.fileName})`);

  return NextResponse.json({ ok: true, message: `Undid import batch "${batch.fileName}".` });
}
