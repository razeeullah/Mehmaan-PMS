CREATE TABLE IF NOT EXISTS Hotel (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  city TEXT NOT NULL,
  address TEXT NOT NULL,
  phone TEXT NOT NULL,
  whatsapp TEXT,
  currency TEXT DEFAULT 'PKR',
  checkInTime TEXT DEFAULT '14:00',
  checkOutTime TEXT DEFAULT '12:00',
  wifiSsid TEXT,
  wifiPassword TEXT,
  googleReviewUrl TEXT,
  idRetentionDays INTEGER DEFAULT 90,
  registerFormat TEXT DEFAULT 'standard',
  registerLicenseNo TEXT,
  breakfastTime TEXT,
  paymentAccountDetails TEXT,
  whatsappTemplates TEXT,
  otaInboundToken TEXT,
  otaCommissionsJson TEXT,
  taxConfigJson TEXT,
  businessDate TEXT,
  nightAuditConfigJson TEXT,
  waAutomationEnabled INTEGER DEFAULT 1,
  waHoldMinutes INTEGER DEFAULT 120,
  waPhoneNumberId TEXT,
  directBookConfigJson TEXT,
  createdAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS User (
  id TEXT PRIMARY KEY,
  hotelId TEXT NOT NULL REFERENCES Hotel(id),
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  passwordHash TEXT NOT NULL,
  role TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS RoomType (
  id TEXT PRIMARY KEY,
  hotelId TEXT NOT NULL REFERENCES Hotel(id),
  name TEXT NOT NULL,
  baseRate INTEGER NOT NULL,
  capacity INTEGER DEFAULT 2,
  otaAllotment INTEGER,
  icalToken TEXT,
  icalImportUrl TEXT
);

CREATE TABLE IF NOT EXISTS Room (
  id TEXT PRIMARY KEY,
  hotelId TEXT NOT NULL REFERENCES Hotel(id),
  roomTypeId TEXT NOT NULL REFERENCES RoomType(id),
  number TEXT NOT NULL,
  floor TEXT,
  housekeeping TEXT DEFAULT 'clean',
  maintenance INTEGER DEFAULT 0,
  assignedStaffId TEXT,
  assignedStaffName TEXT,
  hkDirtyAt TEXT,
  hkCleanedAt TEXT,
  UNIQUE(hotelId, number)
);

CREATE TABLE IF NOT EXISTS Guest (
  id TEXT PRIMARY KEY,
  hotelId TEXT NOT NULL REFERENCES Hotel(id),
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  idType TEXT,
  idNumber TEXT,
  nationality TEXT DEFAULT 'Pakistani',
  city TEXT,
  vip INTEGER DEFAULT 0,
  blacklisted INTEGER DEFAULT 0,
  preferences TEXT,
  idImageData TEXT,
  notes TEXT
);

CREATE TABLE IF NOT EXISTS Reservation (
  id TEXT PRIMARY KEY,
  hotelId TEXT NOT NULL REFERENCES Hotel(id),
  roomId TEXT NOT NULL REFERENCES Room(id),
  guestId TEXT NOT NULL REFERENCES Guest(id),
  checkIn TEXT NOT NULL,
  checkOut TEXT NOT NULL,
  guests INTEGER DEFAULT 2,
  status TEXT DEFAULT 'confirmed',
  source TEXT NOT NULL,
  ratePerNight INTEGER NOT NULL,
  notes TEXT,
  idConsent INTEGER DEFAULT 0,
  vehicleNumber TEXT,
  checkInAt TEXT,
  checkOutAt TEXT,
  idOverrideReason TEXT,
  otaBookingId TEXT,
  commissionPaisa INTEGER DEFAULT 0,
  createdAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS FolioCharge (
  id TEXT PRIMARY KEY,
  hotelId TEXT NOT NULL,
  reservationId TEXT NOT NULL REFERENCES Reservation(id),
  label TEXT NOT NULL,
  amount INTEGER NOT NULL,
  businessDate TEXT,
  idempotencyKey TEXT,
  createdById TEXT,
  createdAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS Payment (
  id TEXT PRIMARY KEY,
  hotelId TEXT NOT NULL,
  reservationId TEXT NOT NULL REFERENCES Reservation(id),
  method TEXT NOT NULL,
  amount INTEGER NOT NULL,
  reference TEXT,
  businessDate TEXT,
  createdById TEXT,
  createdAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS AuditLog (
  id TEXT PRIMARY KEY,
  hotelId TEXT NOT NULL REFERENCES Hotel(id),
  actorId TEXT,
  actorName TEXT,
  action TEXT NOT NULL,
  createdAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS GuestTask (
  id TEXT PRIMARY KEY,
  hotelId TEXT NOT NULL REFERENCES Hotel(id),
  reservationId TEXT NOT NULL REFERENCES Reservation(id),
  roomNumber TEXT NOT NULL,
  guestName TEXT NOT NULL,
  category TEXT NOT NULL,
  details TEXT,
  status TEXT DEFAULT 'pending',
  assignedRole TEXT DEFAULT 'HOUSEKEEPING',
  createdAt TEXT NOT NULL,
  updatedAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS WhatsAppLog (
  id TEXT PRIMARY KEY,
  hotelId TEXT NOT NULL REFERENCES Hotel(id),
  reservationId TEXT,
  phone TEXT NOT NULL,
  template TEXT NOT NULL,
  message TEXT NOT NULL,
  direction TEXT DEFAULT 'outbound',
  status TEXT DEFAULT 'sent',
  humanTakeover INTEGER DEFAULT 0,
  externalMessageId TEXT,
  needsApproval INTEGER DEFAULT 0,
  approvedBy TEXT,
  createdAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS UserHotel (
  userId TEXT NOT NULL REFERENCES User(id),
  hotelId TEXT NOT NULL REFERENCES Hotel(id),
  role TEXT NOT NULL,
  PRIMARY KEY (userId, hotelId)
);

CREATE TABLE IF NOT EXISTS TrialLead (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  hotelName TEXT NOT NULL,
  rooms TEXT NOT NULL,
  city TEXT NOT NULL,
  whatsapp TEXT NOT NULL,
  createdAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ImportBatch (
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
  createdAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS OtaRoomMapping (
  id TEXT PRIMARY KEY,
  hotelId TEXT NOT NULL REFERENCES Hotel(id),
  channel TEXT NOT NULL,
  otaRoomName TEXT NOT NULL,
  roomTypeId TEXT NOT NULL REFERENCES RoomType(id),
  UNIQUE(hotelId, channel, otaRoomName)
);

CREATE TABLE IF NOT EXISTS OtaDraft (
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
  createdAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS IcalBlock (
  id TEXT PRIMARY KEY,
  hotelId TEXT NOT NULL REFERENCES Hotel(id),
  roomTypeId TEXT NOT NULL REFERENCES RoomType(id),
  uid TEXT NOT NULL,
  checkIn TEXT NOT NULL,
  checkOut TEXT NOT NULL,
  summary TEXT NOT NULL,
  createdAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS SyncIdempotency (
  idempotencyKey TEXT PRIMARY KEY,
  hotelId TEXT NOT NULL REFERENCES Hotel(id),
  actionType TEXT NOT NULL,
  resultJson TEXT NOT NULL,
  createdAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS SyncConflict (
  id TEXT PRIMARY KEY,
  hotelId TEXT NOT NULL REFERENCES Hotel(id),
  idempotencyKey TEXT NOT NULL,
  actionType TEXT NOT NULL,
  summary TEXT NOT NULL,
  payloadJson TEXT NOT NULL,
  conflictReason TEXT NOT NULL,
  existingReservationId TEXT,
  status TEXT DEFAULT 'open',
  createdAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS NightAudit (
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
  UNIQUE(hotelId, businessDate)
);

CREATE TABLE IF NOT EXISTS WhatsAppHold (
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
  createdAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS PromoCode (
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
  UNIQUE(hotelId, code)
);

CREATE TABLE IF NOT EXISTS DirectHold (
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
  createdAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS AbandonedBooking (
  id TEXT PRIMARY KEY,
  hotelId TEXT NOT NULL REFERENCES Hotel(id),
  guestName TEXT,
  phone TEXT NOT NULL,
  checkIn TEXT NOT NULL,
  checkOut TEXT NOT NULL,
  roomTypeId TEXT,
  consent INTEGER DEFAULT 0,
  status TEXT DEFAULT 'abandoned',
  createdAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS TaxInvoice (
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
  UNIQUE(hotelId, invoiceNumber)
);

CREATE TABLE IF NOT EXISTS MenuItem (
  id TEXT PRIMARY KEY,
  hotelId TEXT NOT NULL REFERENCES Hotel(id),
  category TEXT NOT NULL,
  name TEXT NOT NULL,
  pricePaisa INTEGER NOT NULL,
  taxCategory TEXT DEFAULT 'food',
  available INTEGER DEFAULT 1,
  isSample INTEGER DEFAULT 0,
  createdAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS PosOrder (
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
  updatedAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS CorporateAccount (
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
  createdAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS LedgerInvoice (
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
  createdAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS LedgerPayment (
  id TEXT PRIMARY KEY,
  hotelId TEXT NOT NULL REFERENCES Hotel(id),
  accountId TEXT NOT NULL REFERENCES CorporateAccount(id),
  ledgerInvoiceId TEXT NOT NULL REFERENCES LedgerInvoice(id),
  method TEXT NOT NULL,
  amountPaisa INTEGER NOT NULL,
  reference TEXT,
  createdById TEXT,
  createdAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS AgentCommission (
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
  createdAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ApiKey (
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
  createdAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS WebhookSubscription (
  id TEXT PRIMARY KEY,
  hotelId TEXT NOT NULL REFERENCES Hotel(id),
  url TEXT NOT NULL,
  secret TEXT NOT NULL,
  eventsJson TEXT NOT NULL,
  active INTEGER DEFAULT 1,
  createdAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS WebhookDelivery (
  id TEXT PRIMARY KEY,
  hotelId TEXT NOT NULL REFERENCES Hotel(id),
  subscriptionId TEXT NOT NULL REFERENCES WebhookSubscription(id),
  event TEXT NOT NULL,
  payloadJson TEXT NOT NULL,
  status TEXT NOT NULL,
  attempts INTEGER DEFAULT 1,
  responseStatus INTEGER,
  errorMessage TEXT,
  createdAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS HousekeepingStaff (
  id TEXT PRIMARY KEY,
  hotelId TEXT NOT NULL REFERENCES Hotel(id),
  name TEXT NOT NULL,
  pinHash TEXT NOT NULL,
  active INTEGER DEFAULT 1,
  createdAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS MaintenanceTicket (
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
  updatedAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS LostFoundItem (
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
  updatedAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS HousekeepingLog (
  id TEXT PRIMARY KEY,
  hotelId TEXT NOT NULL REFERENCES Hotel(id),
  roomId TEXT NOT NULL,
  roomNumber TEXT NOT NULL,
  staffId TEXT,
  staffName TEXT NOT NULL,
  fromStatus TEXT NOT NULL,
  toStatus TEXT NOT NULL,
  turnaroundMinutes INTEGER,
  createdAt TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_res_hotel ON Reservation(hotelId, checkIn);
CREATE INDEX IF NOT EXISTS idx_res_room ON Reservation(roomId, checkIn, checkOut);
CREATE INDEX IF NOT EXISTS idx_charge_hotel ON FolioCharge(hotelId, reservationId);
CREATE INDEX IF NOT EXISTS idx_payment_hotel ON Payment(hotelId, reservationId);
CREATE INDEX IF NOT EXISTS idx_audit_hotel ON AuditLog(hotelId, createdAt);
CREATE INDEX IF NOT EXISTS idx_guest_hotel ON Guest(hotelId);
CREATE INDEX IF NOT EXISTS idx_room_hotel ON Room(hotelId);
CREATE INDEX IF NOT EXISTS idx_task_hotel ON GuestTask(hotelId, status);
CREATE INDEX IF NOT EXISTS idx_wa_hotel ON WhatsAppLog(hotelId, createdAt);
