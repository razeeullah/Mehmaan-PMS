import "./globals.css";
import { getSession } from "@/lib/auth";
import { repo } from "@/lib/db";
import { LogoutButton } from "@/components/client";
import { SidebarNav } from "@/components/nav";
import { CookieBanner } from "@/components/cookie-banner";
import { PropertySwitcher } from "@/components/property-switcher";
import { PwaRegister } from "@/components/pwa-register";
import { OfflineBar } from "@/components/offline-bar";

export const metadata = {
  title: "Mehmaan PMS — Hotel Management for Pakistani Hotels",
  description: "Multi-tenant hotel PMS SaaS with 30s digital check-in, WhatsApp automation, guest portal, and reports.",
  manifest: "/manifest.webmanifest",
};

export const viewport = {
  themeColor: "#0a4635",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) {
    return (
      <html lang="en"><body>{children}<CookieBanner /><PwaRegister /></body></html>
    );
  }
  const [hotel, userHotels] = await Promise.all([
    repo.hotelById(session.hotelId),
    repo.userHotels(session.userId),
  ]);

  return (
    <html lang="en">
      <body>
        <div className="shell">
          <aside className="sidebar">
            <div className="brand">
              <span className="mark">M</span>
              <div>
                <strong>Mehmaan PMS</strong>
                <small>{hotel?.name || "Production v1"}</small>
              </div>
            </div>
            <PropertySwitcher currentHotelId={session.hotelId} hotels={userHotels} />
            <SidebarNav role={session.role} />
            <div className="side-foot">
              <div>
                <div className="role-pill">{session.role.replace("_", " ")}</div>
                <p style={{ marginTop: 6, opacity: 1, fontWeight: 600 }}>{session.name}</p>
              </div>
              <LogoutButton />
              <p>Installable PWA · PKR billing &amp; WhatsApp automation.</p>
            </div>
          </aside>
          <main>
            <OfflineBar hotelId={session.hotelId} userId={session.userId} userName={session.name} />
            {children}
          </main>
        </div>
        <CookieBanner />
        <PwaRegister />
      </body>
    </html>
  );
}
