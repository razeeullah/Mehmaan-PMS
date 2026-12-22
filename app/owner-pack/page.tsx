import { requireSession } from "@/lib/auth";
import { getHotelState } from "@/lib/data";
import { repo } from "@/lib/db";
import { computeOwnerPack, lastCompletedMonthKarachi } from "@/lib/owner-pack";
import { OwnerPackClient } from "@/components/owner-pack-client";

export const dynamic = "force-dynamic";

export default async function OwnerPackPage() {
  const session = await requireSession(["OWNER", "MANAGER", "ACCOUNTANT"]);
  const month = lastCompletedMonthKarachi();

  const [state, allCharges, allPayments] = await Promise.all([
    getHotelState(session.hotelId),
    repo.charges(session.hotelId),
    repo.payments(session.hotelId),
  ]);

  if (!state.hotel) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800">
        Hotel record not found.
      </div>
    );
  }

  const pack = computeOwnerPack(
    state.hotel,
    state.rooms,
    state.reservations,
    allCharges,
    allPayments,
    month
  );

  return (
    <OwnerPackClient
      initialPack={pack}
      hotelName={state.hotel.name}
      hotelWhatsapp={state.hotel.whatsapp}
    />
  );
}
