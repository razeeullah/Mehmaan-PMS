import { requireSession } from "@/lib/auth";
import { getHotelState } from "@/lib/data";
import { repo } from "@/lib/db";
import { karachiTodayISO } from "@/lib/owner-pack";
import { computeMonthlyTaxPack } from "@/lib/tax-invoicing";
import { TaxInvoicesClient } from "@/components/tax-invoices-client";

export const dynamic = "force-dynamic";

export default async function TaxInvoicesPage() {
  const session = await requireSession(["OWNER", "MANAGER", "ACCOUNTANT", "FRONT_DESK"]);
  const month = karachiTodayISO().slice(0, 7);

  const [state, invoices] = await Promise.all([
    getHotelState(session.hotelId),
    repo.taxInvoices(session.hotelId),
  ]);

  const pack = computeMonthlyTaxPack(state.hotel, invoices, month);
  const reservations = state.reservations
    .filter((r) => ["checked_in", "checked_out"].includes(r.status))
    .map((r) => ({
      id: r.id,
      guestName: r.guest.name,
      roomNumber: r.room.number,
      checkIn: r.checkIn,
      checkOut: r.checkOut,
    }));

  return (
    <TaxInvoicesClient
      initialPack={pack}
      reservations={reservations}
      hotelName={state.hotel.name}
      userRole={session.role}
    />
  );
}
