import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { repo } from "@/lib/db";
import { audit } from "@/lib/data";
import { sendWhatsAppMessage } from "@/lib/whatsapp";

export async function POST(req: Request) {
  const session = await getSession();
  if (!session || session.role === "HOUSEKEEPING") {
    return NextResponse.json({ error: "Not authorized." }, { status: 403 });
  }
  const body = await req.json().catch(() => ({}));
  const phone = String(body.phone || "").trim();
  if (!phone) return NextResponse.json({ error: "Phone is required." }, { status: 400 });

  if (body.action === "takeover") {
    const takeover = Boolean(body.takeover);
    await repo.setWhatsappTakeover(session.hotelId, phone, takeover ? 1 : 0);
    await audit(session.hotelId, session, `WhatsApp ${takeover ? "human takeover enabled" : "AI automation resumed"} for ${phone}`);
    return NextResponse.json({ ok: true });
  }

  if (body.action === "reply") {
    const message = String(body.message || "").trim();
    if (!message) return NextResponse.json({ error: "Message is required." }, { status: 400 });
    await sendWhatsAppMessage({
      hotelId: session.hotelId,
      phone,
      template: "human_manual_reply",
      message,
      isHuman: true,
    });
    await audit(session.hotelId, session, `Human WhatsApp reply sent to ${phone}`);
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
