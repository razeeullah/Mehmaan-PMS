import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { newId, nowISO, repo } from "@/lib/db";
import { audit } from "@/lib/data";
import { validateAndNormalizePkPhone } from "@/lib/whatsapp-templates";

export async function POST(req: Request) {
  const session = await getSession();
  if (!session || !["OWNER", "MANAGER", "FRONT_DESK"].includes(session.role)) {
    return NextResponse.json({ error: "Not authorized to send WhatsApp messages." }, { status: 403 });
  }
  const body = await req.json().catch(() => ({}));
  const phoneCheck = validateAndNormalizePkPhone(body.phone);
  if (!phoneCheck.valid) {
    return NextResponse.json({ error: phoneCheck.error || "Invalid phone number." }, { status: 400 });
  }
  const message = String(body.message || "").trim();
  if (!message) {
    return NextResponse.json({ error: "Message cannot be empty." }, { status: 400 });
  }
  const templateType = String(body.templateType || "custom");
  const guestName = String(body.guestName || "Guest");
  const reservationId = body.reservationId ? String(body.reservationId) : null;

  await repo.insertWhatsappLog({
    id: newId(),
    hotelId: session.hotelId,
    reservationId,
    phone: String(body.phone),
    template: templateType,
    message,
    direction: "outbound",
    status: "prepared_wa_me",
    humanTakeover: 1,
    createdAt: nowISO(),
  });

  await audit(
    session.hotelId,
    session,
    `WhatsApp prepared (${templateType}) for ${guestName}${reservationId ? ` [Res ${reservationId.slice(0, 8)}]` : ""}`
  );

  const waUrl = `https://wa.me/${phoneCheck.normalized}?text=${encodeURIComponent(message)}`;
  return NextResponse.json({ ok: true, waUrl, normalizedPhone: phoneCheck.normalized });
}
