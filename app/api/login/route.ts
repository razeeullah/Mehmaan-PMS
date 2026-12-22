import { NextResponse } from "next/server";
import { repo } from "@/lib/db";
import { ensureSeed } from "@/lib/seed";
import { createSession, verifyPassword } from "@/lib/auth";

export async function POST(req: Request) {
  await ensureSeed();
  const { email, password } = await req.json().catch(() => ({}));
  const normalizedEmail = String(email || "").trim().toLowerCase();

  if (
    process.env.NODE_ENV === "production" &&
    process.env.ALLOW_DEMO_LOGIN !== "true" &&
    normalizedEmail.endsWith("@mehmaan.pk")
  ) {
    return NextResponse.json(
      { error: "Demo accounts are disabled in production. Sign in with your hotel staff account." },
      { status: 403 }
    );
  }

  const user = await repo.userByEmail(normalizedEmail);
  if (!user || !verifyPassword(String(password || ""), user.passwordHash)) {
    return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
  }
  await createSession({
    userId: user.id, hotelId: user.hotelId, name: user.name, email: user.email, role: user.role,
  });
  return NextResponse.json({ ok: true });
}
