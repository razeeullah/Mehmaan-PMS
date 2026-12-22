import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { repo } from "@/lib/db";
import { audit } from "@/lib/data";

export async function POST(req: Request) {
  const session = await getSession();
  if (!session || !["OWNER", "MANAGER", "ACCOUNTANT"].includes(session.role)) {
    return NextResponse.json({ error: "Only Owner, Manager, or Accountant can update tax settings." }, { status: 403 });
  }
  const body = await req.json().catch(() => ({}));
  const cfg = {
    taxLabel: String(body.taxLabel || "Sales Tax (Placeholder — Owner to set)").trim(),
    cashRatePct: Math.max(0, Math.min(50, Number(body.cashRatePct || 0))),
    digitalRatePct: Math.max(0, Math.min(50, Number(body.digitalRatePct || 0))),
    directSavedEstimatePct: Math.max(0, Math.min(50, Number(body.directSavedEstimatePct || 0))),
  };
  await repo.setHotelTaxConfig(session.hotelId, JSON.stringify(cfg));
  await audit(
    session.hotelId,
    session,
    `Tax config updated (${cfg.taxLabel}: Cash ${cfg.cashRatePct}%, Digital ${cfg.digitalRatePct}%)`
  );
  return NextResponse.json({ ok: true, message: "Tax configuration saved.", taxConfig: cfg });
}
