import { folioTotals, money, nightsBetween } from "./core";
import type { FolioCharge, Hotel, Payment } from "./db";

export type TaxConfig = {
  taxLabel: string;
  cashRatePct: number;
  digitalRatePct: number;
  directSavedEstimatePct: number;
};

export function parseTaxConfig(raw: string | null | undefined): TaxConfig {
  const def: TaxConfig = {
    taxLabel: "Sales Tax (Placeholder — Owner to set)",
    cashRatePct: 0,
    digitalRatePct: 0,
    directSavedEstimatePct: 0,
  };
  if (!raw) return def;
  try {
    const p = JSON.parse(raw) as Partial<TaxConfig>;
    return {
      taxLabel: p.taxLabel || def.taxLabel,
      cashRatePct: Number(p.cashRatePct ?? 0),
      digitalRatePct: Number(p.digitalRatePct ?? 0),
      directSavedEstimatePct: Number(p.directSavedEstimatePct ?? 0),
    };
  } catch {
    return def;
  }
}

export function karachiTodayISO(): string {
  // Asia/Karachi is UTC+5 year-round
  const pkt = new Date(Date.now() + 5 * 3600 * 1000);
  return pkt.toISOString().slice(0, 10);
}

export function lastCompletedMonthKarachi(): string {
  const t = karachiTodayISO();
  const y = Number(t.slice(0, 4));
  const m = Number(t.slice(5, 7));
  if (m === 1) return `${y - 1}-12`;
  return `${y}-${String(m - 1).padStart(2, "0")}`;
}

export function previousMonthStr(month: string): string {
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7));
  if (m === 1) return `${y - 1}-12`;
  return `${y}-${String(m - 1).padStart(2, "0")}`;
}

function daysInMonth(month: string): number {
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7));
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export type ReservationFull = {
  id: string;
  roomId: string;
  checkIn: string;
  checkOut: string;
  status: string;
  source: string;
  ratePerNight: number;
  commissionPaisa?: number;
  guest: { name: string; phone: string };
  room: { number: string };
  charges: FolioCharge[];
  payments: Payment[];
};

export type OwnerPack = {
  month: string;
  prevMonth: string;
  taxConfig: TaxConfig;
  kpis: {
    totalRevenuePaisa: number;
    roomRevenuePaisa: number;
    extrasRevenuePaisa: number;
    discountsPaisa: number;
    refundsPaisa: number;
    collectedNetPaisa: number;
    occupancyPct: number;
    adrPaisa: number;
    revparPaisa: number;
    roomNightsSold: number;
    avgStayNights: number;
    cancellationsCount: number;
    bookingsCount: number;
  };
  prevKpis: {
    totalRevenuePaisa: number;
    occupancyPct: number;
    adrPaisa: number;
    revparPaisa: number;
    collectedNetPaisa: number;
  };
  bySource: { source: string; bookings: number; revenuePaisa: number; folioIds: string[] }[];
  byMethod: { method: string; count: number; collectedPaisa: number; refundedPaisa: number; netPaisa: number; folioIds: string[] }[];
  discounts: { reservationId: string; guestName: string; roomNumber: string; label: string; amountPaisa: number }[];
  refunds: { reservationId: string; guestName: string; roomNumber: string; method: string; reference: string; amountPaisa: number }[];
  duesAging: {
    bucket: "Current" | "1-30 days" | "31-60 days" | "60+ days";
    count: number;
    balancePaisa: number;
    folioIds: string[];
  }[];
  taxSplit: {
    cashCollectionsPaisa: number;
    cashTaxRatePct: number;
    cashTaxPaisa: number;
    digitalCollectionsPaisa: number;
    digitalTaxRatePct: number;
    digitalTaxPaisa: number;
    totalTaxPaisa: number;
  };
  commissions: {
    byChannel: { channel: string; bookings: number; grossPaisa: number; commissionPaisa: number; netPaisa: number }[];
    directRevenuePaisa: number;
    estimatedSavedPaisa: number;
  };
  reconciliation: {
    revenueTiesOut: boolean;
    paymentsTieOut: boolean;
    folioChargesSumPaisa: number;
    folioPaymentsSumPaisa: number;
    negativeBalanceFolios: { reservationId: string; guestName: string; balancePaisa: number }[];
    orphanCount: number;
  };
  folios: {
    id: string;
    guestName: string;
    roomNumber: string;
    source: string;
    checkIn: string;
    checkOut: string;
    status: string;
    chargesPaisa: number;
    paidPaisa: number;
    balancePaisa: number;
  }[];
};

function computeMonthCore(
  rooms: { id: string; maintenance: boolean }[],
  reservations: ReservationFull[],
  month: string
) {
  const start = `${month}-01`;
  const dim = daysInMonth(month);
  const end = `${month}-${String(dim).padStart(2, "0")}`;

  const monthAll = reservations.filter((r) => r.checkIn <= end && r.checkOut >= start);
  const cancellationsCount = monthAll.filter((r) => r.status === "cancelled").length;
  const active = monthAll.filter((r) => r.status !== "cancelled");

  let roomRevenuePaisa = 0;
  let extrasRevenuePaisa = 0;
  let discountsPaisa = 0;
  let collectedGrossPaisa = 0;
  let refundsPaisa = 0;
  let roomNightsSold = 0;

  for (const r of active) {
    const nights = Math.max(1, nightsBetween(r.checkIn, r.checkOut));
    roomNightsSold += nights;
    for (const c of r.charges) {
      if (c.amount < 0) discountsPaisa += Math.abs(c.amount);
      else if (/^Room /i.test(c.label)) roomRevenuePaisa += c.amount;
      else extrasRevenuePaisa += c.amount;
    }
    for (const p of r.payments) {
      if (p.amount < 0) refundsPaisa += Math.abs(p.amount);
      else collectedGrossPaisa += p.amount;
    }
  }

  const totalRevenuePaisa = roomRevenuePaisa + extrasRevenuePaisa - discountsPaisa;
  const collectedNetPaisa = collectedGrossPaisa - refundsPaisa;
  const sellable = rooms.filter((r) => !r.maintenance).length;
  const availableNights = sellable * dim;
  const occupancyPct = availableNights ? Math.min(100, Math.round((roomNightsSold / availableNights) * 100)) : 0;
  const adrPaisa = roomNightsSold ? Math.round(totalRevenuePaisa / roomNightsSold) : 0;
  const revparPaisa = availableNights ? Math.round(totalRevenuePaisa / availableNights) : 0;
  const avgStayNights = active.length ? Math.round((roomNightsSold / active.length) * 10) / 10 : 0;

  return {
    active,
    kpis: {
      totalRevenuePaisa,
      roomRevenuePaisa,
      extrasRevenuePaisa,
      discountsPaisa,
      refundsPaisa,
      collectedNetPaisa,
      occupancyPct,
      adrPaisa,
      revparPaisa,
      roomNightsSold,
      avgStayNights,
      cancellationsCount,
      bookingsCount: active.length,
    },
  };
}

export function computeOwnerPack(
  hotel: Hotel,
  rooms: { id: string; maintenance: boolean }[],
  reservations: ReservationFull[],
  allCharges: FolioCharge[],
  allPayments: Payment[],
  month: string,
  asOfDate = karachiTodayISO()
): OwnerPack {
  const taxConfig = parseTaxConfig(hotel.taxConfigJson);
  const prevMonth = previousMonthStr(month);

  const cur = computeMonthCore(rooms, reservations, month);
  const prev = computeMonthCore(rooms, reservations, prevMonth);

  const sourceMap = new Map<string, { bookings: number; revenuePaisa: number; folioIds: string[] }>();
  const methodMap = new Map<string, { count: number; collectedPaisa: number; refundedPaisa: number; netPaisa: number; folioIds: string[] }>();
  const discounts: OwnerPack["discounts"] = [];
  const refunds: OwnerPack["refunds"] = [];
  const commMap = new Map<string, { bookings: number; grossPaisa: number; commissionPaisa: number }>();

  let directRevenuePaisa = 0;
  let folioChargesSumPaisa = 0;
  let folioPaymentsSumPaisa = 0;
  const negativeBalanceFolios: OwnerPack["reconciliation"]["negativeBalanceFolios"] = [];

  for (const r of cur.active) {
    const { charges, paid, balance } = folioTotals(r as never);
    folioChargesSumPaisa += charges;
    folioPaymentsSumPaisa += paid;
    if (balance < 0) {
      negativeBalanceFolios.push({ reservationId: r.id, guestName: r.guest.name, balancePaisa: balance });
    }

    const sEntry = sourceMap.get(r.source) || { bookings: 0, revenuePaisa: 0, folioIds: [] };
    sEntry.bookings += 1;
    sEntry.revenuePaisa += charges;
    sEntry.folioIds.push(r.id);
    sourceMap.set(r.source, sEntry);

    if (["Direct website", "WhatsApp", "Walk-in", "Phone"].includes(r.source)) {
      directRevenuePaisa += charges;
    }
    if ((r.commissionPaisa || 0) > 0 || ["Booking.com", "Agoda", "OTA"].includes(r.source)) {
      const cEntry = commMap.get(r.source) || { bookings: 0, grossPaisa: 0, commissionPaisa: 0 };
      cEntry.bookings += 1;
      cEntry.grossPaisa += charges;
      cEntry.commissionPaisa += r.commissionPaisa || 0;
      commMap.set(r.source, cEntry);
    }

    for (const c of r.charges) {
      if (c.amount < 0) {
        discounts.push({
          reservationId: r.id,
          guestName: r.guest.name,
          roomNumber: r.room.number,
          label: c.label,
          amountPaisa: Math.abs(c.amount),
        });
      }
    }

    for (const p of r.payments) {
      const mEntry = methodMap.get(p.method) || { count: 0, collectedPaisa: 0, refundedPaisa: 0, netPaisa: 0, folioIds: [] };
      mEntry.count += 1;
      if (p.amount < 0) {
        mEntry.refundedPaisa += Math.abs(p.amount);
        refunds.push({
          reservationId: r.id,
          guestName: r.guest.name,
          roomNumber: r.room.number,
          method: p.method,
          reference: `Payment ${p.id.slice(0, 8)}`,
          amountPaisa: Math.abs(p.amount),
        });
      } else {
        mEntry.collectedPaisa += p.amount;
      }
      mEntry.netPaisa += p.amount;
      if (!mEntry.folioIds.includes(r.id)) mEntry.folioIds.push(r.id);
      methodMap.set(p.method, mEntry);
    }
  }

  // Dues aging across ALL non-cancelled active/unpaid folios as of asOfDate
  const agingBuckets: Record<"Current" | "1-30 days" | "31-60 days" | "60+ days", { count: number; balancePaisa: number; folioIds: string[] }> = {
    Current: { count: 0, balancePaisa: 0, folioIds: [] },
    "1-30 days": { count: 0, balancePaisa: 0, folioIds: [] },
    "31-60 days": { count: 0, balancePaisa: 0, folioIds: [] },
    "60+ days": { count: 0, balancePaisa: 0, folioIds: [] },
  };
  for (const r of reservations.filter((x) => x.status !== "cancelled")) {
    const { balance } = folioTotals(r as never);
    if (balance <= 0) continue;
    const daysPast = r.status === "checked_out" || r.checkOut < asOfDate ? nightsBetween(r.checkOut, asOfDate) : 0;
    const key = daysPast <= 0 ? "Current" : daysPast <= 30 ? "1-30 days" : daysPast <= 60 ? "31-60 days" : "60+ days";
    agingBuckets[key].count += 1;
    agingBuckets[key].balancePaisa += balance;
    agingBuckets[key].folioIds.push(r.id);
  }

  // Tax split: Cash vs Digital
  const cashCollectionsPaisa = methodMap.get("Cash")?.netPaisa || 0;
  const digitalCollectionsPaisa = cur.kpis.collectedNetPaisa - cashCollectionsPaisa;
  const cashTaxPaisa = Math.round((Math.max(0, cashCollectionsPaisa) * taxConfig.cashRatePct) / 100);
  const digitalTaxPaisa = Math.round((Math.max(0, digitalCollectionsPaisa) * taxConfig.digitalRatePct) / 100);

  // Orphan check
  const resIds = new Set(reservations.map((r) => r.id));
  const orphanCount =
    allCharges.filter((c) => !resIds.has(c.reservationId)).length +
    allPayments.filter((p) => !resIds.has(p.reservationId)).length;

  return {
    month,
    prevMonth,
    taxConfig,
    kpis: cur.kpis,
    prevKpis: {
      totalRevenuePaisa: prev.kpis.totalRevenuePaisa,
      occupancyPct: prev.kpis.occupancyPct,
      adrPaisa: prev.kpis.adrPaisa,
      revparPaisa: prev.kpis.revparPaisa,
      collectedNetPaisa: prev.kpis.collectedNetPaisa,
    },
    bySource: [...sourceMap.entries()].map(([source, v]) => ({ source, ...v })),
    byMethod: [...methodMap.entries()].map(([method, v]) => ({ method, ...v })),
    discounts,
    refunds,
    duesAging: (["Current", "1-30 days", "31-60 days", "60+ days"] as const).map((bucket) => ({
      bucket,
      ...agingBuckets[bucket],
    })),
    taxSplit: {
      cashCollectionsPaisa,
      cashTaxRatePct: taxConfig.cashRatePct,
      cashTaxPaisa,
      digitalCollectionsPaisa,
      digitalTaxRatePct: taxConfig.digitalRatePct,
      digitalTaxPaisa,
      totalTaxPaisa: cashTaxPaisa + digitalTaxPaisa,
    },
    commissions: {
      byChannel: [...commMap.entries()].map(([channel, v]) => ({
        channel,
        ...v,
        netPaisa: v.grossPaisa - v.commissionPaisa,
      })),
      directRevenuePaisa,
      estimatedSavedPaisa:
        taxConfig.directSavedEstimatePct > 0
          ? Math.round((directRevenuePaisa * taxConfig.directSavedEstimatePct) / 100)
          : 0,
    },
    reconciliation: {
      revenueTiesOut: cur.kpis.totalRevenuePaisa === folioChargesSumPaisa,
      paymentsTieOut: cur.kpis.collectedNetPaisa === folioPaymentsSumPaisa,
      folioChargesSumPaisa,
      folioPaymentsSumPaisa,
      negativeBalanceFolios,
      orphanCount,
    },
    folios: cur.active.map((r) => {
      const { charges, paid, balance } = folioTotals(r as never);
      return {
        id: r.id,
        guestName: r.guest.name,
        roomNumber: r.room.number,
        source: r.source,
        checkIn: r.checkIn,
        checkOut: r.checkOut,
        status: r.status,
        chargesPaisa: charges,
        paidPaisa: paid,
        balancePaisa: balance,
      };
    }),
  };
}

function xmlEsc(v: string | number): string {
  return String(v)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function sheetXml(name: string, rows: (string | number)[][]): string {
  return `<Worksheet ss:Name="${xmlEsc(name)}"><Table>${rows
    .map(
      (r) =>
        `<Row>${r
          .map((cell) =>
            typeof cell === "number"
              ? `<Cell><Data ss:Type="Number">${cell}</Data></Cell>`
              : `<Cell><Data ss:Type="String">${xmlEsc(cell)}</Data></Cell>`
          )
          .join("")}</Row>`
    )
    .join("")}</Table></Worksheet>`;
}

const pkr = (paisa: number) => Math.round(paisa / 100);

export function buildOwnerPackExcelXml(pack: OwnerPack, hotelName: string): string {
  const sheets = [
    sheetXml("Summary", [
      ["Hotel", hotelName],
      ["Month", pack.month],
      ["Previous Month", pack.prevMonth],
      ["Metric", "Current Month (PKR / %)", "Previous Month"],
      ["Total Revenue (PKR)", pkr(pack.kpis.totalRevenuePaisa), pkr(pack.prevKpis.totalRevenuePaisa)],
      ["Room Revenue (PKR)", pkr(pack.kpis.roomRevenuePaisa), ""],
      ["Extras Revenue (PKR)", pkr(pack.kpis.extrasRevenuePaisa), ""],
      ["Discounts Given (PKR)", pkr(pack.kpis.discountsPaisa), ""],
      ["Net Collected (PKR)", pkr(pack.kpis.collectedNetPaisa), pkr(pack.prevKpis.collectedNetPaisa)],
      ["Refunds Issued (PKR)", pkr(pack.kpis.refundsPaisa), ""],
      ["Occupancy (%)", pack.kpis.occupancyPct, pack.prevKpis.occupancyPct],
      ["ADR (PKR)", pkr(pack.kpis.adrPaisa), pkr(pack.prevKpis.adrPaisa)],
      ["RevPAR (PKR)", pkr(pack.kpis.revparPaisa), pkr(pack.prevKpis.revparPaisa)],
      ["Room-Nights Sold", pack.kpis.roomNightsSold, ""],
      ["Avg Stay (Nights)", pack.kpis.avgStayNights, ""],
      ["Cancellations", pack.kpis.cancellationsCount, ""],
      ["Reconciliation Ties Out", pack.reconciliation.revenueTiesOut && pack.reconciliation.paymentsTieOut ? "YES" : "FLAGGED", ""],
    ]),
    sheetXml("By_Source", [
      ["Source", "Bookings", "Revenue (PKR)"],
      ...pack.bySource.map((s) => [s.source, s.bookings, pkr(s.revenuePaisa)]),
      ["TOTAL", pack.bySource.reduce((a, b) => a + b.bookings, 0), pkr(pack.kpis.totalRevenuePaisa)],
    ]),
    sheetXml("By_Payment_Method", [
      ["Method", "Transactions", "Collected (PKR)", "Refunded (PKR)", "Net (PKR)"],
      ...pack.byMethod.map((m) => [m.method, m.count, pkr(m.collectedPaisa), pkr(m.refundedPaisa), pkr(m.netPaisa)]),
      ["TOTAL", pack.byMethod.reduce((a, b) => a + b.count, 0), "", pkr(pack.kpis.refundsPaisa), pkr(pack.kpis.collectedNetPaisa)],
    ]),
    sheetXml("Tax_Split", [
      ["Tax Label", pack.taxConfig.taxLabel],
      ["Category", "Net Collections (PKR)", "Configured Rate (%)", "Estimated Tax (PKR)"],
      ["Cash", pkr(pack.taxSplit.cashCollectionsPaisa), pack.taxSplit.cashTaxRatePct, pkr(pack.taxSplit.cashTaxPaisa)],
      ["Digital (Card/Wallet/Bank)", pkr(pack.taxSplit.digitalCollectionsPaisa), pack.taxSplit.digitalTaxRatePct, pkr(pack.taxSplit.digitalTaxPaisa)],
      ["TOTAL", pkr(pack.kpis.collectedNetPaisa), "", pkr(pack.taxSplit.totalTaxPaisa)],
    ]),
    sheetXml("Commissions", [
      ["Channel", "Bookings", "Gross Revenue (PKR)", "Commission (PKR)", "Net Revenue (PKR)"],
      ...pack.commissions.byChannel.map((c) => [c.channel, c.bookings, pkr(c.grossPaisa), pkr(c.commissionPaisa), pkr(c.netPaisa)]),
      ["Direct Revenue (PKR)", "", pkr(pack.commissions.directRevenuePaisa), 0, pkr(pack.commissions.directRevenuePaisa)],
    ]),
    sheetXml("Dues_Aging", [
      ["Aging Bucket", "Folios", "Outstanding Balance (PKR)"],
      ...pack.duesAging.map((d) => [d.bucket, d.count, pkr(d.balancePaisa)]),
    ]),
    sheetXml("Discounts_Refunds", [
      ["Type", "Guest", "Room", "Method / Label", "Reason / Reference", "Amount (PKR)"],
      ...pack.discounts.map((d) => ["Discount", d.guestName, d.roomNumber, d.label, "", pkr(d.amountPaisa)]),
      ...pack.refunds.map((rf) => ["Refund", rf.guestName, rf.roomNumber, rf.method, rf.reference, pkr(rf.amountPaisa)]),
    ]),
  ];

  return `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
${sheets.join("\n")}
</Workbook>`;
}

export function buildOwnerSummaryWhatsApp(pack: OwnerPack, hotelName: string): string {
  const totalDues = pack.duesAging.reduce((s, d) => s + d.balancePaisa, 0);
  const totalComm = pack.commissions.byChannel.reduce((s, c) => s + c.commissionPaisa, 0);
  return [
    `Assalam-o-Alaikum! Monthly Owner Summary — ${hotelName} (${pack.month}):`,
    `• Revenue: ${money(pack.kpis.totalRevenuePaisa)} (Occupancy ${pack.kpis.occupancyPct}%, ADR ${money(pack.kpis.adrPaisa)})`,
    `• Net Collected: ${money(pack.kpis.collectedNetPaisa)} (Refunds: ${money(pack.kpis.refundsPaisa)})`,
    `• OTA Commission Payable: ${money(totalComm)}`,
    `• Total Outstanding Dues: ${money(totalDues)}`,
  ].join("\n");
}
