import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { previewImport, type DuplicateMode, type ImportKind } from "@/lib/importer";

export async function POST(req: Request) {
  const session = await getSession();
  if (!session || !["OWNER", "MANAGER"].includes(session.role)) {
    return NextResponse.json({ error: "Only Owner or Manager can import data." }, { status: 403 });
  }
  const body = await req.json().catch(() => ({}));
  const kind = body.kind as ImportKind;
  if (!["rooms", "rates", "guests", "reservations"].includes(kind)) {
    return NextResponse.json({ error: "Invalid import type." }, { status: 400 });
  }
  const rows = Array.isArray(body.rows) ? body.rows : [];
  const duplicateMode: DuplicateMode =
    body.duplicateMode === "merge" || body.duplicateMode === "create_new" ? body.duplicateMode : "skip";

  try {
    const preview = await previewImport(session.hotelId, kind, rows, duplicateMode);
    return NextResponse.json({ ok: true, ...preview });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Preview failed." }, { status: 400 });
  }
}
