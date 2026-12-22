import crypto from "crypto";

const SECRET = process.env.SESSION_SECRET || "dev-only-secret-change-in-production";

function aesKey(): Buffer {
  return crypto.createHash("sha256").update(SECRET).digest();
}

export function encryptIdNumber(plain: string | null | undefined): string | null {
  const clean = (plain || "").trim();
  if (!clean) return null;
  if (clean.startsWith("enc:v1:")) return clean;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", aesKey(), iv);
  const encrypted = Buffer.concat([cipher.update(clean, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc:v1:${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

export function decryptIdNumber(stored: string | null | undefined): string | null {
  if (!stored) return null;
  if (!stored.startsWith("enc:v1:")) return stored;
  const parts = stored.split(":");
  if (parts.length !== 5) return null;
  try {
    const iv = Buffer.from(parts[2], "hex");
    const tag = Buffer.from(parts[3], "hex");
    const data = Buffer.from(parts[4], "hex");
    const decipher = crypto.createDecipheriv("aes-256-gcm", aesKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

export function maskIdNumber(plainOrEncrypted: string | null | undefined): string | null {
  const plain = decryptIdNumber(plainOrEncrypted);
  if (!plain) return null;
  if (plain.length <= 6) return "••••" + plain.slice(-2);
  return plain.slice(0, 5) + "••••" + plain.slice(-3);
}

export function signStayToken(reservationId: string): string {
  return crypto
    .createHmac("sha256", SECRET)
    .update(`stay:${reservationId}`)
    .digest("hex")
    .slice(0, 24);
}

export function verifyStayToken(reservationId: string, token: string | null | undefined): boolean {
  if (!token) return false;
  const expected = signStayToken(reservationId);
  if (token.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(token), Buffer.from(expected));
}
