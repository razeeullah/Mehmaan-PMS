import { requireSession } from "@/lib/auth";
import { getHotelState } from "@/lib/data";
import { addDays, todayISO } from "@/lib/core";
import { PageHeader } from "@/components/server";
import { RegisterBrowser, type RegisterRow } from "@/components/register-browser";

export const dynamic = "force-dynamic";

export default async function RegisterPage() {
  const session = await requireSession(["OWNER", "MANAGER", "FRONT_DESK"]);
  const { hotel, reservations } = await getHotelState(session.hotelId);
  const t = todayISO();

  const rows: RegisterRow[] = reservations
    .filter((r) => r.status !== "cancelled")
    .map((r) => ({
      reservationId: r.id,
      guestId: r.guest.id,
      guestName: r.guest.name,
      idType: r.guest.idType || "CNIC",
      maskedId: r.guest.idNumber || null,
      nationality: r.guest.nationality || "Pakistani",
      phone: r.guest.phone,
      city: r.guest.city || "",
      roomNumber: r.room.number,
      checkIn: r.checkIn,
      checkOut: r.checkOut,
      checkInAt: r.checkInAt || null,
      checkOutAt: r.checkOutAt || null,
      guests: r.guests,
      vehicleNumber: r.vehicleNumber || "",
      status: r.status,
      source: r.source,
      idOverrideReason: r.idOverrideReason || null,
    }));

  return (
    <>
      <PageHeader
        title="Guest Register"
        meta={`${hotel.name} · IDs masked by default (reveals & exports are audit-logged)`}
      />
      <RegisterBrowser
        rows={rows}
        defaultFrom={addDays(t, -30)}
        defaultTo={addDays(t, 7)}
        canEditConfig={["OWNER", "MANAGER"].includes(session.role)}
        hotelName={hotel.name}
        hotelAddress={hotel.address}
        registerLicenseNo={hotel.registerLicenseNo || ""}
        registerFormat={hotel.registerFormat || "standard"}
      />
    </>
  );
}
