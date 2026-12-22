import { requireSession } from "@/lib/auth";
import { getHotelState } from "@/lib/data";
import { repo } from "@/lib/db";
import { computeNightAuditPreview, parseNightAuditConfig } from "@/lib/night-audit";
import { NightAuditClient } from "@/components/night-audit-client";

export const dynamic = "force-dynamic";

export default async function NightAuditPage() {
  const session = await requireSession(["OWNER", "MANAGER", "FRONT_DESK"]);
  const state = await getHotelState(session.hotelId);
  if (!state.hotel) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800">
        Hotel record not found.
      </div>
    );
  }

  const cfg = parseNightAuditConfig(state.hotel.nightAuditConfigJson);
  if (session.role === "FRONT_DESK" && !cfg.allowFrontDeskAudit) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
        Front Desk is not permitted to run Night Audit in this hotel&apos;s settings.
      </div>
    );
  }

  const [allCharges, allPayments, otaDrafts, pastAudits] = await Promise.all([
    repo.charges(session.hotelId),
    repo.payments(session.hotelId),
    repo.otaDrafts(session.hotelId),
    repo.nightAudits(session.hotelId),
  ]);

  const preview = computeNightAuditPreview(
    state.hotel,
    state.rooms,
    state.reservations,
    allCharges,
    allPayments,
    otaDrafts,
    pastAudits
  );

  return (
    <NightAuditClient
      initialPreview={preview}
      hotelName={state.hotel.name}
      userRole={session.role}
    />
  );
}
