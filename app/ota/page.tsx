import { requireSession } from "@/lib/auth";
import { getHotelState } from "@/lib/data";
import { newId, repo } from "@/lib/db";
import { todayISO } from "@/lib/core";
import { computeOverbookingAlerts } from "@/lib/ota-alerts";
import { PageHeader } from "@/components/server";
import { OtaInboxClient } from "@/components/ota-inbox";

export const dynamic = "force-dynamic";

export default async function OtaPage() {
  const session = await requireSession(["OWNER", "MANAGER", "FRONT_DESK"]);
  const { hotel, roomTypes, rooms, reservations } = await getHotelState(session.hotelId);
  const [drafts, mappings, icalBlocks] = await Promise.all([
    repo.otaDrafts(session.hotelId),
    repo.otaMappings(session.hotelId),
    repo.icalBlocks(session.hotelId),
  ]);

  let inboundToken = hotel.otaInboundToken || "";
  if (!inboundToken) {
    inboundToken = newId().replace(/-/g, "").slice(0, 16);
    await repo.setHotelOtaConfig(
      hotel.id,
      inboundToken,
      hotel.otaCommissionsJson || JSON.stringify({ "Booking.com": 15, Agoda: 15 })
    );
  }

  let commissions: Record<string, number> = { "Booking.com": 15, Agoda: 15 };
  try {
    if (hotel.otaCommissionsJson) commissions = JSON.parse(hotel.otaCommissionsJson);
  } catch {}

  const alerts = computeOverbookingAlerts(rooms, roomTypes, reservations, drafts, icalBlocks, todayISO(), 14);

  return (
    <>
      <PageHeader
        title="OTA Bridge & Inbox"
        meta={`${hotel.name} · Email-to-drafts, iCal periodic sync & overbooking guardrails`}
      />
      <OtaInboxClient
        drafts={drafts}
        mappings={mappings}
        roomTypes={roomTypes}
        icalBlocks={icalBlocks}
        alerts={alerts}
        inboundToken={inboundToken}
        commissions={commissions}
        canManageSettings={["OWNER", "MANAGER"].includes(session.role)}
      />
    </>
  );
}
