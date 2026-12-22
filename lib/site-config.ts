// Editable public site, pricing, and support configuration.
// TODO (Owner): Replace placeholder values below before launch.

export type PricingTier = {
  id: string;
  name: string;
  roomsLabel: string;
  monthlyPkr: number; // TODO (Owner): Set final monthly PKR price
  note: string;
};

export const siteConfig = {
  brandName: "Mehmaan PMS",
  // TODO (Owner): Set your real WhatsApp human-support number (international format without +)
  supportWhatsapp: process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP || "923000000000",
  supportWhatsappDisplay: process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP_DISPLAY || "+92 300 0000000 (Placeholder)",
  supportHours: "Daily, 9:00 AM – 11:00 PM PKT (Urdu & English)",
  // TODO (Owner): Set max refund Front Desk can approve without Owner/Manager (in paisa; 500000 = Rs 5,000)
  frontDeskRefundLimitPaisa: Number(process.env.FRONT_DESK_REFUND_LIMIT_PAISA || 500000),
  // TODO (Owner): Default Night Audit placeholders (per-hotel overrides stored in Hotel.nightAuditConfigJson)
  defaultNoShowFeePaisa: Number(process.env.DEFAULT_NOSHOW_FEE_PAISA || 0),
  defaultCashVarianceThresholdPaisa: Number(process.env.DEFAULT_CASH_VARIANCE_THRESHOLD_PAISA || 50000), // Rs 500
  // TODO (Owner): Max POS void/discount without Manager/Owner approval (in paisa; 200000 = Rs 2,000)
  posVoidDiscountLimitPaisa: Number(process.env.POS_VOID_DISCOUNT_LIMIT_PAISA || 200000),

  pricingTiers: [
    {
      id: "starter-20",
      name: "Starter",
      roomsLabel: "Up to 20 rooms",
      monthlyPkr: 6000, // TODO (Owner): Placeholder price — update before launch
      note: "For guest houses & boutique hotels",
    },
    {
      id: "growth-50",
      name: "Standard",
      roomsLabel: "Up to 50 rooms",
      monthlyPkr: 12000, // TODO (Owner): Placeholder price — update before launch
      note: "For mid-sized city & hill-station hotels",
    },
    {
      id: "scale-100",
      name: "Pro",
      roomsLabel: "Up to 100 rooms",
      monthlyPkr: 20000, // TODO (Owner): Placeholder price — update before launch
      note: "For larger & multi-floor properties",
    },
  ] satisfies PricingTier[],

  promises: {
    setupFee: "Rs 0 setup fee",
    billing: "Monthly billing, cancel anytime",
    gracePeriod: "30-day read-only grace period if a renewal is delayed — never locked out mid-stay",
    dataExport: "Full CSV/ZIP data export + documented Open API (/api/v1) anytime — your guest & billing records belong to you",
  },
};
