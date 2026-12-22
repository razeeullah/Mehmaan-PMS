import { requireSession } from "@/lib/auth";
import { getHotelState } from "@/lib/data";
import { todayISO } from "@/lib/core";
import { parseHotelTemplates } from "@/lib/whatsapp-templates";
import { PageHeader } from "@/components/server";
import { WhatsAppInbox } from "@/components/whatsapp-inbox";
import { WhatsAppSettingsPanel } from "@/components/whatsapp-settings";

export const dynamic = "force-dynamic";

export default async function WhatsAppPage() {
  const session = await requireSession(["OWNER", "MANAGER", "FRONT_DESK"]);
  const { hotel, whatsappLogs } = await getHotelState(session.hotelId);
  const templates = parseHotelTemplates(hotel.whatsappTemplates);

  return (
    <>
      <PageHeader
        title="WhatsApp & Templates"
        meta={`${hotel.name} · ${todayISO()} · Human-approved wa.me messaging & audit log`}
      />
      <WhatsAppSettingsPanel
        canEdit={["OWNER", "MANAGER"].includes(session.role)}
        hotelName={hotel.name}
        initialConfig={{
          whatsapp: hotel.whatsapp || "",
          wifiSsid: hotel.wifiSsid || "",
          wifiPassword: hotel.wifiPassword || "",
          breakfastTime: hotel.breakfastTime || "",
          googleReviewUrl: hotel.googleReviewUrl || "",
          paymentAccountDetails: hotel.paymentAccountDetails || "",
        }}
        initialTemplates={templates}
      />
      <WhatsAppInbox logs={whatsappLogs} />
    </>
  );
}
