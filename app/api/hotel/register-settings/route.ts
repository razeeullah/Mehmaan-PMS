import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { repo } from "@/lib/db";
import { audit } from "@/lib/data";

export async function POST(req: Request) {
  const session = await getSession();
  if (!session || !["OWNER", "MANAGER"].includes(session.role)) {
    return NextResponse.json({ error: "Only Owner or Manager can update register settings." }, { status: 403 });
  }
  const body = await req.json().catch(() => ({}));
  const name = String(body.name || "").trim();
  const address = String(body.address || "").trim();
  const registerLicenseNo = body.registerLicenseNo ? String(body.registerLicenseNo).trim() : null;
  const registerFormat = body.registerFormat === "detailed" ? "detailed" : "standard";

  if (!name || !address) {
    return NextResponse.json({ error: "Hotel name and address are required." }, { status: 400 });
  }
  await repo.updateRegisterConfig(session.hotelId, {
    name,
    address,
    registerLicenseNo,
    registerFormat,
  });
  await audit(session.hotelId, session, `Guest register header settings updated`);
  return NextResponse.json({ ok: true, message: "Register settings saved." });
}
