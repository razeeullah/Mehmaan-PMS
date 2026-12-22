import { requireSession } from "@/lib/auth";
import { getHotelState } from "@/lib/data";
import { repo } from "@/lib/db";
import { folioTotals, todayISO } from "@/lib/core";
import { PageHeader } from "@/components/server";
import { GuestsBrowser, type GuestCrmRow } from "@/components/guests-browser";

export const dynamic = "force-dynamic";

export default async function GuestsPage() {
  const session = await requireSession(["OWNER", "MANAGER", "FRONT_DESK"]);
  const { hotel, reservations } = await getHotelState(session.hotelId);
  const guests = await repo.guests(session.hotelId);

  const rows: GuestCrmRow[] = guests.map((g) => {
    const gRes = reservations.filter((r) => r.guestId === g.id && r.status !== "cancelled");
    const totalSpentPaisa = gRes.reduce((s, r) => s + folioTotals(r).charges, 0);
    const sortedDates = gRes.map((r) => r.checkIn).sort();
    return {
      id: g.id,
      name: g.name,
      phone: g.phone,
      email: g.email,
      idNumber: g.idNumber || null,
      vip: g.vip === 1,
      stays: gRes.length,
      totalSpentPaisa,
      lastStay: sortedDates.length ? sortedDates[sortedDates.length - 1] : null,
    };
  }).sort((a, b) => b.totalSpentPaisa - a.totalSpentPaisa);

  return (
    <>
      <PageHeader title="Guests & VIPs" meta={`${hotel.name} · ${todayISO()} · ${rows.length} guest profiles`} />
      <div className="card">
        <GuestsBrowser guests={rows} />
      </div>
    </>
  );
}
