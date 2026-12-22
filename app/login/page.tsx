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
          <div><strong>Mehmaan PMS</strong><small style={{ color: "var(--muted)" }}>Hotel management for Pakistani hotels</small></div>
        </div>
        <LoginForm />
        <p className="hint">
          Demo logins — Owner: owner@mehmaan.pk / owner123 · Front Desk: desk@mehmaan.pk / desk123 ·
          Housekeeping: housekeeping@mehmaan.pk / clean123. Change before real use.
        </p>
      </div>
    </div>
  );
}
