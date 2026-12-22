import { NextResponse } from "next/server";
import { repo } from "@/lib/db";
import { ensureSeed } from "@/lib/seed";
import { createSession, verifyPassword } from "@/lib/auth";

export async function POST(req: Request) {
  await ensureSeed();
  const { email, password } = await req.json().catch(() => ({}));
  const user = await repo.userByEmail(String(email || "").toLowerCase());
  if (!user || !verifyPassword(String(password || ""), user.passwordHash)) {
    return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
  }
  await createSession({
    userId: user.id, hotelId: user.hotelId, name: user.name, email: user.email, role: user.role,
  });
  return NextResponse.json({ ok: true });
}
