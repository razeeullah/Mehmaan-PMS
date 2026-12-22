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
  capacity INTEGER DEFAULT 2
);

CREATE TABLE IF NOT EXISTS Room (
  id TEXT PRIMARY KEY,
  hotelId TEXT NOT NULL REFERENCES Hotel(id),
  roomTypeId TEXT NOT NULL REFERENCES RoomType(id),
  number TEXT NOT NULL,
  floor TEXT,
  housekeeping TEXT DEFAULT 'clean',
  maintenance INTEGER DEFAULT 0,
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
  vip INTEGER DEFAULT 0,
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
  createdAt TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS FolioCharge (
  id TEXT PRIMARY KEY,
  hotelId TEXT NOT NULL,
  reservationId TEXT NOT NULL REFERENCES Reservation(id),
  label TEXT NOT NULL,
  amount INTEGER NOT NULL,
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

CREATE INDEX IF NOT EXISTS idx_res_hotel ON Reservation(hotelId, checkIn);
CREATE INDEX IF NOT EXISTS idx_res_room ON Reservation(roomId, checkIn, checkOut);
CREATE INDEX IF NOT EXISTS idx_charge_hotel ON FolioCharge(hotelId, reservationId);
CREATE INDEX IF NOT EXISTS idx_payment_hotel ON Payment(hotelId, reservationId);
CREATE INDEX IF NOT EXISTS idx_audit_hotel ON AuditLog(hotelId, createdAt);
CREATE INDEX IF NOT EXISTS idx_guest_hotel ON Guest(hotelId);
CREATE INDEX IF NOT EXISTS idx_room_hotel ON Room(hotelId);
