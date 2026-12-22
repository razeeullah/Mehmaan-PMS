import { money, nightsBetween, toPaisa } from "./core";
import { audit, getHotelState } from "./data";
import { newId, nowISO, repo, type FolioCharge, type Hotel, type TaxInvoice } from "./db";
import type { Session } from "./auth";

export type TaxAuthority = "none" | "PRA" | "FBR" | "SRB" | "KPRA" | "BRA";
export type BedTaxMode = "none" | "percent" | "per_night_pkr";

export type TaxProfileConfig = {
  province: string;
  authority: TaxAuthority;
  ntn: string;
  strn: string;
  posId: string;
  taxLabel: string;
  cashRatePct: number;
  digitalRatePct: number;
  foodRatePct: number;
  servicesRatePct: number;
  directSavedEstimatePct: number;
  bedTaxMode: BedTaxMode;
  bedTaxValue: number;
  invoicePrefix: string;
  nextInvoiceSeq: number;
  adapterEnabled: boolean;
  adapterMode: "sandbox" | "production";
};

export function parseTaxProfileConfig(raw: string | null | undefined): TaxProfileConfig {
  const def: TaxProfileConfig = {
    province: "Punjab",
    authority: "none",
    ntn: "",
    strn: "",
    posId: "",
    taxLabel: "Sales Tax (Placeholder — Accountant to verify)",
    cashRatePct: 0,
    digitalRatePct: 0,
    foodRatePct: 0,
    servicesRatePct: 0,
    directSavedEstimatePct: 0,
    bedTaxMode: "none",
    bedTaxValue: 0,
    invoicePrefix: "INV-",
    nextInvoiceSeq: 1,
    adapterEnabled: false,
    adapterMode: "sandbox",
  };
  if (!raw) return def;
  try {
    const p = JSON.parse(raw) as Partial<TaxProfileConfig>;
    return {
      province: String(p.province || def.province),
      authority: (["none", "PRA", "FBR", "SRB", "KPRA", "BRA"].includes(String(p.authority))
        ? p.authority
        : def.authority) as TaxAuthority,
      ntn: String(p.ntn || ""),
      strn: String(p.strn || ""),
      posId: String(p.posId || ""),
      taxLabel: String(p.taxLabel || def.taxLabel),
      cashRatePct: Math.max(0, Number(p.cashRatePct ?? 0)),
      digitalRatePct: Math.max(0, Number(p.digitalRatePct ?? 0)),
      foodRatePct: Math.max(0, Number(p.foodRatePct ?? 0)),
      servicesRatePct: Math.max(0, Number(p.servicesRatePct ?? 0)),
      directSavedEstimatePct: Math.max(0, Number(p.directSavedEstimatePct ?? 0)),
      bedTaxMode: (["none", "percent", "per_night_pkr"].includes(String(p.bedTaxMode))
        ? p.bedTaxMode
        : "none") as BedTaxMode,
      bedTaxValue: Math.max(0, Number(p.bedTaxValue ?? 0)),
      invoicePrefix: String(p.invoicePrefix || "INV-"),
      nextInvoiceSeq: Math.max(1, Number(p.nextInvoiceSeq ?? 1)),
      adapterEnabled: Boolean(p.adapterEnabled),
      adapterMode: p.adapterMode === "production" ? "production" : "sandbox",
    };
  } catch {
    return def;
  }
}

export function classifyPayment(method: string): "cash" | "digital" {
  return method.trim().toLowerCase() === "cash" ? "cash" : "digital";
}

export function computeInvoiceBreakdown(
  cfg: TaxProfileConfig,
  charges: FolioCharge[],
  nights: number,
  paymentMethod: string
) {
  const paymentClass = classifyPayment(paymentMethod);
  const roomRatePct = paymentClass === "cash" ? cfg.cashRatePct : cfg.digitalRatePct;
  const foodPct = cfg.foodRatePct > 0 ? cfg.foodRatePct : roomRatePct;
  const servicesPct = cfg.servicesRatePct > 0 ? cfg.servicesRatePct : roomRatePct;

  let roomSubtotal = 0;
  let foodSubtotal = 0;
  let servicesSubtotal = 0;
  let discounts = 0;

  for (const c of charges) {
    if (c.amount < 0) {
      discounts += Math.abs(c.amount);
      continue;
    }
    const lbl = c.label.toLowerCase();
    if (/food|breakfast|lunch|dinner|tea|coffee|restaurant|dining/.test(lbl)) {
      foodSubtotal += c.amount;
    } else if (/room|night|stay|package/.test(lbl)) {
      roomSubtotal += c.amount;
    } else {
      servicesSubtotal += c.amount;
    }
  }

  // Apply discounts against room subtotal first, then food/services
  let remDisc = discounts;
  const dRoom = Math.min(roomSubtotal, remDisc);
  roomSubtotal -= dRoom;
  remDisc -= dRoom;
  const dFood = Math.min(foodSubtotal, remDisc);
  foodSubtotal -= dFood;
  remDisc -= dFood;
  servicesSubtotal = Math.max(0, servicesSubtotal - remDisc);

  const subtotalPaisa = roomSubtotal + foodSubtotal + servicesSubtotal;
  const roomTaxPaisa = Math.round((roomSubtotal * roomRatePct) / 100);
  const foodTaxPaisa = Math.round((foodSubtotal * foodPct) / 100);
  const servicesTaxPaisa = Math.round((servicesSubtotal * servicesPct) / 100);

  let bedTaxPaisa = 0;
  if (cfg.bedTaxMode === "percent") {
    bedTaxPaisa = Math.round((roomSubtotal * cfg.bedTaxValue) / 100);
  } else if (cfg.bedTaxMode === "per_night_pkr") {
    bedTaxPaisa = toPaisa(cfg.bedTaxValue) * Math.max(1, nights);
  }

  const totalTaxPaisa = roomTaxPaisa + foodTaxPaisa + servicesTaxPaisa + bedTaxPaisa;
  const totalPaisa = subtotalPaisa + totalTaxPaisa;

  return {
    paymentClass,
    subtotalPaisa,
    roomTaxPaisa,
    foodTaxPaisa,
    servicesTaxPaisa,
    bedTaxPaisa,
    totalTaxPaisa,
    totalPaisa,
  };
}

export type AdapterSubmitResult = {
  status: "accepted" | "rejected" | "queued";
  authorityInvoiceNo: string | null;
  qrPayload: string | null;
  responseJson: string;
};

async function submitToAuthorityAdapter(
  cfg: TaxProfileConfig,
  invoice: TaxInvoice,
  simulateOffline = false
): Promise<AdapterSubmitResult> {
  if (!cfg.adapterEnabled || cfg.authority === "none") {
    return {
      status: "accepted",
      authorityInvoiceNo: null,
      qrPayload: null,
      responseJson: JSON.stringify({ mode: "local_only", note: "E-invoicing adapter disabled" }),
    };
  }

  if (simulateOffline) {
    return {
      status: "queued",
      authorityInvoiceNo: null,
      qrPayload: null,
      responseJson: JSON.stringify({ error: "Authority unreachable — queued for retry" }),
    };
  }

  // Real HTTP call if env credentials are configured
  const envUrl = cfg.authority === "PRA" ? process.env.PRA_EIMS_URL : process.env.FBR_DI_URL;
  const envToken = cfg.authority === "PRA" ? process.env.PRA_EIMS_TOKEN : process.env.FBR_DI_TOKEN;

  if (envUrl && envToken) {
    try {
      const resp = await fetch(envUrl, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${envToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          posId: cfg.posId,
          ntn: cfg.ntn,
          invoiceNumber: invoice.invoiceNumber,
          kind: invoice.kind,
          paymentClass: invoice.paymentClass,
          subtotalPaisa: invoice.subtotalPaisa,
          totalTaxPaisa: invoice.totalTaxPaisa,
          totalPaisa: invoice.totalPaisa,
          buyerNtn: invoice.buyerNtn || undefined,
        }),
      });
      const text = await resp.text();
      if (!resp.ok) {
        return {
          status: resp.status >= 500 ? "queued" : "rejected",
          authorityInvoiceNo: null,
          qrPayload: null,
          responseJson: text.slice(0, 1000),
        };
      }
      let parsed: Record<string, unknown> = {};
      try { parsed = JSON.parse(text); } catch {}
      const authNo = String(parsed.InvoiceNumber || parsed.invoiceNumber || `${cfg.authority}-${invoice.invoiceNumber}`);
      return {
        status: "accepted",
        authorityInvoiceNo: authNo,
        qrPayload: String(parsed.QRCode || authNo),
        responseJson: text.slice(0, 1000),
      };
    } catch (e) {
      return {
        status: "queued",
        authorityInvoiceNo: null,
        qrPayload: null,
        responseJson: JSON.stringify({ error: e instanceof Error ? e.message : "Network error" }),
      };
    }
  }

  // Sandbox simulation when adapterEnabled=true in sandbox mode without live government token
  if (cfg.adapterMode === "production") {
    return {
      status: "queued",
      authorityInvoiceNo: null,
      qrPayload: null,
      responseJson: JSON.stringify({ error: "Production credentials not configured in server secrets." }),
    };
  }

  if (invoice.buyerNtn?.toUpperCase() === "REJECT") {
    return {
      status: "rejected",
      authorityInvoiceNo: null,
      qrPayload: null,
      responseJson: JSON.stringify({ StatusCode: "400", ErrorMessage: "Sandbox test rejection: invalid buyer NTN" }),
    };
  }

  const sandboxNo = `SANDBOX-${cfg.authority}-${invoice.invoiceNumber}`;
  return {
    status: "accepted",
    authorityInvoiceNo: sandboxNo,
    qrPayload: `https://sandbox.verify.local/${sandboxNo}?total=${Math.round(invoice.totalPaisa / 100)}`,
    responseJson: JSON.stringify({ StatusCode: "00", Mode: "sandbox", InvoiceNumber: sandboxNo }),
  };
}

export async function issueTaxInvoice(
  hotelId: string,
  input: {
    reservationId: string;
    paymentMethod: string;
    buyerNtn?: string;
    simulateOffline?: boolean;
  },
  session: Session
) {
  const state = await getHotelState(hotelId);
  const res = state.reservations.find((r) => r.id === input.reservationId);
  if (!res) return { ok: false as const, status: 404, error: "Reservation not found." };

  const cfg = parseTaxProfileConfig(state.hotel.taxConfigJson);
  const nights = Math.max(1, nightsBetween(res.checkIn, res.checkOut));
  const bd = computeInvoiceBreakdown(cfg, res.charges, nights, input.paymentMethod);

  const invoiceNumber = `${cfg.invoicePrefix}${String(cfg.nextInvoiceSeq).padStart(5, "0")}`;
  const nextCfg = { ...cfg, nextInvoiceSeq: cfg.nextInvoiceSeq + 1 };
  await repo.setHotelTaxConfig(hotelId, JSON.stringify(nextCfg));

  const row: TaxInvoice = {
    id: newId(),
    hotelId,
    reservationId: res.id,
    invoiceNumber,
    kind: "invoice",
    linkedInvoiceId: null,
    guestName: res.guest.name,
    buyerNtn: input.buyerNtn?.trim() || null,
    paymentMethod: input.paymentMethod,
    paymentClass: bd.paymentClass,
    subtotalPaisa: bd.subtotalPaisa,
    roomTaxPaisa: bd.roomTaxPaisa,
    foodTaxPaisa: bd.foodTaxPaisa,
    servicesTaxPaisa: bd.servicesTaxPaisa,
    bedTaxPaisa: bd.bedTaxPaisa,
    totalTaxPaisa: bd.totalTaxPaisa,
    totalPaisa: bd.totalPaisa,
    authority: cfg.authority,
    authorityStatus: "draft",
    authorityInvoiceNo: null,
    qrPayload: null,
    authorityResponseJson: null,
    voidReason: null,
    issuedById: session.userId,
    issuedByName: session.name,
    createdAt: nowISO(),
  };

  await repo.insertTaxInvoice(row);
  const sub = await submitToAuthorityAdapter(cfg, row, Boolean(input.simulateOffline));
  await repo.updateTaxInvoiceAuthority(
    hotelId,
    row.id,
    sub.status,
    sub.authorityInvoiceNo,
    sub.qrPayload,
    sub.responseJson
  );

  await audit(
    hotelId,
    session,
    `Tax invoice ${invoiceNumber} issued (${money(row.totalPaisa)}, ${row.paymentClass}, ${cfg.authority}: ${sub.status})`
  );

  return {
    ok: true as const,
    invoice: { ...row, authorityStatus: sub.status, authorityInvoiceNo: sub.authorityInvoiceNo, qrPayload: sub.qrPayload },
  };
}

export async function voidTaxInvoiceWithCreditNote(
  hotelId: string,
  invoiceId: string,
  reason: string,
  session: Session
) {
  if (!["OWNER", "MANAGER"].includes(session.role)) {
    return { ok: false as const, status: 403, error: "Only Owner or Manager can void an invoice via credit note." };
  }
  if (!reason.trim()) {
    return { ok: false as const, status: 400, error: "A void / credit-note reason is required." };
  }
  const orig = await repo.taxInvoiceById(hotelId, invoiceId);
  if (!orig || orig.kind !== "invoice") {
    return { ok: false as const, status: 404, error: "Original tax invoice not found." };
  }

  const existing = await repo.taxInvoices(hotelId);
  if (existing.some((x) => x.kind === "credit_note" && x.linkedInvoiceId === orig.id)) {
    return { ok: false as const, status: 409, error: "Credit note already issued for this invoice." };
  }

  const hotel = await repo.hotelById(hotelId);
  const cfg = parseTaxProfileConfig(hotel?.taxConfigJson);
  const cnNumber = `CN-${cfg.invoicePrefix}${String(cfg.nextInvoiceSeq).padStart(5, "0")}`;
  await repo.setHotelTaxConfig(hotelId, JSON.stringify({ ...cfg, nextInvoiceSeq: cfg.nextInvoiceSeq + 1 }));

  const cn: TaxInvoice = {
    id: newId(),
    hotelId,
    reservationId: orig.reservationId,
    invoiceNumber: cnNumber,
    kind: "credit_note",
    linkedInvoiceId: orig.id,
    guestName: orig.guestName,
    buyerNtn: orig.buyerNtn ?? null,
    paymentMethod: orig.paymentMethod,
    paymentClass: orig.paymentClass,
    subtotalPaisa: -orig.subtotalPaisa,
    roomTaxPaisa: -orig.roomTaxPaisa,
    foodTaxPaisa: -orig.foodTaxPaisa,
    servicesTaxPaisa: -orig.servicesTaxPaisa,
    bedTaxPaisa: -orig.bedTaxPaisa,
    totalTaxPaisa: -orig.totalTaxPaisa,
    totalPaisa: -orig.totalPaisa,
    authority: cfg.authority,
    authorityStatus: "draft",
    authorityInvoiceNo: null,
    qrPayload: null,
    authorityResponseJson: null,
    voidReason: reason.trim(),
    issuedById: session.userId,
    issuedByName: session.name,
    createdAt: nowISO(),
  };

  await repo.insertTaxInvoice(cn);
  const sub = await submitToAuthorityAdapter(cfg, cn, false);
  await repo.updateTaxInvoiceAuthority(hotelId, cn.id, sub.status, sub.authorityInvoiceNo, sub.qrPayload, sub.responseJson);
  await audit(hotelId, session, `Credit note ${cnNumber} voided ${orig.invoiceNumber} (${reason.trim()})`);

  return { ok: true as const, creditNote: { ...cn, authorityStatus: sub.status } };
}

export async function retryTaxInvoiceSubmission(
  hotelId: string,
  invoiceId: string,
  session: Session,
  fixedBuyerNtn?: string
) {
  const inv = await repo.taxInvoiceById(hotelId, invoiceId);
  if (!inv) return { ok: false as const, status: 404, error: "Invoice not found." };
  if (inv.authorityStatus === "accepted") {
    return { ok: true as const, invoice: inv, alreadyAccepted: true };
  }

  const hotel = await repo.hotelById(hotelId);
  const cfg = parseTaxProfileConfig(hotel?.taxConfigJson);
  const updatedInv = fixedBuyerNtn !== undefined ? { ...inv, buyerNtn: fixedBuyerNtn.trim() || null } : inv;
  const sub = await submitToAuthorityAdapter(cfg, updatedInv, false);
  await repo.updateTaxInvoiceAuthority(
    hotelId,
    inv.id,
    sub.status,
    sub.authorityInvoiceNo,
    sub.qrPayload,
    sub.responseJson
  );
  await audit(hotelId, session, `Retried tax invoice ${inv.invoiceNumber} → ${sub.status}`);
  return {
    ok: true as const,
    invoice: { ...updatedInv, authorityStatus: sub.status, authorityInvoiceNo: sub.authorityInvoiceNo, qrPayload: sub.qrPayload },
  };
}

export function computeMonthlyTaxPack(
  hotel: Hotel,
  invoices: TaxInvoice[],
  month: string
) {
  const cfg = parseTaxProfileConfig(hotel.taxConfigJson);
  const monthRows = invoices.filter((i) => i.createdAt.slice(0, 7) === month);
  const regular = monthRows.filter((i) => i.kind === "invoice");
  const creditNotes = monthRows.filter((i) => i.kind === "credit_note");

  const sumField = (rows: TaxInvoice[], fn: (r: TaxInvoice) => number) => rows.reduce((s, r) => s + fn(r), 0);

  const cashRows = monthRows.filter((r) => r.paymentClass === "cash");
  const digitalRows = monthRows.filter((r) => r.paymentClass === "digital");

  const unsubmittedOrRejected = monthRows.filter((r) =>
    ["draft", "queued", "rejected"].includes(r.authorityStatus)
  );

  return {
    month,
    config: cfg,
    summary: {
      invoiceCount: regular.length,
      creditNoteCount: creditNotes.length,
      netTaxableSalesPaisa: sumField(monthRows, (r) => r.subtotalPaisa),
      cashTaxablePaisa: sumField(cashRows, (r) => r.subtotalPaisa),
      cashTaxPaisa: sumField(cashRows, (r) => r.totalTaxPaisa),
      digitalTaxablePaisa: sumField(digitalRows, (r) => r.subtotalPaisa),
      digitalTaxPaisa: sumField(digitalRows, (r) => r.totalTaxPaisa),
      bedTaxPaisa: sumField(monthRows, (r) => r.bedTaxPaisa),
      totalTaxCollectedPaisa: sumField(monthRows, (r) => r.totalTaxPaisa),
      grandTotalPaisa: sumField(monthRows, (r) => r.totalPaisa),
    },
    invoices: regular,
    creditNotes,
    unsubmittedOrRejected,
  };
}
