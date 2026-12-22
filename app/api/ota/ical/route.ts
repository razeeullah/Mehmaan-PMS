import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { newId, nowISO, repo } from "@/lib/db";
import { audit } from "@/lib/data";
import { parseIcalFeed } from "@/lib/ical";

export async function POST(req: Request) {
  const session = await getSession();
  if (!session || !["OWNER", "MANAGER"].includes(session.role)) {
    return NextResponse.json({ error: "Only Owner or Manager can manage iCal feeds." }, { status: 403 });
  }
  const body = await req.json().catch(() => ({}));
  const roomTypeId = String(body.roomTypeId || "");
  const rt = await repo.roomTypeById(session.hotelId, roomTypeId);
  if (!rt) return NextResponse.json({ error: "Room type not found." }, { status: 404 });

  if (body.action === "regenerate") {
    const newToken = newId().replace(/-/g, "");
    await repo.setRoomTypeOta(session.hotelId, rt.id, rt.otaAllotment ?? null, newToken, rt.icalImportUrl ?? null);
    await audit(session.hotelId, session, `iCal export token regenerated for ${rt.name} (old URL invalidated)`);
    return NextResponse.json({ ok: true, icalToken: newToken, message: "iCal feed URL regenerated." });
  }

  if (body.action === "save_import_url") {
    const url = body.icalImportUrl ? String(body.icalImportUrl).trim() : null;
    await repo.setRoomTypeOta(session.hotelId, rt.id, rt.otaAllotment ?? null, rt.icalToken ?? null, url);
    await audit(session.hotelId, session, `iCal import URL updated for ${rt.name}`);
    return NextResponse.json({ ok: true, message: "iCal import URL saved." });
  }

  if (body.action === "sync_now") {
    let icsText = body.icsText ? String(body.icsText) : "";
    if (!icsText && rt.icalImportUrl) {
      try {
        const res = await fetch(rt.icalImportUrl);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        icsText = await res.text();
      } catch (e) {
        return NextResponse.json({ error: `Failed to fetch iCal feed: ${e instanceof Error ? e.message : "error"}` }, { status: 400 });
      }
    }
    if (!icsText) {
      return NextResponse.json({ error: "Provide an iCal import URL or paste .ics content." }, { status: 400 });
    }
    const events = parseIcalFeed(icsText);
    const ts = nowISO();
    await repo.replaceIcalBlocksForRoomType(
      session.hotelId,
      rt.id,
      events.map((ev) => ({
        id: newId(),
        hotelId: session.hotelId,
        roomTypeId: rt.id,
        uid: ev.uid,
        checkIn: ev.checkIn,
        checkOut: ev.checkOut,
        summary: ev.summary,
        createdAt: ts,
      }))
    );
    await audit(session.hotelId, session, `iCal synced for ${rt.name}: ${events.length} blocked range(s)`);
    return NextResponse.json({ ok: true, count: events.length, message: `Synced ${events.length} blocked date range(s).` });
  }

  return NextResponse.json({ error: "Invalid action." }, { status: 400 });
}
