import { NextResponse } from "next/server";
import { repo } from "@/lib/db";
import { decryptIdNumber, maskIdNumber } from "@/lib/crypto";
import { authenticateApiKey, paginate } from "@/lib/open-api";

export async function GET(req: Request) {
  const auth = await authenticateApiKey(req, "read");
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const guests = await repo.guests(auth.key.hotelId);
  const rows = guests.map((g) => ({
    id: g.id,
    name: g.name,
    phone: g.phone,
    city: g.city,
    nationality: g.nationality,
    maskedId: maskIdNumber(decryptIdNumber(g.idNumber)),
    vip: Boolean(g.vip),
  }));

  return NextResponse.json(paginate(rows, searchParams));
}
