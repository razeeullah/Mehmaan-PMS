import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { repo } from "@/lib/db";
import { folioTotals } from "@/lib/core";
import { decryptIdNumber, maskIdNumber } from "@/lib/crypto";

export async function GET(req: Request) {
  const session = await getSession();
  if (!session || !["OWNER", "MANAGER", "FRONT_DESK"].includes(session.role)) {
    return NextResponse.json({ error: "Not authorized." }, { status: 403 });
  }
  const q = (new URL(req.url).searchParams.get("q") || "").trim().toLowerCase();
  const qDigits = q.replace(/\D/g, "");
  if (q.length < 3) return NextResponse.json({ matches: [] });

  const [guests, reservations, charges, payments] = await Promise.all([
    repo.guests(session.hotelId),
    repo.reservations(session.hotelId),
    repo.charges(session.hotelId),
    repo.payments(session.hotelId),
  ]);

  const matches = guests
    .filter((g) => {
      const phoneDigits = g.phone.replace(/\D/g, "");
      const decId = (decryptIdNumber(g.idNumber) || "").toLowerCase();
      return (
        g.name.toLowerCase().includes(q) ||
        (qDigits.length >= 3 && phoneDigits.includes(qDigits)) ||
        (decId && (decId.includes(q) || (qDigits.length >= 4 && decId.replace(/\D/g, "").includes(qDigits))))
      );
    })
    .slice(0, 8)
    .map((g) => {
      const gRes = reservations.filter((r) => r.guestId === g.id && r.status !== "cancelled");
      const lastStay = gRes.length ? gRes.map((r) => r.checkIn).sort().pop() : null;
      const outstandingPaisa = gRes.reduce((sum, r) => {
        const rc = charges.filter((c) => c.reservationId === r.id);
        const rp = payments.filter((p) => p.reservationId === r.id);
        return sum + Math.max(0, folioTotals({ ...r, charges: rc, payments: rp }).balance);
      }, 0);
      return {
        id: g.id,
        name: g.name,
        phone: g.phone,
        idType: g.idType || "CNIC",
        maskedId: maskIdNumber(g.idNumber),
        nationality: g.nationality || "Pakistani",
        city: g.city || "",
        vip: g.vip === 1,
        blacklisted: g.blacklisted === 1,
        preferences: g.preferences || "",
        totalStays: gRes.length,
        lastStay,
        outstandingPaisa,
      };
    });

  return NextResponse.json({ matches });
}
