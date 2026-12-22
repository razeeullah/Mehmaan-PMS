import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { getHotelState } from "@/lib/data";
import { addDays, todayISO } from "@/lib/core";
import { PageHeader } from "@/components/server";
import { BookingForm } from "@/components/client";
import { ReservationsBrowser } from "@/components/reservations-browser";

export const dynamic = "force-dynamic";

export default async function ReservationsPage() {
  const session = await requireSession();
  const { hotel, roomTypes, reservations } = await getHotelState(session.hotelId);
  const t = todayISO();
  return (
    <>
      <PageHeader
        title="Reservations"
        meta={`${hotel.name} · ${t}`}
        action={<Link className="ghost" href="/calendar">View tape chart →</Link>}
      />
      <div className="grid two">
        <div className="card">
          <h2>Reservations</h2>
          <ReservationsBrowser
            reservations={reservations}
            today={t}
            actions={session.role !== "HOUSEKEEPING"}
          />
        </div>
        {session.role !== "HOUSEKEEPING" && (
          <div className="card" style={{ alignSelf: "start" }}>
            <h2>New booking</h2>
            <BookingForm
              roomTypes={roomTypes}
              today={t}
              tomorrow={addDays(t, 1)}
              endpoint="/api/reservations"
              source="Walk-in"
              allowSourceSelect
              allowCustomRate
            />
          </div>
        )}
      </div>
    </>
  );
}
