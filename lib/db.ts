import crypto from "crypto";

// Dual runtime data layer:
// 1. Cloudflare D1 (env.DB via OpenNext Cloudflare context) when deployed on Cloudflare Workers.
// 2. Node built-in SQLite (prisma/dev.db) when running locally in Node.js.
// Money = integer paisa. Every tenant table carries hotelId.

export type Hotel = {
  id: string; slug: string; name: string; city: string; address: string;
  phone: string; whatsapp: string | null; currency: string;
  checkInTime: string; checkOutTime: string; createdAt: string;
};
export type User = { id: string; hotelId: string; name: string; email: string; passwordHash: string; role: string };
export type RoomType = { id: string; hotelId: string; name: string; baseRate: number; capacity: number };
export type Room = {
  id: string; hotelId: string; roomTypeId: string; number: string; floor: string | null;
  housekeeping: string; maintenance: number;
};
export type Guest = {
  id: string; hotelId: string; name: string; phone: string; email: string | null;
  idType?: string | null; idNumber?: string | null; vip?: number; notes?: string | null;
};
export type Reservation = {
  id: string; hotelId: string; roomId: string; guestId: string;
  checkIn: string; checkOut: string; guests: number; status: string;
  source: string; ratePerNight: number; notes?: string | null; createdAt: string;
};
export type FolioCharge = { id: string; hotelId: string; reservationId: string; label: string; amount: number; createdAt?: string };
export type Payment = { id: string; hotelId: string; reservationId: string; method: string; amount: number; createdAt?: string };
export type AuditLog = {
  id: string; hotelId: string; actorId: string | null; actorName: string | null;
  action: string; createdAt: string;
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
    checkInTime TEXT DEFAULT '14:00', checkOutTime TEXT DEFAULT '12:00', createdAt TEXT NOT NULL)`,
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
    notes TEXT, createdAt TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS FolioCharge (
    id TEXT PRIMARY KEY, hotelId TEXT NOT NULL, reservationId TEXT NOT NULL REFERENCES Reservation(id),
    label TEXT NOT NULL, amount INTEGER NOT NULL, createdById TEXT, createdAt TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS Payment (
    id TEXT PRIMARY KEY, hotelId TEXT NOT NULL, reservationId TEXT NOT NULL REFERENCES Reservation(id),
    method TEXT NOT NULL, amount INTEGER NOT NULL, reference TEXT, createdById TEXT, createdAt TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS AuditLog (
    id TEXT PRIMARY KEY, hotelId TEXT NOT NULL REFERENCES Hotel(id), actorId TEXT,
    actorName TEXT, action TEXT NOT NULL, createdAt TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS idx_res_hotel ON Reservation(hotelId, checkIn)`,
  `CREATE INDEX IF NOT EXISTS idx_res_room ON Reservation(roomId, checkIn, checkOut)`,
  `CREATE INDEX IF NOT EXISTS idx_charge_hotel ON FolioCharge(hotelId, reservationId)`,
  `CREATE INDEX IF NOT EXISTS idx_payment_hotel ON Payment(hotelId, reservationId)`,
  `CREATE INDEX IF NOT EXISTS idx_audit_hotel ON AuditLog(hotelId, createdAt)`,
  `CREATE INDEX IF NOT EXISTS idx_guest_hotel ON Guest(hotelId)`,
  `CREATE INDEX IF NOT EXISTS idx_room_hotel ON Room(hotelId)`,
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
  const ready = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='Hotel'").get();
  if (!ready) {
    db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;");
    for (const stmt of SCHEMA_STATEMENTS) db.exec(stmt + ";");
  }
  const ensureColumn = (table: string, col: string, def: string) => {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
    if (!cols.some((c) => c.name === col)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def};`);
  };
  ensureColumn("Guest", "vip", "INTEGER DEFAULT 0");
  ensureColumn("Guest", "notes", "TEXT");
  ensureColumn("Reservation", "notes", "TEXT");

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
  hotelBySlug: (slug: string) => one<Hotel>("SELECT * FROM Hotel WHERE slug = ?", slug),
  hotelById: (id: string) => one<Hotel>("SELECT * FROM Hotel WHERE id = ?", id),
  insertHotel: (h: Hotel) => run(
    "INSERT INTO Hotel (id,slug,name,city,address,phone,whatsapp,currency,checkInTime,checkOutTime,createdAt) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
    h.id, h.slug, h.name, h.city, h.address, h.phone, h.whatsapp, h.currency, h.checkInTime, h.checkOutTime, h.createdAt),

  userByEmail: (email: string) => one<User>("SELECT * FROM User WHERE email = ?", email),
  insertUser: (u: User) => run(
    "INSERT INTO User (id,hotelId,name,email,passwordHash,role) VALUES (?,?,?,?,?,?)",
    u.id, u.hotelId, u.name, u.email, u.passwordHash, u.role),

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
  setHousekeeping: (id: string, status: string) =>
    run("UPDATE Room SET housekeeping = ? WHERE id = ?", status, id),
  setRoomMaintenance: (id: string, maintenance: number) =>
    run("UPDATE Room SET maintenance = ? WHERE id = ?", maintenance, id),

  guests: (hotelId: string) =>
    all<Guest>("SELECT * FROM Guest WHERE hotelId = ? ORDER BY name ASC", hotelId),
  guestById: (id: string) => one<Guest>("SELECT * FROM Guest WHERE id = ?", id),
  insertGuest: (g: Guest) => run(
    "INSERT INTO Guest (id,hotelId,name,phone,email) VALUES (?,?,?,?,?)",
    g.id, g.hotelId, g.name, g.phone, g.email),
  setGuestVip: (hotelId: string, id: string, vip: number) =>
    run("UPDATE Guest SET vip = ? WHERE hotelId = ? AND id = ?", vip, hotelId, id),
  updateGuestDetails: (id: string, email: string | null, idType: string | null, idNumber: string | null) =>
    run("UPDATE Guest SET email = ?, idType = ?, idNumber = ? WHERE id = ?", email, idType, idNumber, id),

  reservations: (hotelId: string) =>
    all<Reservation>("SELECT * FROM Reservation WHERE hotelId = ? ORDER BY checkIn ASC", hotelId),
  reservationById: (hotelId: string, id: string) =>
    one<Reservation>("SELECT * FROM Reservation WHERE hotelId = ? AND id = ?", hotelId, id),
  reservationPublicById: (id: string) =>
    one<Reservation>("SELECT * FROM Reservation WHERE id = ?", id),
  insertReservation: (r: Reservation) => run(
    "INSERT INTO Reservation (id,hotelId,roomId,guestId,checkIn,checkOut,guests,status,source,ratePerNight,notes,createdAt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
    r.id, r.hotelId, r.roomId, r.guestId, r.checkIn, r.checkOut, r.guests, r.status, r.source, r.ratePerNight, r.notes ?? null, r.createdAt),
  setReservationStatus: (id: string, status: string) =>
    run("UPDATE Reservation SET status = ? WHERE id = ?", status, id),
  setReservationNotes: (id: string, notes: string) =>
    run("UPDATE Reservation SET notes = ? WHERE id = ?", notes, id),

  charges: (hotelId: string) =>
    all<FolioCharge>("SELECT * FROM FolioCharge WHERE hotelId = ?", hotelId),
  insertCharge: (c: FolioCharge & { createdById?: string | null }) => run(
    "INSERT INTO FolioCharge (id,hotelId,reservationId,label,amount,createdById,createdAt) VALUES (?,?,?,?,?,?,?)",
    c.id, c.hotelId, c.reservationId, c.label, c.amount, c.createdById ?? null, nowISO()),

  payments: (hotelId: string) =>
    all<Payment>("SELECT * FROM Payment WHERE hotelId = ?", hotelId),
  insertPayment: (p: Payment & { createdById?: string | null }) => run(
    "INSERT INTO Payment (id,hotelId,reservationId,method,amount,createdById,createdAt) VALUES (?,?,?,?,?,?,?)",
    p.id, p.hotelId, p.reservationId, p.method, p.amount, p.createdById ?? null, nowISO()),

  auditLogs: (hotelId: string, take = 20) =>
    all<AuditLog>("SELECT * FROM AuditLog WHERE hotelId = ? ORDER BY createdAt DESC LIMIT ?", hotelId, take),
  insertAudit: (hotelId: string, actorId: string | null, actorName: string | null, action: string) => run(
    "INSERT INTO AuditLog (id,hotelId,actorId,actorName,action,createdAt) VALUES (?,?,?,?,?,?)",
    newId(), hotelId, actorId, actorName, action, nowISO()),
};
