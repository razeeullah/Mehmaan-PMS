import { requireSession } from "@/lib/auth";
import { getHotelState } from "@/lib/data";
import { todayISO } from "@/lib/core";
import { PageHeader } from "@/components/server";
import { RoomsBrowser } from "@/components/rooms-browser";

export const dynamic = "force-dynamic";

export default async function RoomsPage() {
  const session = await requireSession();
  const { hotel, rooms, reservations } = await getHotelState(session.hotelId);
  const items = rooms.map((room) => {
    const occ = reservations.find((r) => r.roomId === room.id && r.status === "checked_in");
    return {
      id: room.id,
      number: room.number,
      floor: room.floor,
      housekeeping: room.housekeeping,
      maintenance: room.maintenance,
      roomType: { name: room.roomType.name, baseRate: room.roomType.baseRate },
      occupant: occ ? { guestName: occ.guest.name, checkOut: occ.checkOut } : null,
    };
  });

  return (
    <>
      <PageHeader title="Rooms & Housekeeping" meta={`${hotel.name} · ${todayISO()}`} />
      <RoomsBrowser
        rooms={items}
        canManageMaintenance={session.role !== "HOUSEKEEPING"}
      />
    </>
  );
}
