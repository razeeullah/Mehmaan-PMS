import { NextResponse } from "next/server";
import { newId, nowISO, repo } from "@/lib/db";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const name = String(body.name || "").trim();
  const hotelName = String(body.hotelName || "").trim();
  const rooms = String(body.rooms || "").trim();
  const city = String(body.city || "").trim();
  const whatsapp = String(body.whatsapp || "").trim();

  if (!name || !hotelName || !rooms || !city || !whatsapp) {
    return NextResponse.json({ error: "Please fill in all fields." }, { status: 400 });
  }

  const lead = {
    id: newId(),
    name,
    hotelName,
    rooms,
    city,
    whatsapp,
    createdAt: nowISO(),
  };
  await repo.insertTrialLead(lead);

  return NextResponse.json({
    ok: true,
    leadId: lead.id,
    message: "Request saved. Our team will message you on WhatsApp shortly.",
  });
}
