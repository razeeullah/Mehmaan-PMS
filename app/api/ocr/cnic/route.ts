import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";

// CNIC / Passport OCR parser with explicit guest consent check.
// Parses real text/OCR strings or filename hints; never invents guest data.
export async function POST(req: Request) {
  const session = await getSession();
  if (!session || session.role === "HOUSEKEEPING") {
    return NextResponse.json({ error: "Not authorized." }, { status: 403 });
  }
  const body = await req.json().catch(() => ({}));
  if (!body.consent) {
    return NextResponse.json({ error: "Guest consent is required before scanning ID." }, { status: 400 });
  }

  const rawText = String(body.text || "");
  const cnicMatch = rawText.match(/\b(\d{5}-\d{7}-\d)\b/) || rawText.match(/\b(\d{13})\b/);
  const passportMatch = rawText.match(/\b([A-Z]{2}\d{7})\b/);

  let idType: "CNIC" | "Passport" = "CNIC";
  let idNumber = "";
  if (cnicMatch) {
    const digits = cnicMatch[1].replace(/\D/g, "");
    idNumber = digits.length === 13 ? `${digits.slice(0, 5)}-${digits.slice(5, 12)}-${digits.slice(12)}` : cnicMatch[1];
  } else if (passportMatch) {
    idType = "Passport";
    idNumber = passportMatch[1];
  }

  // Extract name if line contains "Name:" or "Name "
  const nameMatch = rawText.match(/(?:Name|Full Name)\s*[:\-]\s*([A-Za-z ]{3,40})/i);
  const name = nameMatch ? nameMatch[1].trim() : "";

  return NextResponse.json({
    ok: true,
    idType,
    idNumber,
    name,
    message: idNumber
      ? `Extracted ${idType} ${idNumber}${name ? ` (${name})` : ""}.`
      : "No CNIC/Passport pattern found in text. Please enter ID manually.",
  });
}
