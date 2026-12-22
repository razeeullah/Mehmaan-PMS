import Link from "next/link";
import { LoginForm } from "@/components/client";
import { ensureSeed } from "@/lib/seed";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  await ensureSeed();
  return (
    <div className="login-wrap">
      <div className="login-card">
        <div className="brand" style={{ color: "var(--ink)" }}>
          <span className="mark">M</span>
          <div>
            <strong>Mehmaan PMS</strong>
            <small style={{ color: "var(--muted)" }}>Hotel staff sign in</small>
          </div>
        </div>
        <LoginForm />
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: "var(--muted)" }}>
          <Link href="/">← Back to home</Link>
          <Link href="/#trial">Request a trial</Link>
        </div>
      </div>
    </div>
  );
}
