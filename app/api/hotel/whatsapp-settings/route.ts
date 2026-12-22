import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { repo } from "@/lib/db";
import { audit } from "@/lib/data";

export async function POST(req: Request) {
  const session = await getSession();
  if (!session || !["OWNER", "MANAGER"].includes(session.role)) {
    return NextResponse.json({ error: "Only Owner or Manager can update WhatsApp settings." }, { status: 403 });
  }
  const body = await req.json().catch(() => ({}));
  await repo.updateWhatsappConfig(session.hotelId, {
    whatsapp: body.whatsapp ? String(body.whatsapp).trim() : null,
    wifiSsid: body.wifiSsid ? String(body.wifiSsid).trim() : null,
    wifiPassword: body.wifiPassword ? String(body.wifiPassword).trim() : null,
    breakfastTime: body.breakfastTime ? String(body.breakfastTime).trim() : null,
    googleReviewUrl: body.googleReviewUrl ? String(body.googleReviewUrl).trim() : null,
    paymentAccountDetails: body.paymentAccountDetails ? String(body.paymentAccountDetails).trim() : null,
    whatsappTemplates: body.templates ? JSON.stringify(body.templates) : null,
  });
  await audit(session.hotelId, session, "WhatsApp settings & message templates updated");
  return NextResponse.json({ ok: true, message: "WhatsApp settings & templates saved." });
}
