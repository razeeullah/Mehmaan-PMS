import { addDays, folioTotals, money } from "./core";
import {
  repo,
  type FolioCharge,
  type Guest,
  type Hotel,
  type NightAudit,
  type OtaDraft,
  type Payment,
  type Room,
  type RoomType,
} from "./db";
import { karachiTodayISO } from "./owner-pack";
import { siteConfig } from "./site-config";
import type { Session } from "./auth";

export type NightAuditConfig = {
  noShowFeeMode: "none" | "fixed" | "first_night";
  noShowFeePaisa: number;
  cashVarianceThresholdPaisa: number;
  roomTaxPct: number;
  serviceChargePct: number;
  allowFrontDeskAudit: boolean;
};

export function parseNightAuditConfig(raw: string | null | undefined): NightAuditConfig {
  const def: NightAuditConfig = {
    noShowFeeMode: "fixed",
    noShowFeePaisa: siteConfig.defaultNoShowFeePaisa,
    cashVarianceThresholdPaisa: siteConfig.defaultCashVarianceThresholdPaisa,
    roomTaxPct: 0,
    serviceChargePct: 0,
    allowFrontDeskAudit: true,
  };
  if (!raw) return def;
  try {
    const p = JSON.parse(raw) as Partial<NightAuditConfig>;
    return {
      noShowFeeMode: p.noShowFeeMode || def.noShowFeeMode,
      noShowFeePaisa: Number(p.noShowFeePaisa ?? def.noShowFeePaisa),
      cashVarianceThresholdPaisa: Number(p.cashVarianceThresholdPaisa ?? def.cashVarianceThresholdPaisa),
      roomTaxPct: Number(p.roomTaxPct ?? 0),
      serviceChargePct: Number(p.serviceChargePct ?? 0),
      allowFrontDeskAudit: p.allowFrontDeskAudit !== undefined ? Boolean(p.allowFrontDeskAudit) : true,
    };
  } catch {
    return def;
  }
}

export function getHotelBusinessDate(hotel: Hotel): string {
  return hotel.businessDate || karachiTodayISO();
}

export async function assertBusinessDateWritable(
  hotelId: string,
  targetDate: string,
  session: Session,
  overrideReason?: string | null
): Promise<{ ok: true; isBackdatedOverride: boolean } | { ok: false; status: number; error: string }> {
  const existing = await repo.nightAuditByDate(hotelId, targetDate);
  if (!existing || existing.status !== "closed") {
    return { ok: true, isBackdatedOverride: false };
  }
  if (session.role !== "OWNER") {
    return {
      ok: false,
      status: 403,
      error: `Business date ${targetDate} is closed and locked. Only Owner can post back-dated adjustments with a reason.`,
    };
  }
  if (!overrideReason || !overrideReason.trim()) {
    return {
      ok: false,
      status: 400,
      error: `Business date ${targetDate} is closed and locked. Owner override requires a written reason.`,
    };
  }
  return { ok: true, isBackdatedOverride: true };
}

export type NightAuditExceptionType =
  | "no_show_candidate"
  | "overdue_departure"
  | "missing_guest_id"
  | "unposted_folio"
  | "negative_balance"
  | "room_status_mismatch"
  | "tomorrow_arrival_not_clean"
  | "unconfirmed_ota_draft"
  | "carried_from_yesterday";

export type NightAuditException = {
  id: string;
  type: NightAuditExceptionType;
  title: string;
  detail: string;
  recordType: "reservation" | "room" | "ota_draft" | "carried";
  recordId: string;
  roomId?: string;
  guestName?: string;
  roomNumber?: string;
  linkHref: string;
  actions: string[];
  carriedFromDate?: string;
};

export type RoomForAudit = Omit<Room, "maintenance"> & {
  maintenance: number | boolean;
  roomType: RoomType;
};

export type ReservationForAudit = {
  id: string;
  roomId: string;
  guestId: string;
  checkIn: string;
  checkOut: string;
  status: string;
  source: string;
  ratePerNight: number;
  guest: Guest;
  room: RoomForAudit;
  charges: FolioCharge[];
  payments: Payment[];
};

export type NightAuditPreview = {
  businessDate: string;
  tomorrowDate: string;
  isAlreadyClosed: boolean;
  config: NightAuditConfig;
  autoPostings: {
    pendingCount: number;
    alreadyPostedCount: number;
    roomRevenuePaisa: number;
    taxTotalPaisa: number;
    items: {
      reservationId: string;
      guestName: string;
      roomNumber: string;
      roomRatePaisa: number;
      taxPaisa: number;
      alreadyPosted: boolean;
    }[];
  };
  exceptions: NightAuditException[];
  cashReconciliation: {
    byMethod: { method: string; count: number; collectedPaisa: number; refundedPaisa: number; netPaisa: number }[];
    cashExpectedPaisa: number;
    totalNetPaisa: number;
    refunds: { reservationId: string; method: string; amountPaisa: number; reference: string }[];
    discounts: { reservationId: string; label: string; amountPaisa: number }[];
  };
  nightMetrics: {
    sellableRooms: number;
    occupiedRooms: number;
    occupancyPct: number;
    roomRevenuePaisa: number;
    adrPaisa: number;
    revparPaisa: number;
    bySource: { source: string; count: number; revenuePaisa: number }[];
  };
  tomorrowHandover: {
    arrivals: HandoverRow[];
    departures: HandoverRow[];
    stayovers: HandoverRow[];
  };
  pastAudits: {
    businessDate: string;
    closedAt: string;
    closedByName: string | null;
    roomRevenuePaisa: number;
    taxTotalPaisa: number;
    collectedNetPaisa: number;
    cashVariancePaisa: number;
  }[];
};

export type HandoverRow = {
  reservationId: string;
  roomNumber: string;
  housekeeping: string;
  guestName: string;
  phone: string;
  balancePaisa: number;
  status: string;
};

export function roomPostingIdempotencyKey(businessDate: string, reservationId: string) {
  return `na-room:${businessDate}:${reservationId}`;
}

export function taxPostingIdempotencyKey(businessDate: string, reservationId: string) {
  return `na-tax:${businessDate}:${reservationId}`;
}

export function computeNightAuditPreview(
  hotel: Hotel,
  rooms: RoomForAudit[],
  reservations: ReservationForAudit[],
  allCharges: FolioCharge[],
  allPayments: Payment[],
  otaDrafts: OtaDraft[],
  pastAudits: NightAudit[],
  targetDate?: string
): NightAuditPreview {
  const businessDate = targetDate || getHotelBusinessDate(hotel);
  const tomorrowDate = addDays(businessDate, 1);
  const config = parseNightAuditConfig(hotel.nightAuditConfigJson);
  const closedForDate = pastAudits.find((a) => a.businessDate === businessDate && a.status === "closed");

  // 1. Automatic Postings Preview for in-house guests
  const inHouse = reservations.filter((r) => r.status === "checked_in" && r.checkIn <= businessDate);
  const combinedTaxPct = Math.max(0, config.roomTaxPct + config.serviceChargePct);

  const postingItems = inHouse.map((r) => {
    const key = roomPostingIdempotencyKey(businessDate, r.id);
    const alreadyPosted = allCharges.some((c) => c.idempotencyKey === key) || r.charges.some((c) => c.idempotencyKey === key);
    const taxPaisa = Math.round((r.ratePerNight * combinedTaxPct) / 100);
    return {
      reservationId: r.id,
      guestName: r.guest.name,
      roomNumber: r.room.number,
      roomRatePaisa: r.ratePerNight,
      taxPaisa,
      alreadyPosted,
    };
  });

  const pendingPostings = postingItems.filter((p) => !p.alreadyPosted);

  // 2. Exceptions List
  const exceptions: NightAuditException[] = [];

  // 2a. Expected arrivals not checked in (no-show candidates)
  for (const r of reservations) {
    if (r.status === "confirmed" && r.checkIn <= businessDate) {
      exceptions.push({
        id: `noshow:${r.id}`,
        type: "no_show_candidate",
        title: `No-show candidate: ${r.guest.name} (Room ${r.room.number})`,
        detail: `Scheduled check-in ${r.checkIn}, still confirmed. Configured no-show fee: ${
          config.noShowFeeMode === "first_night"
            ? `${money(r.ratePerNight)} (1st night)`
            : config.noShowFeeMode === "fixed"
            ? money(config.noShowFeePaisa)
            : "Rs 0"
        }.`,
        recordType: "reservation",
        recordId: r.id,
        roomId: r.roomId,
        guestName: r.guest.name,
        roomNumber: r.room.number,
        linkHref: `/stay/${r.id}`,
        actions: ["mark_noshow", "checkin", "carry_over"],
      });
    }
  }

  // 2b. Departures still in-house past checkout
  for (const r of inHouse) {
    if (r.checkOut <= businessDate) {
      const { balance } = folioTotals(r);
      exceptions.push({
        id: `overdue:${r.id}`,
        type: "overdue_departure",
        title: `Overdue departure: ${r.guest.name} (Room ${r.room.number})`,
        detail: `Checkout was ${r.checkOut}. Folio balance: ${money(balance)}.`,
        recordType: "reservation",
        recordId: r.id,
        roomId: r.roomId,
        guestName: r.guest.name,
        roomNumber: r.room.number,
        linkHref: `/reservations`,
        actions: ["checkout", "extend_one_night", "carry_over"],
      });
    }
  }

  // 2c. In-house guests with missing CNIC/passport or incomplete register fields
  for (const r of inHouse) {
    const missing: string[] = [];
    if (!r.guest.idNumber || !r.guest.idNumber.trim()) missing.push("CNIC/Passport");
    if (!r.guest.city || !r.guest.city.trim()) missing.push("City");
    if (!r.guest.phone || !r.guest.phone.trim()) missing.push("Phone");
    if (missing.length > 0) {
      exceptions.push({
        id: `missingid:${r.id}`,
        type: "missing_guest_id",
        title: `Incomplete register: ${r.guest.name} (Room ${r.room.number})`,
        detail: `Missing: ${missing.join(", ")}.`,
        recordType: "reservation",
        recordId: r.id,
        roomId: r.roomId,
        guestName: r.guest.name,
        roomNumber: r.room.number,
        linkHref: `/register`,
        actions: ["complete_id", "carry_over"],
      });
    }
  }

  // 2d. Folios with unposted charges (zero charges on an active stay) & negative-balance folios
  for (const r of reservations.filter((x) => ["checked_in", "checked_out"].includes(x.status))) {
    const { charges, balance } = folioTotals(r);
    if (r.status === "checked_in" && charges === 0 && pendingPostings.every((p) => p.reservationId !== r.id)) {
      exceptions.push({
        id: `unposted:${r.id}`,
        type: "unposted_folio",
        title: `Unposted room charges: ${r.guest.name} (Room ${r.room.number})`,
        detail: `Folio has Rs 0 total charges.`,
        recordType: "reservation",
        recordId: r.id,
        roomId: r.roomId,
        guestName: r.guest.name,
        roomNumber: r.room.number,
        linkHref: `/reservations`,
        actions: ["post_room_charge", "carry_over"],
      });
    }
    if (balance < 0 && (r.status === "checked_in" || r.checkOut === businessDate)) {
      exceptions.push({
        id: `negbal:${r.id}`,
        type: "negative_balance",
        title: `Negative folio balance: ${r.guest.name} (Room ${r.room.number})`,
        detail: `Overpaid by ${money(Math.abs(balance))}. Refund or adjust before close.`,
        recordType: "reservation",
        recordId: r.id,
        roomId: r.roomId,
        guestName: r.guest.name,
        roomNumber: r.room.number,
        linkHref: `/reservations`,
        actions: ["carry_over"],
      });
    }
  }

  // 2e. Rooms occupied-but-marked-dirty or maintenance-with-guest
  for (const r of inHouse) {
    if (r.room.housekeeping === "dirty" || Boolean(r.room.maintenance)) {
      exceptions.push({
        id: `roommismatch:${r.roomId}`,
        type: "room_status_mismatch",
        title: `Room ${r.room.number} occupied by ${r.guest.name} is ${
          Boolean(r.room.maintenance) ? "under maintenance" : "marked dirty"
        }`,
        detail: `In-house guest assigned to a ${r.room.housekeeping} room.`,
        recordType: "room",
        recordId: r.roomId,
        roomId: r.roomId,
        guestName: r.guest.name,
        roomNumber: r.room.number,
        linkHref: `/rooms`,
        actions: ["mark_clean", "carry_over"],
      });
    }
  }

  // 2f. Tomorrow arrivals assigned to dirty/uninspected rooms
  for (const r of reservations) {
    if (r.status === "confirmed" && r.checkIn === tomorrowDate && r.room.housekeeping === "dirty") {
      exceptions.push({
        id: `tmrwdirty:${r.id}`,
        type: "tomorrow_arrival_not_clean",
        title: `Tomorrow arrival Room ${r.room.number} not clean (${r.guest.name})`,
        detail: `Arriving ${tomorrowDate}, room housekeeping is currently '${r.room.housekeeping}'.`,
        recordType: "room",
        recordId: r.roomId,
        roomId: r.roomId,
        guestName: r.guest.name,
        roomNumber: r.room.number,
        linkHref: `/rooms`,
        actions: ["mark_clean", "carry_over"],
      });
    }
  }

  // 2g. Unconfirmed OTA inbox drafts
  for (const d of otaDrafts.filter((x) => x.status === "pending")) {
    exceptions.push({
      id: `otadraft:${d.id}`,
      type: "unconfirmed_ota_draft",
      title: `Unconfirmed OTA draft: ${d.guestName} (${d.source})`,
      detail: `${d.checkIn} → ${d.checkOut} · ${d.otaRoomName}`,
      recordType: "ota_draft",
      recordId: d.id,
      guestName: d.guestName,
      linkHref: `/ota`,
      actions: ["carry_over"],
    });
  }

  // 2h. Carried exceptions from the most recent closed audit before businessDate
  const prevClosed = pastAudits
    .filter((a) => a.businessDate < businessDate && a.status === "closed")
    .sort((a, b) => b.businessDate.localeCompare(a.businessDate))[0];
  if (prevClosed) {
    try {
      const carried = JSON.parse(prevClosed.exceptionsJson) as {
        id: string;
        title: string;
        disposition: string;
        reason?: string;
      }[];
      for (const item of carried.filter((c) => c.disposition === "carried")) {
        exceptions.push({
          id: `carried:${prevClosed.businessDate}:${item.id}`,
          type: "carried_from_yesterday",
          title: `Carried from ${prevClosed.businessDate}: ${item.title}`,
          detail: item.reason ? `Carry reason: ${item.reason}` : "Carried from previous night audit.",
          recordType: "carried",
          recordId: item.id,
          linkHref: `/night-audit`,
          actions: ["resolve_carried", "carry_over"],
          carriedFromDate: prevClosed.businessDate,
        });
      }
    } catch {
      // ignore malformed historical json
    }
  }

  // 3. Cash Reconciliation for businessDate
  const dayPayments = allPayments.filter(
    (p) => (p.businessDate || p.createdAt?.slice(0, 10) || businessDate) === businessDate
  );
  const methodMap = new Map<string, { method: string; count: number; collectedPaisa: number; refundedPaisa: number; netPaisa: number }>();
  const refunds: { reservationId: string; method: string; amountPaisa: number; reference: string }[] = [];

  for (const p of dayPayments) {
    const entry = methodMap.get(p.method) || {
      method: p.method,
      count: 0,
      collectedPaisa: 0,
      refundedPaisa: 0,
      netPaisa: 0,
    };
    entry.count += 1;
    if (p.amount < 0) {
      entry.refundedPaisa += Math.abs(p.amount);
      refunds.push({
        reservationId: p.reservationId,
        method: p.method,
        amountPaisa: Math.abs(p.amount),
        reference: p.reference || "Refund",
      });
    } else {
      entry.collectedPaisa += p.amount;
    }
    entry.netPaisa += p.amount;
    methodMap.set(p.method, entry);
  }

  const byMethod = Array.from(methodMap.values()).sort((a, b) => b.netPaisa - a.netPaisa);
  const cashExpectedPaisa = byMethod.find((m) => m.method.toLowerCase() === "cash")?.netPaisa ?? 0;
  const totalNetPaisa = byMethod.reduce((s, m) => s + m.netPaisa, 0);

  const dayDiscounts = allCharges
    .filter((c) => c.amount < 0 && (c.businessDate || c.createdAt?.slice(0, 10) || businessDate) === businessDate)
    .map((c) => ({
      reservationId: c.reservationId,
      label: c.label,
      amountPaisa: Math.abs(c.amount),
    }));

  // 4. Night Metrics
  const sellableRooms = rooms.filter((r) => !r.maintenance).length;
  const occupiedRooms = new Set(inHouse.map((r) => r.roomId)).size;
  const occupancyPct = sellableRooms ? Math.round((occupiedRooms / sellableRooms) * 1000) / 10 : 0;
  const roomRevenuePaisa = postingItems.reduce((s, p) => s + p.roomRatePaisa, 0);
  const taxTotalPaisa = postingItems.reduce((s, p) => s + p.taxPaisa, 0);
  const adrPaisa = occupiedRooms ? Math.round(roomRevenuePaisa / occupiedRooms) : 0;
  const revparPaisa = sellableRooms ? Math.round(roomRevenuePaisa / sellableRooms) : 0;

  const sourceMap = new Map<string, { source: string; count: number; revenuePaisa: number }>();
  for (const r of inHouse) {
    const entry = sourceMap.get(r.source) || { source: r.source, count: 0, revenuePaisa: 0 };
    entry.count += 1;
    entry.revenuePaisa += r.ratePerNight;
    sourceMap.set(r.source, entry);
  }

  // 5. Tomorrow Morning Handover
  const toHandover = (r: ReservationForAudit): HandoverRow => ({
    reservationId: r.id,
    roomNumber: r.room.number,
    housekeeping: r.room.housekeeping,
    guestName: r.guest.name,
    phone: r.guest.phone,
    balancePaisa: folioTotals(r).balance,
    status: r.status,
  });

  const tomorrowHandover = {
    arrivals: reservations.filter((r) => r.status === "confirmed" && r.checkIn === tomorrowDate).map(toHandover),
    departures: reservations.filter((r) => r.status === "checked_in" && r.checkOut === tomorrowDate).map(toHandover),
    stayovers: reservations
      .filter((r) => r.status === "checked_in" && r.checkIn < tomorrowDate && r.checkOut > tomorrowDate)
      .map(toHandover),
  };

  return {
    businessDate,
    tomorrowDate,
    isAlreadyClosed: Boolean(closedForDate),
    config,
    autoPostings: {
      pendingCount: pendingPostings.length,
      alreadyPostedCount: postingItems.length - pendingPostings.length,
      roomRevenuePaisa: pendingPostings.reduce((s, p) => s + p.roomRatePaisa, 0),
      taxTotalPaisa: pendingPostings.reduce((s, p) => s + p.taxPaisa, 0),
      items: postingItems,
    },
    exceptions,
    cashReconciliation: {
      byMethod,
      cashExpectedPaisa,
      totalNetPaisa,
      refunds,
      discounts: dayDiscounts,
    },
    nightMetrics: {
      sellableRooms,
      occupiedRooms,
      occupancyPct,
      roomRevenuePaisa,
      adrPaisa,
      revparPaisa,
      bySource: Array.from(sourceMap.values()),
    },
    tomorrowHandover,
    pastAudits: pastAudits.map((a) => ({
      businessDate: a.businessDate,
      closedAt: a.closedAt,
      closedByName: a.closedByName,
      roomRevenuePaisa: a.roomRevenuePaisa,
      taxTotalPaisa: a.taxTotalPaisa,
      collectedNetPaisa: a.collectedNetPaisa,
      cashVariancePaisa: a.cashVariancePaisa,
    })),
  };
}

function xmlEsc(v: unknown): string {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function xmlRow(cells: (string | number)[]): string {
  return (
    "<Row>" +
    cells
      .map((c) =>
        typeof c === "number"
          ? `<Cell><Data ss:Type="Number">${c}</Data></Cell>`
          : `<Cell><Data ss:Type="String">${xmlEsc(c)}</Data></Cell>`
      )
      .join("") +
    "</Row>"
  );
}

export function buildNightAuditExcelXml(auditRecord: NightAudit, hotelName: string): string {
  const report = JSON.parse(auditRecord.reportJson) as {
    nightMetrics: NightAuditPreview["nightMetrics"];
    cashReconciliation: NightAuditPreview["cashReconciliation"];
  };
  const exceptions = JSON.parse(auditRecord.exceptionsJson) as {
    title: string;
    disposition: string;
    reason?: string;
  }[];

  const summaryRows = [
    xmlRow(["Hotel", hotelName]),
    xmlRow(["Business Date", auditRecord.businessDate]),
    xmlRow(["Closed By", auditRecord.closedByName || "Staff"]),
    xmlRow(["Closed At", auditRecord.closedAt]),
    xmlRow(["Occupied Rooms", report.nightMetrics.occupiedRooms]),
    xmlRow(["Sellable Rooms", report.nightMetrics.sellableRooms]),
    xmlRow(["Occupancy (%)", report.nightMetrics.occupancyPct]),
    xmlRow(["Room Revenue (PKR)", Math.round(auditRecord.roomRevenuePaisa / 100)]),
    xmlRow(["Tax Total (PKR)", Math.round(auditRecord.taxTotalPaisa / 100)]),
    xmlRow(["Net Collected (PKR)", Math.round(auditRecord.collectedNetPaisa / 100)]),
    xmlRow(["Cash Expected (PKR)", Math.round(auditRecord.cashExpectedPaisa / 100)]),
    xmlRow(["Cash Counted (PKR)", Math.round(auditRecord.cashCountedPaisa / 100)]),
    xmlRow(["Cash Variance (PKR)", Math.round(auditRecord.cashVariancePaisa / 100)]),
    xmlRow(["Variance Reason", auditRecord.varianceReason || ""]),
    xmlRow(["Variance Approved By", auditRecord.varianceApprovedBy || ""]),
  ].join("");

  const methodRows = [
    xmlRow(["Method", "Count", "Collected (PKR)", "Refunded (PKR)", "Net (PKR)"]),
    ...report.cashReconciliation.byMethod.map((m) =>
      xmlRow([
        m.method,
        m.count,
        Math.round(m.collectedPaisa / 100),
        Math.round(m.refundedPaisa / 100),
        Math.round(m.netPaisa / 100),
      ])
    ),
  ].join("");

  const excRows = [
    xmlRow(["Exception", "Disposition", "Reason"]),
    ...exceptions.map((e) => xmlRow([e.title, e.disposition, e.reason || ""])),
  ].join("");

  return `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Worksheet ss:Name="Night_Audit_Summary"><Table>${summaryRows}</Table></Worksheet>
  <Worksheet ss:Name="Collections_By_Method"><Table>${methodRows}</Table></Worksheet>
  <Worksheet ss:Name="Exceptions"><Table>${excRows}</Table></Worksheet>
</Workbook>`;
}
