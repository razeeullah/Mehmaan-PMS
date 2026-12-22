import { NextResponse } from "next/server";
import { repo } from "@/lib/db";
import { handleIncomingWhatsAppMessage, verifyMetaSignature } from "@/lib/whatsapp-journey";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");

  const expected = process.env.WHATSAPP_VERIFY_TOKEN;
  if (mode === "subscribe" && expected && token === expected && challenge) {
    return new NextResponse(challenge, { status: 200 });
  }
  return NextResponse.json({ error: "Verification failed." }, { status: 403 });
}

export async function POST(req: Request) {
  const rawBody = await req.text();
  const sig = req.headers.get("x-hub-signature-256");
  const secret = process.env.WHATSAPP_APP_SECRET;

  if (secret && !verifyMetaSignature(rawBody, sig, secret)) {
    return NextResponse.json({ error: "Invalid webhook signature." }, { status: 401 });
  }

  let body: Record<string, unknown> = {};
  try {
    body = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }

  // Meta Cloud API format
  const entry = Array.isArray(body.entry) ? body.entry[0] : null;
  const change = entry?.changes?.[0]?.value;
  if (change && Array.isArray(change.messages)) {
    const phoneNumberId = String(change.metadata?.phone_number_id || "");
    const hotel = phoneNumberId ? await repo.hotelByWaPhoneId(phoneNumberId) : (await repo.hotels())[0];
    if (!hotel) return NextResponse.json({ ok: true, ignored: "no_hotel_match" });

    const contactName = change.contacts?.[0]?.profile?.name || "Guest";
    const results = [];
    for (const m of change.messages) {
      if (m.type === "text" && m.text?.body) {
        const res = await handleIncomingWhatsAppMessage({
          hotelId: hotel.id,
          phone: String(m.from || ""),
          guestName: contactName,
          text: String(m.text.body),
          externalMessageId: String(m.id || ""),
        });
        results.push(res);
      }
    }
    return NextResponse.json({ ok: true, results });
  }

  return NextResponse.json({ ok: true });
}
