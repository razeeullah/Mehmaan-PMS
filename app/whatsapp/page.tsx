import { requireSession } from "@/lib/auth";
import { getHotelState } from "@/lib/data";
import { todayISO } from "@/lib/core";
import { PageHeader } from "@/components/server";
import { WhatsAppInbox } from "@/components/whatsapp-inbox";

export const dynamic = "force-dynamic";

export default async function WhatsAppPage() {
  const session = await requireSession(["OWNER", "MANAGER", "FRONT_DESK"]);
  const { hotel, whatsappLogs } = await getHotelState(session.hotelId);
  const metaConfigured = Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_ID);

  return (
    <>
      <PageHeader
        title="WhatsApp Automation"
        meta={`${hotel.name} · ${todayISO()} · Meta Cloud API: ${metaConfigured ? "Live" : "Demo/Log Mode (set WHATSAPP_TOKEN & WHATSAPP_PHONE_ID for live delivery)"}`}
      />
      <WhatsAppInbox logs={whatsappLogs} />
    </>
  );
}
