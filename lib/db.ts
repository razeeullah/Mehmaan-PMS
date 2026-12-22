import crypto from "crypto";

// Dual runtime data layer:
// 1. Cloudflare D1 (env.DB via OpenNext Cloudflare context) when deployed on Cloudflare Workers.
// 2. Node built-in SQLite (prisma/dev.db) when running locally in Node.js.
// Money = integer paisa. Every tenant table carries hotelId.

export type Hotel = {
  id: string; slug: string; name: string; city: string; address: string;
  phone: string; whatsapp: string | null; currency: string;
  checkInTime: string; checkOutTime: string;
  wifiSsid?: string | null; wifiPassword?: string | null;
  googleReviewUrl?: string | null; idRetentionDays?: number;
  registerFormat?: string | null; registerLicenseNo?: string | null;
  breakfastTime?: string | null; paymentAccountDetails?: string | null;
  whatsappTemplates?: string | null; otaInboundToken?: string | null;
  otaCommissionsJson?: string | null; taxConfigJson?: string | null;
  businessDate?: string | null; nightAuditConfigJson?: string | null;
  waAutomationEnabled?: number; waHoldMinutes?: number; waPhoneNumberId?: string | null;
  directBookConfigJson?: string | null; createdAt: string;
};
export type User = { id: string; hotelId: string; name: string; email: string; passwordHash: string; role: string };
export type RoomType = {
  id: string; hotelId: string; name: string; baseRate: number; capacity: number;
  otaAllotment?: number | null; icalToken?: string | null; icalImportUrl?: string | null;
};
export type Room = {
  id: string; hotelId: string; roomTypeId: string; number: string; floor: string | null;
  housekeeping: string; maintenance: number;
  assignedStaffId?: string | null; assignedStaffName?: string | null;
  hkDirtyAt?: string | null; hkCleanedAt?: string | null;
};
export type HousekeepingStaff = {
  id: string; hotelId: string; name: string; pinHash: string; active: number; createdAt: string;
};
export type MaintenanceTicket = {
  id: string; hotelId: string; roomId: string; roomNumber: string;
  category: string; description: string; photoData?: string | null;
  status: string; markOutOfOrder: number; reportedByName: string;
  resolvedByName?: string | null; createdAt: string; updatedAt: string;
};
export type LostFoundItem = {
  id: string; hotelId: string; roomId?: string | null; roomNumber: string;
  item: string; notes?: string | null; photoData?: string | null;
  foundByName: string; status: string; claimedBy?: string | null;
  createdAt: string; updatedAt: string;
};
export type HousekeepingLog = {
  id: string; hotelId: string; roomId: string; roomNumber: string;
  staffId?: string | null; staffName: string; fromStatus: string;
  toStatus: string; turnaroundMinutes?: number | null; createdAt: string;
};
export type Guest = {
  id: string; hotelId: string; name: string; phone: string; email: string | null;
  idType?: string | null; idNumber?: string | null; nationality?: string | null;
  city?: string | null; vip?: number; blacklisted?: number; preferences?: string | null;
  idImageData?: string | null; notes?: string | null;
};
export type Reservation = {
  id: string; hotelId: string; roomId: string; guestId: string;
  checkIn: string; checkOut: string; guests: number; status: string;
  source: string; ratePerNight: number; notes?: string | null;
  idConsent?: number; vehicleNumber?: string | null;
  checkInAt?: string | null; checkOutAt?: string | null;
  idOverrideReason?: string | null; otaBookingId?: string | null;
  commissionPaisa?: number; createdAt: string;
};
export type FolioCharge = {
  id: string; hotelId: string; reservationId: string; label: string; amount: number;
  businessDate?: string | null; idempotencyKey?: string | null; createdAt?: string;
};
export type Payment = {
  id: string; hotelId: string; reservationId: string; method: string; amount: number;
  reference?: string | null; businessDate?: string | null; createdAt?: string;
};
export type NightAudit = {
  id: string; hotelId: string; businessDate: string; status: string;
  closedAt: string; closedById: string | null; closedByName: string | null;
  roomRevenuePaisa: number; taxTotalPaisa: number; collectedNetPaisa: number;
  cashExpectedPaisa: number; cashCountedPaisa: number; cashVariancePaisa: number;
  varianceReason: string | null; varianceApprovedBy: string | null;
  exceptionsJson: string; reportJson: string; createdAt: string;
};
export type AuditLog = {
  id: string; hotelId: string; actorId: string | null; actorName: string | null;
  action: string; createdAt: string;
};
export type GuestTask = {
  id: string; hotelId: string; reservationId: string; roomNumber: string; guestName: string;
  category: string; details: string | null; status: string; assignedRole: string;
  createdAt: string; updatedAt: string;
};
export type WhatsAppLog = {
  id: string; hotelId: string; reservationId: string | null; phone: string;
  template: string; message: string; direction: string; status: string;
  humanTakeover: number; externalMessageId?: string | null;
  needsApproval?: number; approvedBy?: string | null; createdAt: string;
};
export type WhatsAppHold = {
  id: string; hotelId: string; phone: string; guestName: string;
  roomTypeId: string; roomId: string; checkIn: string; checkOut: string;
  guests: number; totalPaisa: number; depositAmountPaisa: number;
  status: string; expiresAt: string; reservationId?: string | null; createdAt: string;
};
export type PromoCode = {
  id: string; hotelId: string; code: string; discountType: string; value: number;
  validFrom?: string | null; validTo?: string | null; roomTypeId?: string | null;
  maxUses: number; usedCount: number; active: number; createdAt: string;
};
export type DirectHold = {
  id: string; hotelId: string; roomTypeId: string; roomId: string;
  checkIn: string; checkOut: string; guests: number;
  promoCode?: string | null; packageId?: string | null;
  totalPaisa: number; depositPaisa: number; expiresAt: string; status: string; createdAt: string;
};
export type AbandonedBooking = {
  id: string; hotelId: string; guestName?: string | null; phone: string;
  checkIn: string; checkOut: string; roomTypeId?: string | null;
  consent: number; status: string; createdAt: string;
};
export type TaxInvoice = {
  id: string; hotelId: string; reservationId: string; invoiceNumber: string;
  kind: string; linkedInvoiceId?: string | null; guestName: string; buyerNtn?: string | null;
  paymentMethod: string; paymentClass: string; subtotalPaisa: number;
  roomTaxPaisa: number; foodTaxPaisa: number; servicesTaxPaisa: number; bedTaxPaisa: number;
  totalTaxPaisa: number; totalPaisa: number; authority: string; authorityStatus: string;
  authorityInvoiceNo?: string | null; qrPayload?: string | null; authorityResponseJson?: string | null;
  voidReason?: string | null; issuedById?: string | null; issuedByName?: string | null; createdAt: string;
};
export type MenuItem = {
  id: string; hotelId: string; category: string; name: string; pricePaisa: number;
  taxCategory: string; available: number; isSample: number; createdAt: string;
};
export type PosOrder = {
  id: string; hotelId: string; orderNumber: string; orderType: string; tableOrRoom: string;
  reservationId?: string | null; status: string; itemsJson: string;
  subtotalPaisa: number; discountPaisa: number; taxPaisa: number; totalPaisa: number;
  paymentStatus: string; paymentMethod?: string | null; voidReason?: string | null;
  createdById?: string | null; createdByName?: string | null; createdAt: string; updatedAt: string;
};
export type CorporateAccount = {
  id: string; hotelId: string; kind: string; name: string; contactName?: string | null;
  phone?: string | null; ntn?: string | null; paymentTerms: string;
  creditLimitPaisa: number; commissionPct: number; active: number; createdAt: string;
};
export type LedgerInvoice = {
  id: string; hotelId: string; accountId: string; reservationId?: string | null;
  invoiceNumber: string; description: string; amountPaisa: number; paidPaisa: number;
  dueDate: string; status: string; overrideReason?: string | null; createdAt: string;
};
export type LedgerPayment = {
  id: string; hotelId: string; accountId: string; ledgerInvoiceId: string;
  method: string; amountPaisa: number; reference?: string | null; createdById?: string | null; createdAt: string;
};
export type AgentCommission = {
  id: string; hotelId: string; accountId: string; reservationId: string;
  guestName: string; checkIn: string; checkOut: string; bookingAmountPaisa: number;
  commissionPct: number; commissionPaisa: number; status: string;
  paidMethod?: string | null; paidAt?: string | null; createdAt: string;
};
export type ApiKey = {
  id: string; hotelId: string; name: string; keyPrefix: string; keyHash: string;
  scopesJson: string; ipAllowlistJson?: string | null; rateLimitPerMin: number;
  revoked: number; lastUsedAt?: string | null; createdById?: string | null; createdAt: string;
};
export type WebhookSubscription = {
  id: string; hotelId: string; url: string; secret: string; eventsJson: string;
  active: number; createdAt: string;
};
export type WebhookDelivery = {
  id: string; hotelId: string; subscriptionId: string; event: string;
  payloadJson: string; status: string; attempts: number;
  responseStatus?: number | null; errorMessage?: string | null; createdAt: string;
};
export type UserHotel = { userId: string; hotelId: string; role: string };
export type TrialLead = {
  id: string; name: string; hotelName: string; rooms: string; city: string;
  whatsapp: string; createdAt: string;
};
export type ImportBatch = {
  id: string; hotelId: string; actorName: string; kind: string; fileName: string;
  importedCount: number; skippedCount: number; failedCount: number;
  createdIdsJson: string; status: string; createdAt: string;
};
export type OtaRoomMapping = {
  id: string; hotelId: string; channel: string; otaRoomName: string; roomTypeId: string;
};
export type OtaDraft = {
  id: string; hotelId: string; source: string; otaBookingId: string | null;
  action: string; status: string; guestName: string; phone: string;
  checkIn: string; checkOut: string; otaRoomName: string; roomTypeId: string | null;
  guests: number; totalPaisa: number; commissionPaisa: number;
  rawText: string; parseError: string | null; linkedReservationId: string | null;
  createdAt: string;
};
export type IcalBlock = {
  id: string; hotelId: string; roomTypeId: string; uid: string;
  checkIn: string; checkOut: string; summary: string; createdAt: string;
};
export type SyncIdempotency = {
  idempotencyKey: string; hotelId: string; actionType: string;
  resultJson: string; createdAt: string;
};
export type SyncConflict = {
  id: string; hotelId: string; idempotencyKey: string; actionType: string;
  summary: string; payloadJson: string; conflictReason: string;
  existingReservationId: string | null; status: string; createdAt: string;
};

type D1Prepared = {
  bind: (...values: unknown[]) => D1Prepared;
  first: <T = unknown>() => Promise<T | null>;
  all: <T = unknown>() => Promise<{ results: T[] }>;
  run: () => Promise<unknown>;
};
type D1Database = {
  prepare: (sql: string) => D1Prepared;
  batch: (stmts: D1Prepared[]) => Promise<unknown[]>;
};

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS Hotel (
    id TEXT PRIMARY KEY, slug TEXT UNIQUE NOT NULL, name TEXT NOT NULL, city TEXT NOT NULL,
    address TEXT NOT NULL, phone TEXT NOT NULL, whatsapp TEXT, currency TEXT DEFAULT 'PKR',
    checkInTime TEXT DEFAULT '14:00', checkOutTime TEXT DEFAULT '12:00',
    wifiSsid TEXT, wifiPassword TEXT, googleReviewUrl TEXT,
    idRetentionDays INTEGER DEFAULT 90, registerFormat TEXT DEFAULT 'standard', createdAt TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS User (
    id TEXT PRIMARY KEY, hotelId TEXT NOT NULL REFERENCES Hotel(id), name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL, passwordHash TEXT NOT NULL, role TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS RoomType (
    id TEXT PRIMARY KEY, hotelId TEXT NOT NULL REFERENCES Hotel(id), name TEXT NOT NULL,
    baseRate INTEGER NOT NULL, capacity INTEGER DEFAULT 2)`,
  `CREATE TABLE IF NOT EXISTS Room (
    id TEXT PRIMARY KEY, hotelId TEXT NOT NULL REFERENCES Hotel(id),
    roomTypeId TEXT NOT NULL REFERENCES RoomType(id), number TEXT NOT NULL, floor TEXT,
    housekeeping TEXT DEFAULT 'clean', maintenance INTEGER DEFAULT 0,
    UNIQUE(hotelId, number))`,
  `CREATE TABLE IF NOT EXISTS Guest (
    id TEXT PRIMARY KEY, hotelId TEXT NOT NULL REFERENCES Hotel(id), name TEXT NOT NULL,
    phone TEXT NOT NULL, email TEXT, idType TEXT, idNumber TEXT, vip INTEGER DEFAULT 0, notes TEXT)`,
  `CREATE TABLE IF NOT EXISTS Reservation (
    id TEXT PRIMARY KEY, hotelId TEXT NOT NULL REFERENCES Hotel(id),
    roomId TEXT NOT NULL REFERENCES Room(id), guestId TEXT NOT NULL REFERENCES Guest(id),
    checkIn TEXT NOT NULL, checkOut TEXT NOT NULL, guests INTEGER DEFAULT 2,
    status TEXT DEFAULT 'confirmed', source TEXT NOT NULL, ratePerNight INTEGER NOT NULL,
    notes TEXT, idConsent INTEGER DEFAULT 0, createdAt TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS FolioCharge (
    id TEXT PRIMARY KEY, hotelId TEXT NOT NULL, reservationId TEXT NOT NULL REFERENCES Reservation(id),
    label TEXT NOT NULL, amount INTEGER NOT NULL, createdById TEXT, createdAt TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS Payment (
    id TEXT PRIMARY KEY, hotelId TEXT NOT NULL, reservationId TEXT NOT NULL REFERENCES Reservation(id),
    method TEXT NOT NULL, amount INTEGER NOT NULL, reference TEXT, createdById TEXT, createdAt TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS AuditLog (
    id TEXT PRIMARY KEY, hotelId TEXT NOT NULL REFERENCES Hotel(id), actorId TEXT,
    actorName TEXT, action TEXT NOT NULL, createdAt TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS GuestTask (
    id TEXT PRIMARY KEY, hotelId TEXT NOT NULL REFERENCES Hotel(id),
    reservationId TEXT NOT NULL REFERENCES Reservation(id),
    roomNumber TEXT NOT NULL, guestName TEXT NOT NULL, category TEXT NOT NULL,
    details TEXT, status TEXT DEFAULT 'pending', assignedRole TEXT DEFAULT 'HOUSEKEEPING',
    createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS WhatsAppLog (
    id TEXT PRIMARY KEY, hotelId TEXT NOT NULL REFERENCES Hotel(id),
    reservationId TEXT, phone TEXT NOT NULL, template TEXT NOT NULL,
    message TEXT NOT NULL, direction TEXT DEFAULT 'outbound', status TEXT DEFAULT 'sent',
    humanTakeover INTEGER DEFAULT 0, createdAt TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS UserHotel (
    userId TEXT NOT NULL REFERENCES User(id),
    hotelId TEXT NOT NULL REFERENCES Hotel(id),
    role TEXT NOT NULL,
    PRIMARY KEY (userId, hotelId))`,
  `CREATE TABLE IF NOT EXISTS TrialLead (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    hotelName TEXT NOT NULL,
    rooms TEXT NOT NULL,
    city TEXT NOT NULL,
    whatsapp TEXT NOT NULL,
    createdAt TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS ImportBatch (
    id TEXT PRIMARY KEY,
    hotelId TEXT NOT NULL REFERENCES Hotel(id),
    actorName TEXT NOT NULL,
    kind TEXT NOT NULL,
    fileName TEXT NOT NULL,
    importedCount INTEGER DEFAULT 0,
    skippedCount INTEGER DEFAULT 0,
    failedCount INTEGER DEFAULT 0,
    createdIdsJson TEXT NOT NULL,
    status TEXT DEFAULT 'completed',
    createdAt TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS OtaRoomMapping (
    id TEXT PRIMARY KEY,
    hotelId TEXT NOT NULL REFERENCES Hotel(id),
    channel TEXT NOT NULL,
    otaRoomName TEXT NOT NULL,
    roomTypeId TEXT NOT NULL REFERENCES RoomType(id),
    UNIQUE(hotelId, channel, otaRoomName))`,
  `CREATE TABLE IF NOT EXISTS OtaDraft (
    id TEXT PRIMARY KEY,
    hotelId TEXT NOT NULL REFERENCES Hotel(id),
    source TEXT NOT NULL,
    otaBookingId TEXT,
    action TEXT NOT NULL,
    status TEXT DEFAULT 'pending',
    guestName TEXT NOT NULL,
    phone TEXT NOT NULL,
    checkIn TEXT NOT NULL,
    checkOut TEXT NOT NULL,
    otaRoomName TEXT NOT NULL,
    roomTypeId TEXT,
    guests INTEGER DEFAULT 2,
    totalPaisa INTEGER DEFAULT 0,
    commissionPaisa INTEGER DEFAULT 0,
    rawText TEXT NOT NULL,
    parseError TEXT,
    linkedReservationId TEXT,
    createdAt TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS IcalBlock (
    id TEXT PRIMARY KEY,
    hotelId TEXT NOT NULL REFERENCES Hotel(id),
    roomTypeId TEXT NOT NULL REFERENCES RoomType(id),
    uid TEXT NOT NULL,
    checkIn TEXT NOT NULL,
    checkOut TEXT NOT NULL,
    summary TEXT NOT NULL,
    createdAt TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS SyncIdempotency (
    idempotencyKey TEXT PRIMARY KEY,
    hotelId TEXT NOT NULL REFERENCES Hotel(id),
    actionType TEXT NOT NULL,
    resultJson TEXT NOT NULL,
    createdAt TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS SyncConflict (
    id TEXT PRIMARY KEY,
    hotelId TEXT NOT NULL REFERENCES Hotel(id),
    idempotencyKey TEXT NOT NULL,
    actionType TEXT NOT NULL,
    summary TEXT NOT NULL,
    payloadJson TEXT NOT NULL,
    conflictReason TEXT NOT NULL,
    existingReservationId TEXT,
    status TEXT DEFAULT 'open',
    createdAt TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS NightAudit (
    id TEXT PRIMARY KEY,
    hotelId TEXT NOT NULL REFERENCES Hotel(id),
    businessDate TEXT NOT NULL,
    status TEXT DEFAULT 'closed',
    closedAt TEXT NOT NULL,
    closedById TEXT,
    closedByName TEXT,
    roomRevenuePaisa INTEGER DEFAULT 0,
    taxTotalPaisa INTEGER DEFAULT 0,
    collectedNetPaisa INTEGER DEFAULT 0,
    cashExpectedPaisa INTEGER DEFAULT 0,
    cashCountedPaisa INTEGER DEFAULT 0,
    cashVariancePaisa INTEGER DEFAULT 0,
    varianceReason TEXT,
    varianceApprovedBy TEXT,
    exceptionsJson TEXT NOT NULL,
    reportJson TEXT NOT NULL,
    createdAt TEXT NOT NULL,
    UNIQUE(hotelId, businessDate))`,
  `CREATE TABLE IF NOT EXISTS HousekeepingStaff (
    id TEXT PRIMARY KEY,
    hotelId TEXT NOT NULL REFERENCES Hotel(id),
    name TEXT NOT NULL,
    pinHash TEXT NOT NULL,
    active INTEGER DEFAULT 1,
    createdAt TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS MaintenanceTicket (
    id TEXT PRIMARY KEY,
    hotelId TEXT NOT NULL REFERENCES Hotel(id),
    roomId TEXT NOT NULL REFERENCES Room(id),
    roomNumber TEXT NOT NULL,
    category TEXT NOT NULL,
    description TEXT NOT NULL,
    photoData TEXT,
    status TEXT DEFAULT 'open',
    markOutOfOrder INTEGER DEFAULT 0,
    reportedByName TEXT NOT NULL,
    resolvedByName TEXT,
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS LostFoundItem (
    id TEXT PRIMARY KEY,
    hotelId TEXT NOT NULL REFERENCES Hotel(id),
    roomId TEXT,
    roomNumber TEXT NOT NULL,
    item TEXT NOT NULL,
    notes TEXT,
    photoData TEXT,
    foundByName TEXT NOT NULL,
    status TEXT DEFAULT 'found',
    claimedBy TEXT,
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS HousekeepingLog (
    id TEXT PRIMARY KEY,
    hotelId TEXT NOT NULL REFERENCES Hotel(id),
    roomId TEXT NOT NULL,
    roomNumber TEXT NOT NULL,
    staffId TEXT,
    staffName TEXT NOT NULL,
    fromStatus TEXT NOT NULL,
    toStatus TEXT NOT NULL,
    turnaroundMinutes INTEGER,
    createdAt TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS WhatsAppHold (
    id TEXT PRIMARY KEY,
    hotelId TEXT NOT NULL REFERENCES Hotel(id),
    phone TEXT NOT NULL,
    guestName TEXT NOT NULL,
    roomTypeId TEXT NOT NULL REFERENCES RoomType(id),
    roomId TEXT NOT NULL REFERENCES Room(id),
    checkIn TEXT NOT NULL,
    checkOut TEXT NOT NULL,
    guests INTEGER DEFAULT 2,
    totalPaisa INTEGER NOT NULL,
    depositAmountPaisa INTEGER DEFAULT 0,
    status TEXT DEFAULT 'active',
    expiresAt TEXT NOT NULL,
    reservationId TEXT,
    createdAt TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS PromoCode (
    id TEXT PRIMARY KEY,
    hotelId TEXT NOT NULL REFERENCES Hotel(id),
    code TEXT NOT NULL,
    discountType TEXT NOT NULL,
    value INTEGER NOT NULL,
    validFrom TEXT,
    validTo TEXT,
    roomTypeId TEXT,
    maxUses INTEGER DEFAULT 100,
    usedCount INTEGER DEFAULT 0,
    active INTEGER DEFAULT 1,
    createdAt TEXT NOT NULL,
    UNIQUE(hotelId, code))`,
  `CREATE TABLE IF NOT EXISTS DirectHold (
    id TEXT PRIMARY KEY,
    hotelId TEXT NOT NULL REFERENCES Hotel(id),
    roomTypeId TEXT NOT NULL REFERENCES RoomType(id),
    roomId TEXT NOT NULL REFERENCES Room(id),
    checkIn TEXT NOT NULL,
    checkOut TEXT NOT NULL,
    guests INTEGER DEFAULT 2,
    promoCode TEXT,
    packageId TEXT,
    totalPaisa INTEGER NOT NULL,
    depositPaisa INTEGER DEFAULT 0,
    expiresAt TEXT NOT NULL,
    status TEXT DEFAULT 'active',
    createdAt TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS AbandonedBooking (
    id TEXT PRIMARY KEY,
    hotelId TEXT NOT NULL REFERENCES Hotel(id),
    guestName TEXT,
    phone TEXT NOT NULL,
    checkIn TEXT NOT NULL,
    checkOut TEXT NOT NULL,
    roomTypeId TEXT,
    consent INTEGER DEFAULT 0,
    status TEXT DEFAULT 'abandoned',
    createdAt TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS TaxInvoice (
    id TEXT PRIMARY KEY,
    hotelId TEXT NOT NULL REFERENCES Hotel(id),
    reservationId TEXT NOT NULL REFERENCES Reservation(id),
    invoiceNumber TEXT NOT NULL,
    kind TEXT DEFAULT 'invoice',
    linkedInvoiceId TEXT,
    guestName TEXT NOT NULL,
    buyerNtn TEXT,
    paymentMethod TEXT NOT NULL,
    paymentClass TEXT NOT NULL,
    subtotalPaisa INTEGER NOT NULL,
    roomTaxPaisa INTEGER DEFAULT 0,
    foodTaxPaisa INTEGER DEFAULT 0,
    servicesTaxPaisa INTEGER DEFAULT 0,
    bedTaxPaisa INTEGER DEFAULT 0,
    totalTaxPaisa INTEGER DEFAULT 0,
    totalPaisa INTEGER NOT NULL,
    authority TEXT DEFAULT 'none',
    authorityStatus TEXT DEFAULT 'draft',
    authorityInvoiceNo TEXT,
    qrPayload TEXT,
    authorityResponseJson TEXT,
    voidReason TEXT,
    issuedById TEXT,
    issuedByName TEXT,
    createdAt TEXT NOT NULL,
    UNIQUE(hotelId, invoiceNumber))`,
  `CREATE TABLE IF NOT EXISTS MenuItem (
    id TEXT PRIMARY KEY,
    hotelId TEXT NOT NULL REFERENCES Hotel(id),
    category TEXT NOT NULL,
    name TEXT NOT NULL,
    pricePaisa INTEGER NOT NULL,
    taxCategory TEXT DEFAULT 'food',
    available INTEGER DEFAULT 1,
    isSample INTEGER DEFAULT 0,
    createdAt TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS PosOrder (
    id TEXT PRIMARY KEY,
    hotelId TEXT NOT NULL REFERENCES Hotel(id),
    orderNumber TEXT NOT NULL,
    orderType TEXT NOT NULL,
    tableOrRoom TEXT NOT NULL,
    reservationId TEXT,
    status TEXT DEFAULT 'new',
    itemsJson TEXT NOT NULL,
    subtotalPaisa INTEGER NOT NULL,
    discountPaisa INTEGER DEFAULT 0,
    taxPaisa INTEGER DEFAULT 0,
    totalPaisa INTEGER NOT NULL,
    paymentStatus TEXT DEFAULT 'unpaid',
    paymentMethod TEXT,
    voidReason TEXT,
    createdById TEXT,
    createdByName TEXT,
    createdAt TEXT NOT NULL,
    updatedAt TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS CorporateAccount (
    id TEXT PRIMARY KEY,
    hotelId TEXT NOT NULL REFERENCES Hotel(id),
    kind TEXT NOT NULL,
    name TEXT NOT NULL,
    contactName TEXT,
    phone TEXT,
    ntn TEXT,
    paymentTerms TEXT DEFAULT 'Net 30',
    creditLimitPaisa INTEGER DEFAULT 0,
    commissionPct REAL DEFAULT 0,
    active INTEGER DEFAULT 1,
    createdAt TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS LedgerInvoice (
    id TEXT PRIMARY KEY,
    hotelId TEXT NOT NULL REFERENCES Hotel(id),
    accountId TEXT NOT NULL REFERENCES CorporateAccount(id),
    reservationId TEXT,
    invoiceNumber TEXT NOT NULL,
    description TEXT NOT NULL,
    amountPaisa INTEGER NOT NULL,
    paidPaisa INTEGER DEFAULT 0,
    dueDate TEXT NOT NULL,
    status TEXT DEFAULT 'open',
    overrideReason TEXT,
    createdAt TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS LedgerPayment (
    id TEXT PRIMARY KEY,
    hotelId TEXT NOT NULL REFERENCES Hotel(id),
    accountId TEXT NOT NULL REFERENCES CorporateAccount(id),
    ledgerInvoiceId TEXT NOT NULL REFERENCES LedgerInvoice(id),
    method TEXT NOT NULL,
    amountPaisa INTEGER NOT NULL,
    reference TEXT,
    createdById TEXT,
    createdAt TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS AgentCommission (
    id TEXT PRIMARY KEY,
    hotelId TEXT NOT NULL REFERENCES Hotel(id),
    accountId TEXT NOT NULL REFERENCES CorporateAccount(id),
    reservationId TEXT NOT NULL REFERENCES Reservation(id),
    guestName TEXT NOT NULL,
    checkIn TEXT NOT NULL,
    checkOut TEXT NOT NULL,
    bookingAmountPaisa INTEGER NOT NULL,
    commissionPct REAL NOT NULL,
    commissionPaisa INTEGER NOT NULL,
    status TEXT DEFAULT 'payable',
    paidMethod TEXT,
    paidAt TEXT,
    createdAt TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS ApiKey (
    id TEXT PRIMARY KEY,
    hotelId TEXT NOT NULL REFERENCES Hotel(id),
    name TEXT NOT NULL,
    keyPrefix TEXT NOT NULL,
    keyHash TEXT UNIQUE NOT NULL,
    scopesJson TEXT NOT NULL,
    ipAllowlistJson TEXT,
    rateLimitPerMin INTEGER DEFAULT 60,
    revoked INTEGER DEFAULT 0,
    lastUsedAt TEXT,
    createdById TEXT,
    createdAt TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS WebhookSubscription (
    id TEXT PRIMARY KEY,
    hotelId TEXT NOT NULL REFERENCES Hotel(id),
    url TEXT NOT NULL,
    secret TEXT NOT NULL,
    eventsJson TEXT NOT NULL,
    active INTEGER DEFAULT 1,
    createdAt TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS WebhookDelivery (
    id TEXT PRIMARY KEY,
    hotelId TEXT NOT NULL REFERENCES Hotel(id),
    subscriptionId TEXT NOT NULL REFERENCES WebhookSubscription(id),
    event TEXT NOT NULL,
    payloadJson TEXT NOT NULL,
    status TEXT NOT NULL,
    attempts INTEGER DEFAULT 1,
    responseStatus INTEGER,
    errorMessage TEXT,
    createdAt TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_res_hotel ON Reservation(hotelId, checkIn)`,
  `CREATE INDEX IF NOT EXISTS idx_res_room ON Reservation(roomId, checkIn, checkOut)`,
  `CREATE INDEX IF NOT EXISTS idx_charge_hotel ON FolioCharge(hotelId, reservationId)`,
  `CREATE INDEX IF NOT EXISTS idx_payment_hotel ON Payment(hotelId, reservationId)`,
  `CREATE INDEX IF NOT EXISTS idx_audit_hotel ON AuditLog(hotelId, createdAt)`,
  `CREATE INDEX IF NOT EXISTS idx_guest_hotel ON Guest(hotelId)`,
  `CREATE INDEX IF NOT EXISTS idx_room_hotel ON Room(hotelId)`,
  `CREATE INDEX IF NOT EXISTS idx_task_hotel ON GuestTask(hotelId, status)`,
  `CREATE INDEX IF NOT EXISTS idx_wa_hotel ON WhatsAppLog(hotelId, createdAt)`,
];

function getD1(): D1Database | undefined {
  const raw = (globalThis as Record<symbol, unknown>)[Symbol.for("__cloudflare-context__")] as
    | { getStore?: () => { env?: { DB?: D1Database } }; env?: { DB?: D1Database } }
    | undefined;
  const ctx = raw?.getStore ? raw.getStore() : raw;
  return ctx?.env?.DB;
}

let d1SchemaReady = false;
async function ensureD1Schema(d1: D1Database) {
  if (d1SchemaReady) return;
  const exists = await d1.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='Hotel'").first();
  if (!exists) {
    await d1.batch(SCHEMA_STATEMENTS.map((s) => d1.prepare(s)));
  } else {
    const taskExists = await d1.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='GuestTask'").first();
    if (!taskExists) {
      await d1.batch([
        ...SCHEMA_STATEMENTS.slice(9),
      ].map((s) => d1.prepare(s)));
    }
    const ensureD1Col = async (table: string, col: string, def: string) => {
      const info = await d1.prepare(`PRAGMA table_info(${table})`).all<{ name: string }>();
      if (!(info.results || []).some((c) => c.name === col)) {
        await d1.prepare(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`).run();
      }
    };
    await ensureD1Col("Hotel", "wifiSsid", "TEXT");
    await ensureD1Col("Hotel", "wifiPassword", "TEXT");
    await ensureD1Col("Hotel", "googleReviewUrl", "TEXT");
    await ensureD1Col("Hotel", "idRetentionDays", "INTEGER DEFAULT 90");
    await ensureD1Col("Hotel", "registerFormat", "TEXT DEFAULT 'standard'");
    await ensureD1Col("Hotel", "registerLicenseNo", "TEXT");
    await ensureD1Col("Hotel", "breakfastTime", "TEXT");
    await ensureD1Col("Hotel", "paymentAccountDetails", "TEXT");
    await ensureD1Col("Hotel", "whatsappTemplates", "TEXT");
    await ensureD1Col("Hotel", "otaInboundToken", "TEXT");
    await ensureD1Col("Hotel", "otaCommissionsJson", "TEXT");
    await ensureD1Col("Hotel", "taxConfigJson", "TEXT");
    await ensureD1Col("Hotel", "businessDate", "TEXT");
    await ensureD1Col("Hotel", "nightAuditConfigJson", "TEXT");
    await ensureD1Col("Hotel", "waAutomationEnabled", "INTEGER DEFAULT 1");
    await ensureD1Col("Hotel", "waHoldMinutes", "INTEGER DEFAULT 120");
    await ensureD1Col("Hotel", "waPhoneNumberId", "TEXT");
    await ensureD1Col("Hotel", "directBookConfigJson", "TEXT");
    await d1.prepare(SCHEMA_STATEMENTS.find((s) => s.includes("PromoCode"))!).run();
    await d1.prepare(SCHEMA_STATEMENTS.find((s) => s.includes("DirectHold"))!).run();
    await d1.prepare(SCHEMA_STATEMENTS.find((s) => s.includes("AbandonedBooking"))!).run();
    await d1.prepare(SCHEMA_STATEMENTS.find((s) => s.includes("TaxInvoice"))!).run();
    await d1.prepare(SCHEMA_STATEMENTS.find((s) => s.includes("MenuItem"))!).run();
    await d1.prepare(SCHEMA_STATEMENTS.find((s) => s.includes("PosOrder"))!).run();
    await d1.prepare(SCHEMA_STATEMENTS.find((s) => s.includes("CorporateAccount"))!).run();
    await d1.prepare(SCHEMA_STATEMENTS.find((s) => s.includes("LedgerInvoice"))!).run();
    await d1.prepare(SCHEMA_STATEMENTS.find((s) => s.includes("LedgerPayment"))!).run();
    await d1.prepare(SCHEMA_STATEMENTS.find((s) => s.includes("AgentCommission"))!).run();
    await d1.prepare(SCHEMA_STATEMENTS.find((s) => s.includes("ApiKey"))!).run();
    await d1.prepare(SCHEMA_STATEMENTS.find((s) => s.includes("WebhookSubscription"))!).run();
    await d1.prepare(SCHEMA_STATEMENTS.find((s) => s.includes("WebhookDelivery"))!).run();
    await ensureD1Col("WhatsAppLog", "externalMessageId", "TEXT");
    await ensureD1Col("WhatsAppLog", "needsApproval", "INTEGER DEFAULT 0");
    await ensureD1Col("WhatsAppLog", "approvedBy", "TEXT");
    await d1.prepare(SCHEMA_STATEMENTS.find((s) => s.includes("WhatsAppHold"))!).run();
    await ensureD1Col("FolioCharge", "businessDate", "TEXT");
    await ensureD1Col("FolioCharge", "idempotencyKey", "TEXT");
    await ensureD1Col("Payment", "businessDate", "TEXT");
    await ensureD1Col("Room", "assignedStaffId", "TEXT");
    await ensureD1Col("Room", "assignedStaffName", "TEXT");
    await ensureD1Col("Room", "hkDirtyAt", "TEXT");
    await ensureD1Col("Room", "hkCleanedAt", "TEXT");
    await d1.prepare(SCHEMA_STATEMENTS.find((s) => s.includes("NightAudit"))!).run();
    await d1.prepare(SCHEMA_STATEMENTS.find((s) => s.includes("HousekeepingStaff"))!).run();
    await d1.prepare(SCHEMA_STATEMENTS.find((s) => s.includes("MaintenanceTicket"))!).run();
    await d1.prepare(SCHEMA_STATEMENTS.find((s) => s.includes("LostFoundItem"))!).run();
    await d1.prepare(SCHEMA_STATEMENTS.find((s) => s.includes("HousekeepingLog"))!).run();
    await ensureD1Col("RoomType", "otaAllotment", "INTEGER");
    await ensureD1Col("RoomType", "icalToken", "TEXT");
    await ensureD1Col("RoomType", "icalImportUrl", "TEXT");
    await ensureD1Col("Guest", "nationality", "TEXT DEFAULT 'Pakistani'");
    await ensureD1Col("Guest", "city", "TEXT");
    await ensureD1Col("Guest", "blacklisted", "INTEGER DEFAULT 0");
    await ensureD1Col("Guest", "preferences", "TEXT");
    await ensureD1Col("Guest", "idImageData", "TEXT");
    await ensureD1Col("Reservation", "idConsent", "INTEGER DEFAULT 0");
    await ensureD1Col("Reservation", "vehicleNumber", "TEXT");
    await ensureD1Col("Reservation", "checkInAt", "TEXT");
    await ensureD1Col("Reservation", "checkOutAt", "TEXT");
    await ensureD1Col("Reservation", "idOverrideReason", "TEXT");
    await ensureD1Col("Reservation", "otaBookingId", "TEXT");
    await ensureD1Col("Reservation", "commissionPaisa", "INTEGER DEFAULT 0");
  }
  d1SchemaReady = true;
}

type NodeSqliteDb = {
  exec: (sql: string) => void;
  prepare: (sql: string) => {
    get: (...params: unknown[]) => unknown;
    all: (...params: unknown[]) => unknown[];
    run: (...params: unknown[]) => unknown;
  };
};

const globalForDb = globalThis as unknown as { pmsNodeDb?: NodeSqliteDb };
function getNodeDb(): NodeSqliteDb {
  if (globalForDb.pmsNodeDb) return globalForDb.pmsNodeDb;
  const getBuiltin = (process as unknown as { getBuiltinModule?: (id: string) => unknown }).getBuiltinModule;
  if (!getBuiltin) {
    throw new Error("No Cloudflare D1 binding (DB) found and Node built-in sqlite is unavailable.");
  }
  const sqliteMod = getBuiltin("node:sqlite") as { DatabaseSync: new (path: string) => NodeSqliteDb };
  const pathMod = getBuiltin("node:path") as typeof import("path");
  const fsMod = getBuiltin("node:fs") as typeof import("fs");

  const dbPath = process.env.DATABASE_FILE || pathMod.join(process.cwd(), "prisma", "dev.db");
  fsMod.mkdirSync(pathMod.dirname(dbPath), { recursive: true });
  const db = new sqliteMod.DatabaseSync(dbPath);
  db.exec("PRAGMA busy_timeout = 15000;");
  for (const stmt of SCHEMA_STATEMENTS) db.exec(stmt + ";");

  const ensureColumn = (table: string, col: string, def: string) => {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
    if (!cols.some((c) => c.name === col)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def};`);
  };
  ensureColumn("Hotel", "wifiSsid", "TEXT");
  ensureColumn("Hotel", "wifiPassword", "TEXT");
  ensureColumn("Hotel", "googleReviewUrl", "TEXT");
  ensureColumn("Hotel", "idRetentionDays", "INTEGER DEFAULT 90");
  ensureColumn("Hotel", "registerFormat", "TEXT DEFAULT 'standard'");
  ensureColumn("Hotel", "registerLicenseNo", "TEXT");
  ensureColumn("Hotel", "breakfastTime", "TEXT");
  ensureColumn("Hotel", "paymentAccountDetails", "TEXT");
  ensureColumn("Hotel", "whatsappTemplates", "TEXT");
  ensureColumn("Hotel", "otaInboundToken", "TEXT");
  ensureColumn("Hotel", "otaCommissionsJson", "TEXT");
  ensureColumn("Hotel", "taxConfigJson", "TEXT");
  ensureColumn("Hotel", "businessDate", "TEXT");
  ensureColumn("Hotel", "nightAuditConfigJson", "TEXT");
  ensureColumn("Hotel", "waAutomationEnabled", "INTEGER DEFAULT 1");
  ensureColumn("Hotel", "waHoldMinutes", "INTEGER DEFAULT 120");
  ensureColumn("Hotel", "waPhoneNumberId", "TEXT");
  ensureColumn("Hotel", "directBookConfigJson", "TEXT");
  ensureColumn("WhatsAppLog", "externalMessageId", "TEXT");
  ensureColumn("WhatsAppLog", "needsApproval", "INTEGER DEFAULT 0");
  ensureColumn("WhatsAppLog", "approvedBy", "TEXT");
  ensureColumn("FolioCharge", "businessDate", "TEXT");
  ensureColumn("FolioCharge", "idempotencyKey", "TEXT");
  ensureColumn("Payment", "businessDate", "TEXT");
  ensureColumn("Room", "assignedStaffId", "TEXT");
  ensureColumn("Room", "assignedStaffName", "TEXT");
  ensureColumn("Room", "hkDirtyAt", "TEXT");
  ensureColumn("Room", "hkCleanedAt", "TEXT");
  ensureColumn("RoomType", "otaAllotment", "INTEGER");
  ensureColumn("RoomType", "icalToken", "TEXT");
  ensureColumn("RoomType", "icalImportUrl", "TEXT");
  ensureColumn("Guest", "vip", "INTEGER DEFAULT 0");
  ensureColumn("Guest", "notes", "TEXT");
  ensureColumn("Guest", "nationality", "TEXT DEFAULT 'Pakistani'");
  ensureColumn("Guest", "city", "TEXT");
  ensureColumn("Guest", "blacklisted", "INTEGER DEFAULT 0");
  ensureColumn("Guest", "preferences", "TEXT");
  ensureColumn("Guest", "idImageData", "TEXT");
  ensureColumn("Reservation", "notes", "TEXT");
  ensureColumn("Reservation", "idConsent", "INTEGER DEFAULT 0");
  ensureColumn("Reservation", "vehicleNumber", "TEXT");
  ensureColumn("Reservation", "checkInAt", "TEXT");
  ensureColumn("Reservation", "checkOutAt", "TEXT");
  ensureColumn("Reservation", "idOverrideReason", "TEXT");
  ensureColumn("Reservation", "otaBookingId", "TEXT");
  ensureColumn("Reservation", "commissionPaisa", "INTEGER DEFAULT 0");

  if (process.env.NODE_ENV !== "production") globalForDb.pmsNodeDb = db;
  return db;
}

export const newId = () => crypto.randomUUID();
export const nowISO = () => new Date().toISOString();

function plain<T>(row: unknown): T {
  return row && typeof row === "object" ? ({ ...row } as T) : (row as T);
}

async function one<T>(sql: string, ...params: (string | number | null)[]): Promise<T | undefined> {
  const d1 = getD1();
  if (d1) {
    await ensureD1Schema(d1);
    const row = await d1.prepare(sql).bind(...params).first<T>();
    return row ? plain<T>(row) : undefined;
  }
  const row = getNodeDb().prepare(sql).get(...params);
  return row ? plain<T>(row) : undefined;
}

async function all<T>(sql: string, ...params: (string | number | null)[]): Promise<T[]> {
  const d1 = getD1();
  if (d1) {
    await ensureD1Schema(d1);
    const res = await d1.prepare(sql).bind(...params).all<T>();
    return (res.results || []).map((r) => plain<T>(r));
  }
  return getNodeDb().prepare(sql).all(...params).map((r) => plain<T>(r));
}

async function run(sql: string, ...params: (string | number | null)[]): Promise<void> {
  const d1 = getD1();
  if (d1) {
    await ensureD1Schema(d1);
    await d1.prepare(sql).bind(...params).run();
    return;
  }
  getNodeDb().prepare(sql).run(...params);
}

export async function transaction<T>(fn: () => Promise<T>): Promise<T> {
  return fn();
}

export const repo = {
  hotels: () => all<Hotel>("SELECT * FROM Hotel ORDER BY createdAt ASC"),
  hotelBySlug: (slug: string) => one<Hotel>("SELECT * FROM Hotel WHERE slug = ?", slug),
  hotelById: (id: string) => one<Hotel>("SELECT * FROM Hotel WHERE id = ?", id),
  insertHotel: (h: Hotel) => run(
    "INSERT INTO Hotel (id,slug,name,city,address,phone,whatsapp,currency,checkInTime,checkOutTime,wifiSsid,wifiPassword,googleReviewUrl,idRetentionDays,registerFormat,createdAt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
    h.id, h.slug, h.name, h.city, h.address, h.phone, h.whatsapp, h.currency, h.checkInTime, h.checkOutTime,
    h.wifiSsid ?? null, h.wifiPassword ?? null, h.googleReviewUrl ?? null,
    h.idRetentionDays ?? 90, h.registerFormat ?? "standard", h.createdAt),
  updateHotelSettings: (id: string, data: { wifiSsid: string | null; wifiPassword: string | null; googleReviewUrl: string | null; idRetentionDays: number; registerFormat: string }) =>
    run("UPDATE Hotel SET wifiSsid = ?, wifiPassword = ?, googleReviewUrl = ?, idRetentionDays = ?, registerFormat = ? WHERE id = ?",
      data.wifiSsid, data.wifiPassword, data.googleReviewUrl, data.idRetentionDays, data.registerFormat, id),
  updateRegisterConfig: (id: string, data: { name: string; address: string; registerLicenseNo: string | null; registerFormat: string }) =>
    run("UPDATE Hotel SET name = ?, address = ?, registerLicenseNo = ?, registerFormat = ? WHERE id = ?",
      data.name, data.address, data.registerLicenseNo, data.registerFormat, id),
  updateWhatsappConfig: (id: string, data: {
    whatsapp: string | null; wifiSsid: string | null; wifiPassword: string | null;
    breakfastTime: string | null; googleReviewUrl: string | null;
    paymentAccountDetails: string | null; whatsappTemplates: string | null;
  }) =>
    run(
      "UPDATE Hotel SET whatsapp = ?, wifiSsid = ?, wifiPassword = ?, breakfastTime = ?, googleReviewUrl = ?, paymentAccountDetails = ?, whatsappTemplates = ? WHERE id = ?",
      data.whatsapp, data.wifiSsid, data.wifiPassword, data.breakfastTime, data.googleReviewUrl, data.paymentAccountDetails, data.whatsappTemplates, id
    ),

  userByEmail: (email: string) => one<User>("SELECT * FROM User WHERE email = ?", email),
  insertUser: (u: User) => run(
    "INSERT INTO User (id,hotelId,name,email,passwordHash,role) VALUES (?,?,?,?,?,?)",
    u.id, u.hotelId, u.name, u.email, u.passwordHash, u.role),
  userHotels: (userId: string) =>
    all<UserHotel & { hotelName: string; hotelCity: string }>(
      "SELECT uh.userId, uh.hotelId, uh.role, h.name as hotelName, h.city as hotelCity FROM UserHotel uh JOIN Hotel h ON uh.hotelId = h.id WHERE uh.userId = ? ORDER BY h.createdAt ASC",
      userId
    ),
  insertUserHotel: (uh: UserHotel) => run(
    "INSERT OR IGNORE INTO UserHotel (userId,hotelId,role) VALUES (?,?,?)",
    uh.userId, uh.hotelId, uh.role),

  roomTypes: (hotelId: string) =>
    all<RoomType>("SELECT * FROM RoomType WHERE hotelId = ? ORDER BY baseRate ASC", hotelId),
  roomTypeById: (hotelId: string, id: string) =>
    one<RoomType>("SELECT * FROM RoomType WHERE hotelId = ? AND id = ?", hotelId, id),
  insertRoomType: (t: RoomType) => run(
    "INSERT INTO RoomType (id,hotelId,name,baseRate,capacity) VALUES (?,?,?,?,?)",
    t.id, t.hotelId, t.name, t.baseRate, t.capacity),
  setRoomTypeRate: (hotelId: string, id: string, baseRate: number) =>
    run("UPDATE RoomType SET baseRate = ? WHERE hotelId = ? AND id = ?", baseRate, hotelId, id),

  rooms: (hotelId: string) =>
    all<Room>("SELECT * FROM Room WHERE hotelId = ? ORDER BY number ASC", hotelId),
  roomById: (hotelId: string, id: string) =>
    one<Room>("SELECT * FROM Room WHERE hotelId = ? AND id = ?", hotelId, id),
  insertRoom: (r: Room) => run(
    "INSERT INTO Room (id,hotelId,roomTypeId,number,floor,housekeeping,maintenance) VALUES (?,?,?,?,?,?,?)",
    r.id, r.hotelId, r.roomTypeId, r.number, r.floor, r.housekeeping, r.maintenance),
  setHousekeeping: (id: string, status: string, dirtyAt?: string | null, cleanedAt?: string | null) =>
    dirtyAt !== undefined
      ? run("UPDATE Room SET housekeeping = ?, hkDirtyAt = ? WHERE id = ?", status, dirtyAt, id)
      : cleanedAt !== undefined
      ? run("UPDATE Room SET housekeeping = ?, hkCleanedAt = ? WHERE id = ?", status, cleanedAt, id)
      : run("UPDATE Room SET housekeeping = ? WHERE id = ?", status, id),
  setRoomAssignee: (hotelId: string, id: string, staffId: string | null, staffName: string | null) =>
    run("UPDATE Room SET assignedStaffId = ?, assignedStaffName = ? WHERE hotelId = ? AND id = ?", staffId, staffName, hotelId, id),
  setRoomMaintenance: (id: string, maintenance: number) =>
    run("UPDATE Room SET maintenance = ? WHERE id = ?", maintenance, id),

  guests: (hotelId: string) =>
    all<Guest>("SELECT * FROM Guest WHERE hotelId = ? ORDER BY name ASC", hotelId),
  guestById: (id: string) => one<Guest>("SELECT * FROM Guest WHERE id = ?", id),
  insertGuest: (g: Guest) => run(
    "INSERT INTO Guest (id,hotelId,name,phone,email,idType,idNumber,nationality,city,blacklisted,preferences,idImageData) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
    g.id, g.hotelId, g.name, g.phone, g.email, g.idType ?? null, g.idNumber ?? null, g.nationality ?? "Pakistani", g.city ?? null, g.blacklisted ?? 0, g.preferences ?? null, g.idImageData ?? null),
  setGuestIdImage: (hotelId: string, id: string, idImageData: string | null) =>
    run("UPDATE Guest SET idImageData = ? WHERE hotelId = ? AND id = ?", idImageData, hotelId, id),
  setGuestVip: (hotelId: string, id: string, vip: number) =>
    run("UPDATE Guest SET vip = ? WHERE hotelId = ? AND id = ?", vip, hotelId, id),
  updateGuestDetails: (id: string, email: string | null, idType: string | null, idNumber: string | null) =>
    run("UPDATE Guest SET email = ?, idType = ?, idNumber = ? WHERE id = ?", email, idType, idNumber, id),
  purgeExpiredGuestIds: (hotelId: string, cutoffIso: string) =>
    run(
      "UPDATE Guest SET idNumber = NULL, idImageData = NULL WHERE hotelId = ? AND (idNumber IS NOT NULL OR idImageData IS NOT NULL) AND id IN (SELECT guestId FROM Reservation WHERE hotelId = ? AND checkOut < ? AND status IN ('checked_out','cancelled'))",
      hotelId, hotelId, cutoffIso
    ),

  reservations: (hotelId: string) =>
    all<Reservation>("SELECT * FROM Reservation WHERE hotelId = ? ORDER BY checkIn ASC", hotelId),
  reservationById: (hotelId: string, id: string) =>
    one<Reservation>("SELECT * FROM Reservation WHERE hotelId = ? AND id = ?", hotelId, id),
  reservationPublicById: (id: string) =>
    one<Reservation>("SELECT * FROM Reservation WHERE id = ?", id),
  insertReservation: (r: Reservation) => run(
    "INSERT INTO Reservation (id,hotelId,roomId,guestId,checkIn,checkOut,guests,status,source,ratePerNight,notes,idConsent,vehicleNumber,checkInAt,checkOutAt,idOverrideReason,otaBookingId,commissionPaisa,createdAt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
    r.id, r.hotelId, r.roomId, r.guestId, r.checkIn, r.checkOut, r.guests, r.status, r.source, r.ratePerNight, r.notes ?? null, r.idConsent ?? 0, r.vehicleNumber ?? null, r.checkInAt ?? null, r.checkOutAt ?? null, r.idOverrideReason ?? null, r.otaBookingId ?? null, r.commissionPaisa ?? 0, r.createdAt),
  setReservationCheckTimes: (id: string, field: "checkInAt" | "checkOutAt", value: string) =>
    run(`UPDATE Reservation SET ${field} = ? WHERE id = ?`, value, id),
  setReservationStatus: (id: string, status: string) =>
    run("UPDATE Reservation SET status = ? WHERE id = ?", status, id),
  setReservationNotes: (id: string, notes: string) =>
    run("UPDATE Reservation SET notes = ? WHERE id = ?", notes, id),
  shiftReservationRoom: (id: string, roomId: string, ratePerNight: number) =>
    run("UPDATE Reservation SET roomId = ?, ratePerNight = ? WHERE id = ?", roomId, ratePerNight, id),
  updateReservationStay: (id: string, checkOut: string, roomId?: string, ratePerNight?: number) =>
    roomId
      ? run("UPDATE Reservation SET checkOut = ?, roomId = ?, ratePerNight = ? WHERE id = ?", checkOut, roomId, ratePerNight ?? 0, id)
      : run("UPDATE Reservation SET checkOut = ? WHERE id = ?", checkOut, id),

  charges: (hotelId: string) =>
    all<FolioCharge>("SELECT * FROM FolioCharge WHERE hotelId = ?", hotelId),
  chargeByIdempotency: (hotelId: string, key: string) =>
    one<FolioCharge>("SELECT * FROM FolioCharge WHERE hotelId = ? AND idempotencyKey = ?", hotelId, key),
  insertCharge: (c: FolioCharge & { createdById?: string | null }) => run(
    "INSERT INTO FolioCharge (id,hotelId,reservationId,label,amount,businessDate,idempotencyKey,createdById,createdAt) VALUES (?,?,?,?,?,?,?,?,?)",
    c.id, c.hotelId, c.reservationId, c.label, c.amount, c.businessDate ?? null, c.idempotencyKey ?? null, c.createdById ?? null, c.createdAt ?? nowISO()),

  payments: (hotelId: string) =>
    all<Payment>("SELECT * FROM Payment WHERE hotelId = ?", hotelId),
  insertPayment: (p: Payment & { createdById?: string | null; reference?: string | null }) => run(
    "INSERT INTO Payment (id,hotelId,reservationId,method,amount,reference,businessDate,createdById,createdAt) VALUES (?,?,?,?,?,?,?,?,?)",
    p.id, p.hotelId, p.reservationId, p.method, p.amount, p.reference ?? null, p.businessDate ?? null, p.createdById ?? null, p.createdAt ?? nowISO()),

  auditLogs: (hotelId: string, take = 30) =>
    all<AuditLog>("SELECT * FROM AuditLog WHERE hotelId = ? ORDER BY createdAt DESC LIMIT ?", hotelId, take),
  insertAudit: (hotelId: string, actorId: string | null, actorName: string | null, action: string) => run(
    "INSERT INTO AuditLog (id,hotelId,actorId,actorName,action,createdAt) VALUES (?,?,?,?,?,?)",
    newId(), hotelId, actorId, actorName, action, nowISO()),

  guestTasks: (hotelId: string) =>
    all<GuestTask>("SELECT * FROM GuestTask WHERE hotelId = ? ORDER BY createdAt DESC LIMIT 50", hotelId),
  insertGuestTask: (t: GuestTask) => run(
    "INSERT INTO GuestTask (id,hotelId,reservationId,roomNumber,guestName,category,details,status,assignedRole,createdAt,updatedAt) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
    t.id, t.hotelId, t.reservationId, t.roomNumber, t.guestName, t.category, t.details, t.status, t.assignedRole, t.createdAt, t.updatedAt),
  updateGuestTaskStatus: (hotelId: string, id: string, status: string) =>
    run("UPDATE GuestTask SET status = ?, updatedAt = ? WHERE hotelId = ? AND id = ?", status, nowISO(), hotelId, id),

  whatsappLogs: (hotelId: string) =>
    all<WhatsAppLog>("SELECT * FROM WhatsAppLog WHERE hotelId = ? ORDER BY createdAt DESC LIMIT 150", hotelId),
  waLogById: (hotelId: string, id: string) =>
    one<WhatsAppLog>("SELECT * FROM WhatsAppLog WHERE hotelId = ? AND id = ?", hotelId, id),
  waLogByExternalId: (hotelId: string, externalId: string) =>
    one<WhatsAppLog>("SELECT * FROM WhatsAppLog WHERE hotelId = ? AND externalMessageId = ?", hotelId, externalId),
  insertWhatsappLog: (w: WhatsAppLog) => run(
    "INSERT INTO WhatsAppLog (id,hotelId,reservationId,phone,template,message,direction,status,humanTakeover,externalMessageId,needsApproval,approvedBy,createdAt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
    w.id, w.hotelId, w.reservationId, w.phone, w.template, w.message, w.direction, w.status, w.humanTakeover, w.externalMessageId ?? null, w.needsApproval ?? 0, w.approvedBy ?? null, w.createdAt),
  approveWhatsappDraft: (hotelId: string, id: string, status: string, approvedBy: string) =>
    run("UPDATE WhatsAppLog SET needsApproval = 0, status = ?, approvedBy = ? WHERE hotelId = ? AND id = ?", status, approvedBy, hotelId, id),
  setWhatsappTakeover: (hotelId: string, phone: string, takeover: number) =>
    run("UPDATE WhatsAppLog SET humanTakeover = ? WHERE hotelId = ? AND phone = ?", takeover, hotelId, phone),

  setHotelWaConfig: (id: string, enabled: number, holdMinutes: number, phoneNumberId: string | null) =>
    run("UPDATE Hotel SET waAutomationEnabled = ?, waHoldMinutes = ?, waPhoneNumberId = ? WHERE id = ?", enabled, holdMinutes, phoneNumberId, id),
  hotelByWaPhoneId: (phoneNumberId: string) =>
    one<Hotel>("SELECT * FROM Hotel WHERE waPhoneNumberId = ?", phoneNumberId),

  waHolds: (hotelId: string) =>
    all<WhatsAppHold>("SELECT * FROM WhatsAppHold WHERE hotelId = ? ORDER BY createdAt DESC LIMIT 50", hotelId),
  waHoldById: (hotelId: string, id: string) =>
    one<WhatsAppHold>("SELECT * FROM WhatsAppHold WHERE hotelId = ? AND id = ?", hotelId, id),
  insertWaHold: (h: WhatsAppHold) => run(
    "INSERT INTO WhatsAppHold (id,hotelId,phone,guestName,roomTypeId,roomId,checkIn,checkOut,guests,totalPaisa,depositAmountPaisa,status,expiresAt,reservationId,createdAt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
    h.id, h.hotelId, h.phone, h.guestName, h.roomTypeId, h.roomId, h.checkIn, h.checkOut, h.guests, h.totalPaisa, h.depositAmountPaisa, h.status, h.expiresAt, h.reservationId ?? null, h.createdAt),
  updateWaHoldStatus: (hotelId: string, id: string, status: string, reservationId?: string | null) =>
    reservationId !== undefined
      ? run("UPDATE WhatsAppHold SET status = ?, reservationId = ? WHERE hotelId = ? AND id = ?", status, reservationId, hotelId, id)
      : run("UPDATE WhatsAppHold SET status = ? WHERE hotelId = ? AND id = ?", status, hotelId, id),

  setDirectBookConfig: (id: string, json: string) =>
    run("UPDATE Hotel SET directBookConfigJson = ? WHERE id = ?", json, id),

  promoCodes: (hotelId: string) =>
    all<PromoCode>("SELECT * FROM PromoCode WHERE hotelId = ? ORDER BY createdAt DESC", hotelId),
  promoByCode: (hotelId: string, code: string) =>
    one<PromoCode>("SELECT * FROM PromoCode WHERE hotelId = ? AND UPPER(code) = UPPER(?)", hotelId, code),
  insertPromo: (p: PromoCode) => run(
    "INSERT INTO PromoCode (id,hotelId,code,discountType,value,validFrom,validTo,roomTypeId,maxUses,usedCount,active,createdAt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
    p.id, p.hotelId, p.code.toUpperCase(), p.discountType, p.value, p.validFrom ?? null, p.validTo ?? null, p.roomTypeId ?? null, p.maxUses, p.usedCount, p.active, p.createdAt),
  incrementPromoUse: (hotelId: string, id: string) =>
    run("UPDATE PromoCode SET usedCount = usedCount + 1 WHERE hotelId = ? AND id = ?", hotelId, id),

  directHolds: (hotelId: string) =>
    all<DirectHold>("SELECT * FROM DirectHold WHERE hotelId = ? ORDER BY createdAt DESC LIMIT 100", hotelId),
  directHoldById: (hotelId: string, id: string) =>
    one<DirectHold>("SELECT * FROM DirectHold WHERE hotelId = ? AND id = ?", hotelId, id),
  insertDirectHold: (h: DirectHold) => run(
    "INSERT INTO DirectHold (id,hotelId,roomTypeId,roomId,checkIn,checkOut,guests,promoCode,packageId,totalPaisa,depositPaisa,expiresAt,status,createdAt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
    h.id, h.hotelId, h.roomTypeId, h.roomId, h.checkIn, h.checkOut, h.guests, h.promoCode ?? null, h.packageId ?? null, h.totalPaisa, h.depositPaisa, h.expiresAt, h.status, h.createdAt),
  updateDirectHoldStatus: (hotelId: string, id: string, status: string) =>
    run("UPDATE DirectHold SET status = ? WHERE hotelId = ? AND id = ?", status, hotelId, id),

  abandonedBookings: (hotelId: string) =>
    all<AbandonedBooking>("SELECT * FROM AbandonedBooking WHERE hotelId = ? AND consent = 1 ORDER BY createdAt DESC LIMIT 50", hotelId),
  insertAbandonedBooking: (a: AbandonedBooking) => run(
    "INSERT INTO AbandonedBooking (id,hotelId,guestName,phone,checkIn,checkOut,roomTypeId,consent,status,createdAt) VALUES (?,?,?,?,?,?,?,?,?,?)",
    a.id, a.hotelId, a.guestName ?? null, a.phone, a.checkIn, a.checkOut, a.roomTypeId ?? null, a.consent, a.status, a.createdAt),
  updateAbandonedStatus: (hotelId: string, id: string, status: string) =>
    run("UPDATE AbandonedBooking SET status = ? WHERE hotelId = ? AND id = ?", status, hotelId, id),

  taxInvoices: (hotelId: string) =>
    all<TaxInvoice>("SELECT * FROM TaxInvoice WHERE hotelId = ? ORDER BY createdAt DESC LIMIT 200", hotelId),
  taxInvoiceById: (hotelId: string, id: string) =>
    one<TaxInvoice>("SELECT * FROM TaxInvoice WHERE hotelId = ? AND id = ?", hotelId, id),
  insertTaxInvoice: (t: TaxInvoice) => run(
    "INSERT INTO TaxInvoice (id,hotelId,reservationId,invoiceNumber,kind,linkedInvoiceId,guestName,buyerNtn,paymentMethod,paymentClass,subtotalPaisa,roomTaxPaisa,foodTaxPaisa,servicesTaxPaisa,bedTaxPaisa,totalTaxPaisa,totalPaisa,authority,authorityStatus,authorityInvoiceNo,qrPayload,authorityResponseJson,voidReason,issuedById,issuedByName,createdAt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
    t.id, t.hotelId, t.reservationId, t.invoiceNumber, t.kind, t.linkedInvoiceId ?? null, t.guestName, t.buyerNtn ?? null, t.paymentMethod, t.paymentClass, t.subtotalPaisa, t.roomTaxPaisa, t.foodTaxPaisa, t.servicesTaxPaisa, t.bedTaxPaisa, t.totalTaxPaisa, t.totalPaisa, t.authority, t.authorityStatus, t.authorityInvoiceNo ?? null, t.qrPayload ?? null, t.authorityResponseJson ?? null, t.voidReason ?? null, t.issuedById ?? null, t.issuedByName ?? null, t.createdAt),
  updateTaxInvoiceAuthority: (hotelId: string, id: string, status: string, authorityInvoiceNo: string | null, qrPayload: string | null, responseJson: string) =>
    run(
      "UPDATE TaxInvoice SET authorityStatus = ?, authorityInvoiceNo = ?, qrPayload = ?, authorityResponseJson = ? WHERE hotelId = ? AND id = ?",
      status, authorityInvoiceNo, qrPayload, responseJson, hotelId, id
    ),

  menuItems: (hotelId: string) =>
    all<MenuItem>("SELECT * FROM MenuItem WHERE hotelId = ? ORDER BY category, name", hotelId),
  insertMenuItem: (m: MenuItem) => run(
    "INSERT INTO MenuItem (id,hotelId,category,name,pricePaisa,taxCategory,available,isSample,createdAt) VALUES (?,?,?,?,?,?,?,?,?)",
    m.id, m.hotelId, m.category, m.name, m.pricePaisa, m.taxCategory, m.available, m.isSample, m.createdAt),
  toggleMenuItem: (hotelId: string, id: string, available: number) =>
    run("UPDATE MenuItem SET available = ? WHERE hotelId = ? AND id = ?", available, hotelId, id),

  posOrders: (hotelId: string) =>
    all<PosOrder>("SELECT * FROM PosOrder WHERE hotelId = ? ORDER BY createdAt DESC LIMIT 150", hotelId),
  posOrderById: (hotelId: string, id: string) =>
    one<PosOrder>("SELECT * FROM PosOrder WHERE hotelId = ? AND id = ?", hotelId, id),
  insertPosOrder: (o: PosOrder) => run(
    "INSERT INTO PosOrder (id,hotelId,orderNumber,orderType,tableOrRoom,reservationId,status,itemsJson,subtotalPaisa,discountPaisa,taxPaisa,totalPaisa,paymentStatus,paymentMethod,voidReason,createdById,createdByName,createdAt,updatedAt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
    o.id, o.hotelId, o.orderNumber, o.orderType, o.tableOrRoom, o.reservationId ?? null, o.status, o.itemsJson, o.subtotalPaisa, o.discountPaisa, o.taxPaisa, o.totalPaisa, o.paymentStatus, o.paymentMethod ?? null, o.voidReason ?? null, o.createdById ?? null, o.createdByName ?? null, o.createdAt, o.updatedAt),
  updatePosOrder: (hotelId: string, id: string, fields: Partial<PosOrder>) =>
    run(
      "UPDATE PosOrder SET status = COALESCE(?, status), reservationId = COALESCE(?, reservationId), discountPaisa = COALESCE(?, discountPaisa), totalPaisa = COALESCE(?, totalPaisa), paymentStatus = COALESCE(?, paymentStatus), paymentMethod = COALESCE(?, paymentMethod), voidReason = COALESCE(?, voidReason), updatedAt = ? WHERE hotelId = ? AND id = ?",
      fields.status ?? null, fields.reservationId ?? null, fields.discountPaisa ?? null, fields.totalPaisa ?? null, fields.paymentStatus ?? null, fields.paymentMethod ?? null, fields.voidReason ?? null, nowISO(), hotelId, id
    ),

  corporateAccounts: (hotelId: string) =>
    all<CorporateAccount>("SELECT * FROM CorporateAccount WHERE hotelId = ? ORDER BY kind, name", hotelId),
  corporateAccountById: (hotelId: string, id: string) =>
    one<CorporateAccount>("SELECT * FROM CorporateAccount WHERE hotelId = ? AND id = ?", hotelId, id),
  insertCorporateAccount: (a: CorporateAccount) => run(
    "INSERT INTO CorporateAccount (id,hotelId,kind,name,contactName,phone,ntn,paymentTerms,creditLimitPaisa,commissionPct,active,createdAt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
    a.id, a.hotelId, a.kind, a.name, a.contactName ?? null, a.phone ?? null, a.ntn ?? null, a.paymentTerms, a.creditLimitPaisa, a.commissionPct, a.active, a.createdAt),

  ledgerInvoices: (hotelId: string) =>
    all<LedgerInvoice>("SELECT * FROM LedgerInvoice WHERE hotelId = ? ORDER BY createdAt DESC LIMIT 200", hotelId),
  ledgerInvoiceById: (hotelId: string, id: string) =>
    one<LedgerInvoice>("SELECT * FROM LedgerInvoice WHERE hotelId = ? AND id = ?", hotelId, id),
  insertLedgerInvoice: (i: LedgerInvoice) => run(
    "INSERT INTO LedgerInvoice (id,hotelId,accountId,reservationId,invoiceNumber,description,amountPaisa,paidPaisa,dueDate,status,overrideReason,createdAt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
    i.id, i.hotelId, i.accountId, i.reservationId ?? null, i.invoiceNumber, i.description, i.amountPaisa, i.paidPaisa, i.dueDate, i.status, i.overrideReason ?? null, i.createdAt),
  updateLedgerInvoicePaid: (hotelId: string, id: string, paidPaisa: number, status: string) =>
    run("UPDATE LedgerInvoice SET paidPaisa = ?, status = ? WHERE hotelId = ? AND id = ?", paidPaisa, status, hotelId, id),

  ledgerPayments: (hotelId: string) =>
    all<LedgerPayment>("SELECT * FROM LedgerPayment WHERE hotelId = ? ORDER BY createdAt DESC LIMIT 200", hotelId),
  insertLedgerPayment: (p: LedgerPayment) => run(
    "INSERT INTO LedgerPayment (id,hotelId,accountId,ledgerInvoiceId,method,amountPaisa,reference,createdById,createdAt) VALUES (?,?,?,?,?,?,?,?,?)",
    p.id, p.hotelId, p.accountId, p.ledgerInvoiceId, p.method, p.amountPaisa, p.reference ?? null, p.createdById ?? null, p.createdAt),

  agentCommissions: (hotelId: string) =>
    all<AgentCommission>("SELECT * FROM AgentCommission WHERE hotelId = ? ORDER BY createdAt DESC LIMIT 200", hotelId),
  insertAgentCommission: (c: AgentCommission) => run(
    "INSERT INTO AgentCommission (id,hotelId,accountId,reservationId,guestName,checkIn,checkOut,bookingAmountPaisa,commissionPct,commissionPaisa,status,paidMethod,paidAt,createdAt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
    c.id, c.hotelId, c.accountId, c.reservationId, c.guestName, c.checkIn, c.checkOut, c.bookingAmountPaisa, c.commissionPct, c.commissionPaisa, c.status, c.paidMethod ?? null, c.paidAt ?? null, c.createdAt),
  markAgentCommissionPaid: (hotelId: string, id: string, paidMethod: string) =>
    run("UPDATE AgentCommission SET status = 'paid', paidMethod = ?, paidAt = ? WHERE hotelId = ? AND id = ?", paidMethod, nowISO(), hotelId, id),

  apiKeys: (hotelId: string) =>
    all<ApiKey>("SELECT * FROM ApiKey WHERE hotelId = ? ORDER BY createdAt DESC", hotelId),
  apiKeyByHash: (keyHash: string) =>
    one<ApiKey>("SELECT * FROM ApiKey WHERE keyHash = ?", keyHash),
  insertApiKey: (k: ApiKey) => run(
    "INSERT INTO ApiKey (id,hotelId,name,keyPrefix,keyHash,scopesJson,ipAllowlistJson,rateLimitPerMin,revoked,lastUsedAt,createdById,createdAt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
    k.id, k.hotelId, k.name, k.keyPrefix, k.keyHash, k.scopesJson, k.ipAllowlistJson ?? null, k.rateLimitPerMin, k.revoked, k.lastUsedAt ?? null, k.createdById ?? null, k.createdAt),
  revokeApiKey: (hotelId: string, id: string) =>
    run("UPDATE ApiKey SET revoked = 1 WHERE hotelId = ? AND id = ?", hotelId, id),
  touchApiKey: (id: string) =>
    run("UPDATE ApiKey SET lastUsedAt = ? WHERE id = ?", nowISO(), id),

  webhookSubscriptions: (hotelId: string) =>
    all<WebhookSubscription>("SELECT * FROM WebhookSubscription WHERE hotelId = ? ORDER BY createdAt DESC", hotelId),
  insertWebhookSubscription: (w: WebhookSubscription) => run(
    "INSERT INTO WebhookSubscription (id,hotelId,url,secret,eventsJson,active,createdAt) VALUES (?,?,?,?,?,?,?)",
    w.id, w.hotelId, w.url, w.secret, w.eventsJson, w.active, w.createdAt),
  deleteWebhookSubscription: (hotelId: string, id: string) =>
    run("UPDATE WebhookSubscription SET active = 0 WHERE hotelId = ? AND id = ?", hotelId, id),

  webhookDeliveries: (hotelId: string) =>
    all<WebhookDelivery>("SELECT * FROM WebhookDelivery WHERE hotelId = ? ORDER BY createdAt DESC LIMIT 100", hotelId),
  insertWebhookDelivery: (d: WebhookDelivery) => run(
    "INSERT INTO WebhookDelivery (id,hotelId,subscriptionId,event,payloadJson,status,attempts,responseStatus,errorMessage,createdAt) VALUES (?,?,?,?,?,?,?,?,?,?)",
    d.id, d.hotelId, d.subscriptionId, d.event, d.payloadJson, d.status, d.attempts, d.responseStatus ?? null, d.errorMessage ?? null, d.createdAt),

  insertTrialLead: (l: TrialLead) => run(
    "INSERT INTO TrialLead (id,name,hotelName,rooms,city,whatsapp,createdAt) VALUES (?,?,?,?,?,?,?)",
    l.id, l.name, l.hotelName, l.rooms, l.city, l.whatsapp, l.createdAt),
  trialLeads: () => all<TrialLead>("SELECT * FROM TrialLead ORDER BY createdAt DESC LIMIT 50"),

  importBatches: (hotelId: string) =>
    all<ImportBatch>("SELECT * FROM ImportBatch WHERE hotelId = ? ORDER BY createdAt DESC LIMIT 30", hotelId),
  importBatchById: (hotelId: string, id: string) =>
    one<ImportBatch>("SELECT * FROM ImportBatch WHERE hotelId = ? AND id = ?", hotelId, id),
  insertImportBatch: (b: ImportBatch) => run(
    "INSERT INTO ImportBatch (id,hotelId,actorName,kind,fileName,importedCount,skippedCount,failedCount,createdIdsJson,status,createdAt) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
    b.id, b.hotelId, b.actorName, b.kind, b.fileName, b.importedCount, b.skippedCount, b.failedCount, b.createdIdsJson, b.status, b.createdAt),
  markImportBatchUndone: (hotelId: string, id: string) =>
    run("UPDATE ImportBatch SET status = 'undone' WHERE hotelId = ? AND id = ?", hotelId, id),
  deleteById: (table: "Payment" | "FolioCharge" | "Reservation" | "Guest" | "Room" | "RoomType", hotelId: string, id: string) =>
    run(`DELETE FROM ${table} WHERE hotelId = ? AND id = ?`, hotelId, id),

  hotelByOtaToken: (token: string) =>
    one<Hotel>("SELECT * FROM Hotel WHERE otaInboundToken = ?", token),
  setHotelOtaConfig: (id: string, otaInboundToken: string, otaCommissionsJson: string) =>
    run("UPDATE Hotel SET otaInboundToken = ?, otaCommissionsJson = ? WHERE id = ?", otaInboundToken, otaCommissionsJson, id),
  setHotelTaxConfig: (id: string, taxConfigJson: string) =>
    run("UPDATE Hotel SET taxConfigJson = ? WHERE id = ?", taxConfigJson, id),
  setBusinessDate: (id: string, businessDate: string) =>
    run("UPDATE Hotel SET businessDate = ? WHERE id = ?", businessDate, id),
  setNightAuditConfig: (id: string, nightAuditConfigJson: string) =>
    run("UPDATE Hotel SET nightAuditConfigJson = ? WHERE id = ?", nightAuditConfigJson, id),

  nightAudits: (hotelId: string) =>
    all<NightAudit>("SELECT * FROM NightAudit WHERE hotelId = ? ORDER BY businessDate DESC LIMIT 60", hotelId),
  nightAuditByDate: (hotelId: string, businessDate: string) =>
    one<NightAudit>("SELECT * FROM NightAudit WHERE hotelId = ? AND businessDate = ?", hotelId, businessDate),
  insertNightAudit: (n: NightAudit) => run(
    "INSERT INTO NightAudit (id,hotelId,businessDate,status,closedAt,closedById,closedByName,roomRevenuePaisa,taxTotalPaisa,collectedNetPaisa,cashExpectedPaisa,cashCountedPaisa,cashVariancePaisa,varianceReason,varianceApprovedBy,exceptionsJson,reportJson,createdAt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
    n.id, n.hotelId, n.businessDate, n.status, n.closedAt, n.closedById, n.closedByName, n.roomRevenuePaisa, n.taxTotalPaisa, n.collectedNetPaisa, n.cashExpectedPaisa, n.cashCountedPaisa, n.cashVariancePaisa, n.varianceReason, n.varianceApprovedBy, n.exceptionsJson, n.reportJson, n.createdAt),

  hkStaff: (hotelId: string) =>
    all<HousekeepingStaff>("SELECT * FROM HousekeepingStaff WHERE hotelId = ? AND active = 1 ORDER BY name ASC", hotelId),
  hkStaffById: (hotelId: string, id: string) =>
    one<HousekeepingStaff>("SELECT * FROM HousekeepingStaff WHERE hotelId = ? AND id = ?", hotelId, id),
  insertHkStaff: (s: HousekeepingStaff) => run(
    "INSERT INTO HousekeepingStaff (id,hotelId,name,pinHash,active,createdAt) VALUES (?,?,?,?,?,?)",
    s.id, s.hotelId, s.name, s.pinHash, s.active, s.createdAt),

  maintenanceTickets: (hotelId: string) =>
    all<MaintenanceTicket>("SELECT * FROM MaintenanceTicket WHERE hotelId = ? ORDER BY createdAt DESC LIMIT 100", hotelId),
  maintenanceTicketById: (hotelId: string, id: string) =>
    one<MaintenanceTicket>("SELECT * FROM MaintenanceTicket WHERE hotelId = ? AND id = ?", hotelId, id),
  insertMaintenanceTicket: (t: MaintenanceTicket) => run(
    "INSERT INTO MaintenanceTicket (id,hotelId,roomId,roomNumber,category,description,photoData,status,markOutOfOrder,reportedByName,resolvedByName,createdAt,updatedAt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
    t.id, t.hotelId, t.roomId, t.roomNumber, t.category, t.description, t.photoData ?? null, t.status, t.markOutOfOrder, t.reportedByName, t.resolvedByName ?? null, t.createdAt, t.updatedAt),
  updateMaintenanceTicketStatus: (hotelId: string, id: string, status: string, resolvedByName: string | null) =>
    run("UPDATE MaintenanceTicket SET status = ?, resolvedByName = ?, updatedAt = ? WHERE hotelId = ? AND id = ?", status, resolvedByName, nowISO(), hotelId, id),

  lostFoundItems: (hotelId: string) =>
    all<LostFoundItem>("SELECT * FROM LostFoundItem WHERE hotelId = ? ORDER BY createdAt DESC LIMIT 100", hotelId),
  insertLostFoundItem: (l: LostFoundItem) => run(
    "INSERT INTO LostFoundItem (id,hotelId,roomId,roomNumber,item,notes,photoData,foundByName,status,claimedBy,createdAt,updatedAt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
    l.id, l.hotelId, l.roomId ?? null, l.roomNumber, l.item, l.notes ?? null, l.photoData ?? null, l.foundByName, l.status, l.claimedBy ?? null, l.createdAt, l.updatedAt),
  updateLostFoundStatus: (hotelId: string, id: string, status: string, claimedBy: string | null) =>
    run("UPDATE LostFoundItem SET status = ?, claimedBy = ?, updatedAt = ? WHERE hotelId = ? AND id = ?", status, claimedBy, nowISO(), hotelId, id),

  hkLogs: (hotelId: string) =>
    all<HousekeepingLog>("SELECT * FROM HousekeepingLog WHERE hotelId = ? ORDER BY createdAt DESC LIMIT 200", hotelId),
  insertHkLog: (l: HousekeepingLog) => run(
    "INSERT INTO HousekeepingLog (id,hotelId,roomId,roomNumber,staffId,staffName,fromStatus,toStatus,turnaroundMinutes,createdAt) VALUES (?,?,?,?,?,?,?,?,?,?)",
    l.id, l.hotelId, l.roomId, l.roomNumber, l.staffId ?? null, l.staffName, l.fromStatus, l.toStatus, l.turnaroundMinutes ?? null, l.createdAt),
  setRoomTypeOta: (hotelId: string, id: string, otaAllotment: number | null, icalToken: string | null, icalImportUrl: string | null) =>
    run("UPDATE RoomType SET otaAllotment = ?, icalToken = ?, icalImportUrl = ? WHERE hotelId = ? AND id = ?",
      otaAllotment, icalToken, icalImportUrl, hotelId, id),

  otaMappings: (hotelId: string) =>
    all<OtaRoomMapping>("SELECT * FROM OtaRoomMapping WHERE hotelId = ? ORDER BY channel, otaRoomName", hotelId),
  upsertOtaMapping: (m: OtaRoomMapping) => run(
    "INSERT INTO OtaRoomMapping (id,hotelId,channel,otaRoomName,roomTypeId) VALUES (?,?,?,?,?) ON CONFLICT(hotelId,channel,otaRoomName) DO UPDATE SET roomTypeId = excluded.roomTypeId",
    m.id, m.hotelId, m.channel, m.otaRoomName, m.roomTypeId),

  otaDrafts: (hotelId: string) =>
    all<OtaDraft>("SELECT * FROM OtaDraft WHERE hotelId = ? ORDER BY createdAt DESC LIMIT 100", hotelId),
  otaDraftById: (hotelId: string, id: string) =>
    one<OtaDraft>("SELECT * FROM OtaDraft WHERE hotelId = ? AND id = ?", hotelId, id),
  insertOtaDraft: (d: OtaDraft) => run(
    "INSERT INTO OtaDraft (id,hotelId,source,otaBookingId,action,status,guestName,phone,checkIn,checkOut,otaRoomName,roomTypeId,guests,totalPaisa,commissionPaisa,rawText,parseError,linkedReservationId,createdAt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
    d.id, d.hotelId, d.source, d.otaBookingId, d.action, d.status, d.guestName, d.phone, d.checkIn, d.checkOut, d.otaRoomName, d.roomTypeId, d.guests, d.totalPaisa, d.commissionPaisa, d.rawText, d.parseError, d.linkedReservationId, d.createdAt),
  updateOtaDraftStatus: (hotelId: string, id: string, status: string, linkedReservationId?: string | null) =>
    linkedReservationId !== undefined
      ? run("UPDATE OtaDraft SET status = ?, linkedReservationId = ? WHERE hotelId = ? AND id = ?", status, linkedReservationId, hotelId, id)
      : run("UPDATE OtaDraft SET status = ? WHERE hotelId = ? AND id = ?", status, hotelId, id),

  icalBlocks: (hotelId: string) =>
    all<IcalBlock>("SELECT * FROM IcalBlock WHERE hotelId = ? ORDER BY checkIn ASC", hotelId),
  replaceIcalBlocksForRoomType: async (hotelId: string, roomTypeId: string, blocks: IcalBlock[]) => {
    await run("DELETE FROM IcalBlock WHERE hotelId = ? AND roomTypeId = ?", hotelId, roomTypeId);
    for (const b of blocks) {
      await run(
        "INSERT INTO IcalBlock (id,hotelId,roomTypeId,uid,checkIn,checkOut,summary,createdAt) VALUES (?,?,?,?,?,?,?,?)",
        b.id, b.hotelId, b.roomTypeId, b.uid, b.checkIn, b.checkOut, b.summary, b.createdAt
      );
    }
  },

  syncIdempotencyByKey: (hotelId: string, key: string) =>
    one<SyncIdempotency>("SELECT * FROM SyncIdempotency WHERE hotelId = ? AND idempotencyKey = ?", hotelId, key),
  insertSyncIdempotency: (s: SyncIdempotency) => run(
    "INSERT OR IGNORE INTO SyncIdempotency (idempotencyKey,hotelId,actionType,resultJson,createdAt) VALUES (?,?,?,?,?)",
    s.idempotencyKey, s.hotelId, s.actionType, s.resultJson, s.createdAt),

  syncConflicts: (hotelId: string) =>
    all<SyncConflict>("SELECT * FROM SyncConflict WHERE hotelId = ? AND status = 'open' ORDER BY createdAt DESC", hotelId),
  syncConflictById: (hotelId: string, id: string) =>
    one<SyncConflict>("SELECT * FROM SyncConflict WHERE hotelId = ? AND id = ?", hotelId, id),
  insertSyncConflict: (c: SyncConflict) => run(
    "INSERT INTO SyncConflict (id,hotelId,idempotencyKey,actionType,summary,payloadJson,conflictReason,existingReservationId,status,createdAt) VALUES (?,?,?,?,?,?,?,?,?,?)",
    c.id, c.hotelId, c.idempotencyKey, c.actionType, c.summary, c.payloadJson, c.conflictReason, c.existingReservationId, c.status, c.createdAt),
  resolveSyncConflict: (hotelId: string, id: string) =>
    run("UPDATE SyncConflict SET status = 'resolved' WHERE hotelId = ? AND id = ?", hotelId, id),
};
