import { addDays, nightsBetween } from "./core";
import type { IcalBlock, OtaDraft } from "./db";

export type OverbookingAlert = {
  roomTypeId: string;
  roomTypeName: string;
  date: string;
  sellable: number;
  allotment: number;
  booked: number;
  icalBlocked: number;
  pendingDrafts: number;
  reason: string;
};

export function computeOverbookingAlerts(
  rooms: { id: string; roomTypeId: string; maintenance: boolean }[],
  roomTypes: { id: string; name: string; otaAllotment?: number | null }[],
  reservations: { id: string; roomId: string; checkIn: string; checkOut: string; status: string; source: string }[],
  drafts: OtaDraft[],
  icalBlocks: IcalBlock[],
  startDate: string,
  days = 14
): OverbookingAlert[] {
  const alerts: OverbookingAlert[] = [];
  const roomTypeByRoomId = new Map(rooms.map((r) => [r.id, r.roomTypeId]));
  const activeRes = reservations.filter((r) => ["confirmed", "checked_in"].includes(r.status));
  const pendingDrafts = drafts.filter((d) => d.status === "pending" && d.action !== "cancellation" && d.roomTypeId && d.checkIn && d.checkOut);

  for (const rt of roomTypes) {
    const sellable = rooms.filter((r) => r.roomTypeId === rt.id && !r.maintenance).length;
    const allotment = rt.otaAllotment ?? sellable;

    for (let i = 0; i < days; i++) {
      const d = addDays(startDate, i);
      const bookedForType = activeRes.filter(
        (r) => roomTypeByRoomId.get(r.roomId) === rt.id && r.checkIn <= d && d < r.checkOut
      );
      const otaBooked = bookedForType.filter((r) => ["Booking.com", "Agoda", "OTA"].includes(r.source)).length;
      const icalCount = icalBlocks.filter((b) => b.roomTypeId === rt.id && b.checkIn <= d && d < b.checkOut).length;
      const draftCount = pendingDrafts.filter((dr) => dr.roomTypeId === rt.id && dr.checkIn <= d && d < dr.checkOut).length;

      const totalDemand = bookedForType.length + icalCount + draftCount;
      const otaDemand = otaBooked + icalCount + draftCount;

      if (totalDemand > sellable) {
        alerts.push({
          roomTypeId: rt.id,
          roomTypeName: rt.name,
          date: d,
          sellable,
          allotment,
          booked: bookedForType.length,
          icalBlocked: icalCount,
          pendingDrafts: draftCount,
          reason: `Overbooked: ${totalDemand} demand vs ${sellable} physical room(s)`,
        });
      } else if (otaDemand > allotment) {
        alerts.push({
          roomTypeId: rt.id,
          roomTypeName: rt.name,
          date: d,
          sellable,
          allotment,
          booked: bookedForType.length,
          icalBlocked: icalCount,
          pendingDrafts: draftCount,
          reason: `OTA allotment exceeded: ${otaDemand} OTA demand vs ${allotment} allotted`,
        });
      }
    }
  }
  return alerts;
}

export function checkRangeOverbooking(
  rooms: { id: string; roomTypeId: string; maintenance: boolean }[],
  roomType: { id: string; name: string; otaAllotment?: number | null },
  reservations: { id: string; roomId: string; checkIn: string; checkOut: string; status: string; source: string }[],
  icalBlocks: IcalBlock[],
  checkIn: string,
  checkOut: string
): { overbooked: boolean; conflicts: string[] } {
  const nights = Math.max(1, nightsBetween(checkIn, checkOut));
  const roomIds = new Set(rooms.filter((r) => r.roomTypeId === roomType.id && !r.maintenance).map((r) => r.id));
  const sellable = roomIds.size;
  const allotment = roomType.otaAllotment ?? sellable;
  const activeRes = reservations.filter((r) => ["confirmed", "checked_in"].includes(r.status) && roomIds.has(r.roomId));
  const conflicts: string[] = [];

  for (let i = 0; i < nights; i++) {
    const d = addDays(checkIn, i);
    const booked = activeRes.filter((r) => r.checkIn <= d && d < r.checkOut);
    const icalCount = icalBlocks.filter((b) => b.roomTypeId === roomType.id && b.checkIn <= d && d < b.checkOut).length;
    const otaBooked = booked.filter((r) => ["Booking.com", "Agoda", "OTA"].includes(r.source)).length;

    if (booked.length + icalCount + 1 > sellable) {
      conflicts.push(`${d}: physical capacity full (${booked.length + icalCount}/${sellable})`);
    } else if (otaBooked + icalCount + 1 > allotment) {
      conflicts.push(`${d}: OTA allotment full (${otaBooked + icalCount}/${allotment})`);
    }
  }
  return { overbooked: conflicts.length > 0, conflicts };
}
