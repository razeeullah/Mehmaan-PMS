import { requireSession } from "@/lib/auth";
import { repo } from "@/lib/db";
import { parseDirectBookConfig } from "@/lib/direct-booking";
import { DirectSettingsClient } from "@/components/direct-settings-client";

export const dynamic = "force-dynamic";

export default async function DirectSettingsPage() {
  const session = await requireSession(["OWNER", "MANAGER"]);
  const [hotel, promos, abandoned, roomTypes] = await Promise.all([
    repo.hotelById(session.hotelId),
    repo.promoCodes(session.hotelId),
    repo.abandonedBookings(session.hotelId),
    repo.roomTypes(session.hotelId),
  ]);
  if (!hotel) return <div className="p-6 text-sm text-rose-800">Hotel not found.</div>;

  return (
    <DirectSettingsClient
      hotelSlug={hotel.slug}
      initialConfig={parseDirectBookConfig(hotel.directBookConfigJson)}
      initialPromos={promos}
      initialAbandoned={abandoned}
      roomTypes={roomTypes.map((rt) => ({ id: rt.id, name: rt.name }))}
    />
  );
}
