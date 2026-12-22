import { todayISO } from "./core";
import { repo } from "./db";

export type HkTaskType = "checkout_clean" | "arrival_prep" | "stayover" | "vacant_dirty" | "ready";

export type HkRoomCard = {
  roomId: string;
  number: string;
  floor: string | null;
  roomTypeName: string;
  housekeeping: "dirty" | "cleaning" | "clean" | "inspected";
  maintenance: boolean;
  taskType: HkTaskType;
  priority: number;
  arrivalTime: string | null;
  isVip: boolean;
  specialNotes: string[];
  assignedStaffId: string | null;
  assignedStaffName: string | null;
};

export type HkDisagreementAlert = {
  id: string;
  kind: "occupied_dirty" | "checked_out_uncleaned" | "arrival_dirty" | "maintenance_occupied";
  roomId: string;
  roomNumber: string;
  message: string;
};

export type HkDailyReport = {
  date: string;
  cleanedByStaff: { staffName: string; count: number }[];
  avgTurnaroundMinutes: number | null;
  ticketsOpen: number;
  ticketsDone: number;
};

export type HousekeepingBoardData = {
  hotelName: string;
  date: string;
  cards: HkRoomCard[];
  alerts: HkDisagreementAlert[];
  staff: { id: string; name: string }[];
  tickets: {
    id: string;
    roomId: string;
    roomNumber: string;
    category: string;
    description: string;
    photoData: string | null;
    status: string;
    markOutOfOrder: boolean;
    reportedByName: string;
    resolvedByName: string | null;
    createdAt: string;
  }[];
  lostFound: {
    id: string;
    roomNumber: string;
    item: string;
    notes: string | null;
    photoData: string | null;
    foundByName: string;
    status: string;
    claimedBy: string | null;
    createdAt: string;
  }[];
  report: HkDailyReport;
};

function extractSafeSpecialNotes(notes: string | null | undefined, isVip: boolean): string[] {
  const out: string[] = [];
  if (isVip) out.push("VIP");
  const text = String(notes || "").toLowerCase();
  if (text.includes("extra bed") || text.includes("mattress")) out.push("Extra bed");
  if (text.includes("late check") || text.includes("late out")) out.push("Late checkout");
  if (text.includes("baby") || text.includes("crib") || text.includes("cot")) out.push("Baby cot");
  if (text.includes("quiet")) out.push("Quiet room");
  return out;
}

export async function buildHousekeepingBoard(hotelId: string): Promise<HousekeepingBoardData> {
  const [hotel, roomTypes, rooms, reservations, guests, staff, tickets, lostFound, logs] = await Promise.all([
    repo.hotelById(hotelId),
    repo.roomTypes(hotelId),
    repo.rooms(hotelId),
    repo.reservations(hotelId),
    repo.guests(hotelId),
    repo.hkStaff(hotelId),
    repo.maintenanceTickets(hotelId),
    repo.lostFoundItems(hotelId),
    repo.hkLogs(hotelId),
  ]);

  const rtMap = new Map(roomTypes.map((rt) => [rt.id, rt]));
  const guestVipMap = new Map(guests.map((g) => [g.id, Boolean(g.vip)]));
  const t = todayISO();

  const cards: HkRoomCard[] = [];
  const alerts: HkDisagreementAlert[] = [];

  for (const room of rooms) {
    const rt = rtMap.get(room.roomTypeId);
    const hk = (["dirty", "cleaning", "clean", "inspected"].includes(room.housekeeping)
      ? room.housekeeping
      : "clean") as HkRoomCard["housekeeping"];
    const maint = Boolean(room.maintenance);

    const checkedInRes = reservations.find((r) => r.roomId === room.id && r.status === "checked_in");
    const checkedOutToday = reservations.find(
      (r) =>
        r.roomId === room.id &&
        r.status === "checked_out" &&
        (r.checkOut === t || (r.checkOutAt && r.checkOutAt.slice(0, 10) === t))
    );
    const arrivalToday = reservations.find(
      (r) => r.roomId === room.id && r.status === "confirmed" && r.checkIn === t
    );

    let taskType: HkTaskType = "ready";
    let priority = 5;
    let isVip = false;
    let specialNotes: string[] = [];
    let arrivalTime: string | null = null;

    if (checkedOutToday && (hk === "dirty" || hk === "cleaning")) {
      taskType = "checkout_clean";
      priority = 1;
      isVip = guestVipMap.get(checkedOutToday.guestId) ?? false;
      specialNotes = extractSafeSpecialNotes(checkedOutToday.notes, isVip);
    } else if (arrivalToday && hk !== "inspected") {
      taskType = "arrival_prep";
      priority = 2;
      isVip = guestVipMap.get(arrivalToday.guestId) ?? false;
      arrivalTime = hotel?.checkInTime || "14:00";
      specialNotes = extractSafeSpecialNotes(arrivalToday.notes, isVip);
    } else if (checkedInRes) {
      taskType = "stayover";
      priority = 3;
      isVip = guestVipMap.get(checkedInRes.guestId) ?? false;
      specialNotes = extractSafeSpecialNotes(checkedInRes.notes, isVip);
    } else if (hk === "dirty" || hk === "cleaning") {
      taskType = "vacant_dirty";
      priority = 4;
    }

    // Disagreement alerts
    if (checkedInRes && hk === "dirty") {
      alerts.push({
        id: `occ-dirty:${room.id}`,
        kind: "occupied_dirty",
        roomId: room.id,
        roomNumber: room.number,
        message: `Room ${room.number} is occupied (in-house) but marked Dirty.`,
      });
    }
    if (checkedOutToday && !checkedInRes && hk === "dirty") {
      alerts.push({
        id: `co-uncleaned:${room.id}`,
        kind: "checked_out_uncleaned",
        roomId: room.id,
        roomNumber: room.number,
        message: `Room ${room.number} checked out today and is still Dirty.`,
      });
    }
    if (arrivalToday && (hk === "dirty" || hk === "cleaning")) {
      alerts.push({
        id: `arr-dirty:${room.id}`,
        kind: "arrival_dirty",
        roomId: room.id,
        roomNumber: room.number,
        message: `Room ${room.number} has a confirmed arrival today but is ${hk}.`,
      });
    }
    if (maint && (checkedInRes || arrivalToday)) {
      alerts.push({
        id: `maint-occ:${room.id}`,
        kind: "maintenance_occupied",
        roomId: room.id,
        roomNumber: room.number,
        message: `Room ${room.number} is marked Out of Order while assigned to a stay.`,
      });
    }

    cards.push({
      roomId: room.id,
      number: room.number,
      floor: room.floor,
      roomTypeName: rt?.name || "Room",
      housekeeping: hk,
      maintenance: maint,
      taskType,
      priority,
      arrivalTime,
      isVip,
      specialNotes,
      assignedStaffId: room.assignedStaffId ?? null,
      assignedStaffName: room.assignedStaffName ?? null,
    });
  }

  // Sort: priority asc, VIP first within priority, then room number asc
  cards.sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    if (a.isVip !== b.isVip) return a.isVip ? -1 : 1;
    return a.number.localeCompare(b.number, undefined, { numeric: true });
  });

  // Daily report (today in Asia/Karachi)
  const pktDate = (isoTs: string) => new Date(new Date(isoTs).getTime() + 5 * 3600 * 1000).toISOString().slice(0, 10);
  const todayLogs = logs.filter((l) => pktDate(l.createdAt) === t && l.toStatus === "clean");
  const staffCounts = new Map<string, number>();
  let turnSum = 0;
  let turnCount = 0;
  for (const l of todayLogs) {
    staffCounts.set(l.staffName, (staffCounts.get(l.staffName) ?? 0) + 1);
    if (l.turnaroundMinutes != null && l.turnaroundMinutes >= 0) {
      turnSum += l.turnaroundMinutes;
      turnCount += 1;
    }
  }

  return {
    hotelName: hotel?.name || "Hotel",
    date: t,
    cards,
    alerts,
    staff: staff.map((s) => ({ id: s.id, name: s.name })), // Never expose pinHash!
    tickets: tickets.map((tk) => ({
      id: tk.id,
      roomId: tk.roomId,
      roomNumber: tk.roomNumber,
      category: tk.category,
      description: tk.description,
      photoData: tk.photoData ?? null,
      status: tk.status,
      markOutOfOrder: Boolean(tk.markOutOfOrder),
      reportedByName: tk.reportedByName,
      resolvedByName: tk.resolvedByName ?? null,
      createdAt: tk.createdAt,
    })),
    lostFound: lostFound.map((lf) => ({
      id: lf.id,
      roomNumber: lf.roomNumber,
      item: lf.item,
      notes: lf.notes ?? null,
      photoData: lf.photoData ?? null,
      foundByName: lf.foundByName,
      status: lf.status,
      claimedBy: lf.claimedBy ?? null,
      createdAt: lf.createdAt,
    })),
    report: {
      date: t,
      cleanedByStaff: Array.from(staffCounts.entries()).map(([staffName, count]) => ({ staffName, count })),
      avgTurnaroundMinutes: turnCount > 0 ? Math.round(turnSum / turnCount) : null,
      ticketsOpen: tickets.filter((tk) => tk.status !== "done").length,
      ticketsDone: tickets.filter((tk) => tk.status === "done").length,
    },
  };
}
