import "./globals.css";
import { getSession } from "@/lib/auth";
import { LogoutButton } from "@/components/client";
import { SidebarNav } from "@/components/nav";
import { CookieBanner } from "@/components/cookie-banner";

export const metadata = {
  title: "Mehmaan PMS — Hotel Management for Pakistani Hotels",
  description: "Multi-tenant hotel PMS SaaS with AI front desk, billing, housekeeping and reports.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) {
    return (
      <html lang="en"><body>{children}<CookieBanner /></body></html>
    );
  }
  return (
    <html lang="en">
      <body>
        <div className="shell">
          <aside className="sidebar">
            <div className="brand">
              <span className="mark">M</span>
              <div><strong>Mehmaan PMS</strong><small>Grand Montis · Production v1</small></div>
            </div>
            <SidebarNav role={session.role} />
            <div className="side-foot">
              <div>
                <div className="role-pill">{session.role.replace("_", " ")}</div>
                <p style={{ marginTop: 6, opacity: 1, fontWeight: 600 }}>{session.name}</p>
              </div>
              <LogoutButton />
              <p>Pilot workspace · PKR billing &amp; WhatsApp AI desk.</p>
            </div>
          </aside>
          <main>{children}</main>
        </div>
        <CookieBanner />
      </body>
    </html>
  );
}
