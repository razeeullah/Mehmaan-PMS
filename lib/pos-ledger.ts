import { money, nightsBetween, toPaisa } from "./core";
import { audit } from "./data";
import {
  newId,
  nowISO,
  repo,
  type AgentCommission,
  type CorporateAccount,
  type LedgerInvoice,
  type LedgerPayment,
  type PosOrder,
} from "./db";
import { karachiTodayISO } from "./owner-pack";
import { siteConfig } from "./site-config";
import { parseTaxProfileConfig } from "./tax-invoicing";
import type { Session } from "./auth";

export type PosCartItem = {
  menuItemId: string;
  name: string;
  qty: number;
  unitPricePaisa: number;
  taxCategory: string;
};

export async function createPosOrder(
  hotelId: string,
  input: {
    orderType: "dine_in" | "room_service" | "takeaway";
    tableOrRoom: string;
    items: { menuItemId: string; qty: number }[];
  },
  session: Session
) {
  const [hotel, menu, existingOrders] = await Promise.all([
    repo.hotelById(hotelId),
    repo.menuItems(hotelId),
    repo.posOrders(hotelId),
  ]);
  const menuMap = new Map(menu.map((m) => [m.id, m]));
  const taxCfg = parseTaxProfileConfig(hotel?.taxConfigJson);

  const lines: PosCartItem[] = [];
  let subtotalPaisa = 0;
  let taxPaisa = 0;

  for (const row of input.items) {
    const item = menuMap.get(row.menuItemId);
    const qty = Math.max(1, Math.floor(Number(row.qty || 1)));
    if (!item || item.available !== 1) continue;
    const lineTotal = item.pricePaisa * qty;
    subtotalPaisa += lineTotal;
    const pct = item.taxCategory === "services" ? taxCfg.servicesRatePct : taxCfg.foodRatePct;
    taxPaisa += Math.round((lineTotal * pct) / 100);
    lines.push({
      menuItemId: item.id,
      name: item.name,
      qty,
      unitPricePaisa: item.pricePaisa,
      taxCategory: item.taxCategory,
    });
  }

  if (lines.length === 0) {
    return { ok: false as const, status: 400, error: "Select at least one available menu item." };
  }

  const orderNumber = `POS-${String(existingOrders.length + 1).padStart(4, "0")}`;
  const now = nowISO();
  const order: PosOrder = {
    id: newId(),
    hotelId,
    orderNumber,
    orderType: input.orderType,
    tableOrRoom: input.tableOrRoom.trim() || "Counter",
    reservationId: null,
    status: "new",
    itemsJson: JSON.stringify(lines),
    subtotalPaisa,
    discountPaisa: 0,
    taxPaisa,
    totalPaisa: subtotalPaisa + taxPaisa,
    paymentStatus: "unpaid",
    paymentMethod: null,
    voidReason: null,
    createdById: session.userId,
    createdByName: session.name,
    createdAt: now,
    updatedAt: now,
  };

  await repo.insertPosOrder(order);
  await audit(hotelId, session, `POS order ${orderNumber} created (${order.orderType} ${order.tableOrRoom}, ${money(order.totalPaisa)})`);
  return { ok: true as const, order };
}

export async function chargePosOrderToRoom(
  hotelId: string,
  orderId: string,
  reservationId: string,
  session: Session
) {
  const [order, res] = await Promise.all([
    repo.posOrderById(hotelId, orderId),
    repo.reservationById(hotelId, reservationId),
  ]);
  if (!order) return { ok: false as const, status: 404, error: "Order not found." };
  if (!res || res.status !== "checked_in") {
    return { ok: false as const, status: 400, error: "Guest must be currently checked in to charge to room." };
  }
  if (order.paymentStatus !== "unpaid") {
    return { ok: false as const, status: 409, error: `Order is already ${order.paymentStatus}.` };
  }

  const room = await repo.roomById(hotelId, res.roomId);
  await repo.insertCharge({
    id: newId(),
    hotelId,
    reservationId: res.id,
    label: `Restaurant POS ${order.orderNumber} (Food)`,
    amount: order.totalPaisa,
    createdById: session.userId,
  });

  await repo.updatePosOrder(hotelId, order.id, {
    status: "billed",
    paymentStatus: "room_posted",
    paymentMethod: "Room Charge",
    reservationId: res.id,
  });

  await audit(
    hotelId,
    session,
    `POS ${order.orderNumber} (${money(order.totalPaisa)}) charged to Room ${room?.number || ""}`
  );
  return { ok: true as const };
}

export async function settlePosOrder(
  hotelId: string,
  orderId: string,
  splits: { method: string; amountRs: number }[],
  session: Session
) {
  const order = await repo.posOrderById(hotelId, orderId);
  if (!order) return { ok: false as const, status: 404, error: "Order not found." };
  if (order.paymentStatus !== "unpaid") {
    return { ok: false as const, status: 409, error: `Order is already ${order.paymentStatus}.` };
  }

  const clean = splits
    .map((s) => ({ method: s.method.trim() || "Cash", paisa: toPaisa(Number(s.amountRs)) }))
    .filter((s) => s.paisa > 0);
  const sum = clean.reduce((acc, s) => acc + s.paisa, 0);
  if (sum !== order.totalPaisa) {
    return {
      ok: false as const,
      status: 400,
      error: `Split total (${money(sum)}) must equal order total (${money(order.totalPaisa)}).`,
    };
  }

  const methodLabel = clean.map((s) => `${s.method} ${money(s.paisa)}`).join(" + ");
  await repo.updatePosOrder(hotelId, order.id, {
    status: "billed",
    paymentStatus: clean.length > 1 ? "split" : "paid",
    paymentMethod: methodLabel,
  });

  await audit(hotelId, session, `POS ${order.orderNumber} settled (${methodLabel})`);
  return { ok: true as const };
}

export async function voidOrDiscountPosOrder(
  hotelId: string,
  orderId: string,
  kind: "void" | "discount",
  reason: string,
  discountRs: number,
  session: Session
) {
  if (!reason.trim()) {
    return { ok: false as const, status: 400, error: "A reason is required." };
  }
  const order = await repo.posOrderById(hotelId, orderId);
  if (!order) return { ok: false as const, status: 404, error: "Order not found." };

  const impactPaisa = kind === "void" ? order.totalPaisa : toPaisa(discountRs);
  if (impactPaisa <= 0) return { ok: false as const, status: 400, error: "Invalid amount." };

  if (
    !["OWNER", "MANAGER"].includes(session.role) &&
    impactPaisa > siteConfig.posVoidDiscountLimitPaisa
  ) {
    return {
      ok: false as const,
      status: 403,
      error: `POS ${kind} above ${money(siteConfig.posVoidDiscountLimitPaisa)} requires Owner or Manager approval.`,
    };
  }

  if (kind === "void") {
    await repo.updatePosOrder(hotelId, order.id, {
      status: "voided",
      paymentStatus: "voided",
      voidReason: reason.trim(),
    });
    await audit(hotelId, session, `POS ${order.orderNumber} voided (${money(order.totalPaisa)}): ${reason.trim()}`);
  } else {
    const newDiscount = order.discountPaisa + impactPaisa;
    const newTotal = Math.max(0, order.subtotalPaisa + order.taxPaisa - newDiscount);
    await repo.updatePosOrder(hotelId, order.id, {
      discountPaisa: newDiscount,
      totalPaisa: newTotal,
      voidReason: reason.trim(),
    });
    await audit(hotelId, session, `POS ${order.orderNumber} discounted ${money(impactPaisa)}: ${reason.trim()}`);
  }

  return { ok: true as const };
}

export async function getSanitizedInHouseRooms(hotelId: string) {
  const [rooms, reservations, guests] = await Promise.all([
    repo.rooms(hotelId),
    repo.reservations(hotelId),
    repo.guests(hotelId),
  ]);
  const rmMap = new Map(rooms.map((r) => [r.id, r]));
  const gMap = new Map(guests.map((g) => [g.id, g]));

  return reservations
    .filter((r) => r.status === "checked_in")
    .map((r) => {
      const rm = rmMap.get(r.roomId);
      const g = gMap.get(r.guestId);
      const firstName = (g?.name || "Guest").split(" ")[0];
      return {
        reservationId: r.id,
        roomNumber: rm?.number || "?",
        guestFirstName: firstName, // Zero CNIC/phone/folio exposed to Restaurant role
      };
    });
}

export async function billToCompanyAccount(
  hotelId: string,
  input: {
    accountId: string;
    reservationId?: string;
    description: string;
    amountRs: number;
    dueDate: string;
    overrideReason?: string;
  },
  session: Session
) {
  const amountPaisa = toPaisa(Number(input.amountRs));
  if (!amountPaisa || amountPaisa <= 0) {
    return { ok: false as const, status: 400, error: "Enter a valid amount." };
  }

  const [account, invoices] = await Promise.all([
    repo.corporateAccountById(hotelId, input.accountId),
    repo.ledgerInvoices(hotelId),
  ]);
  if (!account) return { ok: false as const, status: 404, error: "Company account not found." };

  const openBalance = invoices
    .filter((i) => i.accountId === account.id && i.status !== "paid")
    .reduce((s, i) => s + (i.amountPaisa - i.paidPaisa), 0);

  if (account.creditLimitPaisa > 0 && openBalance + amountPaisa > account.creditLimitPaisa) {
    if (!["OWNER", "MANAGER"].includes(session.role)) {
      return {
        ok: false as const,
        status: 403,
        error: `Credit limit (${money(account.creditLimitPaisa)}) exceeded. Owner or Manager override required.`,
      };
    }
    if (!input.overrideReason?.trim()) {
      return {
        ok: false as const,
        status: 400,
        error: `Credit limit (${money(account.creditLimitPaisa)}) exceeded. Provide an override reason.`,
      };
    }
  }

  const invoiceNumber = `BTC-${String(invoices.length + 1).padStart(5, "0")}`;
  const row: LedgerInvoice = {
    id: newId(),
    hotelId,
    accountId: account.id,
    reservationId: input.reservationId || null,
    invoiceNumber,
    description: input.description.trim() || "Corporate Stay / Services",
    amountPaisa,
    paidPaisa: 0,
    dueDate: input.dueDate || karachiTodayISO(),
    status: "open",
    overrideReason: input.overrideReason?.trim() || null,
    createdAt: nowISO(),
  };

  await repo.insertLedgerInvoice(row);

  // If tied to a reservation folio, credit the guest folio with "City Ledger (BTC)" so guest vs company split reconciles
  if (input.reservationId) {
    await repo.insertPayment({
      id: newId(),
      hotelId,
      reservationId: input.reservationId,
      method: "City Ledger (BTC)",
      amount: amountPaisa,
      reference: `${invoiceNumber} (${account.name})`,
      createdById: session.userId,
    });
  }

  await audit(
    hotelId,
    session,
    `BTC invoice ${invoiceNumber} (${money(amountPaisa)}) billed to ${account.name}${
      input.overrideReason ? ` [Credit override: ${input.overrideReason}]` : ""
    }`
  );
  return { ok: true as const, invoice: row };
}

export async function recordCompanyPayment(
  hotelId: string,
  input: { ledgerInvoiceId: string; amountRs: number; method: string; reference?: string },
  session: Session
) {
  const amountPaisa = toPaisa(Number(input.amountRs));
  if (!amountPaisa || amountPaisa <= 0) {
    return { ok: false as const, status: 400, error: "Enter a valid payment amount." };
  }
  const inv = await repo.ledgerInvoiceById(hotelId, input.ledgerInvoiceId);
  if (!inv) return { ok: false as const, status: 404, error: "Ledger invoice not found." };

  const newPaid = inv.paidPaisa + amountPaisa;
  const newStatus = newPaid >= inv.amountPaisa ? "paid" : "partial";
  await repo.updateLedgerInvoicePaid(hotelId, inv.id, newPaid, newStatus);
  await repo.insertLedgerPayment({
    id: newId(),
    hotelId,
    accountId: inv.accountId,
    ledgerInvoiceId: inv.id,
    method: input.method || "Bank transfer",
    amountPaisa,
    reference: input.reference?.trim() || null,
    createdById: session.userId,
    createdAt: nowISO(),
  });

  await audit(hotelId, session, `BTC payment ${money(amountPaisa)} (${input.method}) on ${inv.invoiceNumber}`);
  return { ok: true as const, newStatus };
}

export function computeLedgerSummary(
  accounts: CorporateAccount[],
  invoices: LedgerInvoice[],
  payments: LedgerPayment[],
  asOfDate = karachiTodayISO()
) {
  const buckets = {
    Current: 0,
    "1-30 days": 0,
    "31-60 days": 0,
    "60+ days": 0,
  };

  let totalOpenPaisa = 0;
  let overdueCount = 0;

  for (const inv of invoices) {
    const bal = Math.max(0, inv.amountPaisa - inv.paidPaisa);
    if (bal <= 0) continue;
    totalOpenPaisa += bal;
    const daysPast = nightsBetween(inv.dueDate, asOfDate);
    if (daysPast <= 0) buckets.Current += bal;
    else {
      overdueCount += 1;
      if (daysPast <= 30) buckets["1-30 days"] += bal;
      else if (daysPast <= 60) buckets["31-60 days"] += bal;
      else buckets["60+ days"] += bal;
    }
  }

  const paidFromPayments = payments.reduce((s, p) => s + p.amountPaisa, 0);
  const paidFromInvoices = invoices.reduce((s, i) => s + i.paidPaisa, 0);

  return {
    totalOpenPaisa,
    overdueCount,
    aging: Object.entries(buckets).map(([bucket, balancePaisa]) => ({ bucket, balancePaisa })),
    reconciles: paidFromPayments === paidFromInvoices,
    accountCount: accounts.length,
  };
}

export async function recordAgentCommission(
  hotelId: string,
  accountId: string,
  reservationId: string,
  session: Session
) {
  const [account, res] = await Promise.all([
    repo.corporateAccountById(hotelId, accountId),
    repo.reservationById(hotelId, reservationId),
  ]);
  if (!account || account.kind !== "agent") {
    return { ok: false as const, status: 404, error: "Travel agent account not found." };
  }
  if (!res) return { ok: false as const, status: 404, error: "Reservation not found." };

  const guest = await repo.guestById(res.guestId);
  const nights = Math.max(1, nightsBetween(res.checkIn, res.checkOut));
  const bookingAmountPaisa = res.ratePerNight * nights;
  const commissionPaisa = Math.round((bookingAmountPaisa * account.commissionPct) / 100);

  const row: AgentCommission = {
    id: newId(),
    hotelId,
    accountId: account.id,
    reservationId: res.id,
    guestName: guest?.name || "Guest",
    checkIn: res.checkIn,
    checkOut: res.checkOut,
    bookingAmountPaisa,
    commissionPct: account.commissionPct,
    commissionPaisa,
    status: "payable",
    paidMethod: null,
    paidAt: null,
    createdAt: nowISO(),
  };

  await repo.insertAgentCommission(row);
  await audit(
    hotelId,
    session,
    `Agent commission ${money(commissionPaisa)} (${account.commissionPct}%) recorded for ${account.name}`
  );
  return { ok: true as const, commission: row };
}
