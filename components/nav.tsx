"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type NavItem = { href: string; label: string };

export function SidebarNav({ role }: { role: string }) {
  const pathname = usePathname();
  const items: NavItem[] = role === "RESTAURANT"
    ? [{ href: "/pos", label: "Restaurant POS" }]
    : [
    { href: "/", label: "Dashboard" },
    { href: "/calendar", label: "Tape Chart" },
    { href: "/reservations", label: "Reservations" },
    { href: "/rooms", label: "Rooms & Housekeeping" },
    { href: "/housekeeping", label: "Housekeeping Mobile" },
    ...(role !== "HOUSEKEEPING" ? [
      { href: "/pos", label: "Restaurant POS" },
      { href: "/ledger", label: "BTC Ledger & Agents" },
      { href: "/guests", label: "Guests & VIPs" },
      { href: "/register", label: "Guest Register" },
      { href: "/ota", label: "OTA Inbox" },
      { href: "/whatsapp", label: "WhatsApp & Templates" },
      { href: "/ai", label: "AI Assistant" },
      { href: "/night-audit", label: "Night Audit" },
      { href: "/tax-invoices", label: "Tax Invoices" },
      { href: "/reports", label: "Reports & Register" },
    ] : []),
    ...(["OWNER", "MANAGER"].includes(role) ? [
      { href: "/data", label: "Import & Export" },
      { href: "/direct-settings", label: "Direct Booking Setup" },
      { href: "/integrations", label: "API & Integrations" },
      { href: "/owner", label: "Multi-Property" },
    ] : []),
    ...(["OWNER", "MANAGER", "ACCOUNTANT"].includes(role) ? [
      { href: "/owner-pack", label: "Owner Pack" },
    ] : []),
    { href: "/book", label: "Direct Booking Page" },
  ];

  return (
    <nav>
      {items.map((item) => {
        const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
        return (
          <Link key={item.href} href={item.href} className={active ? "active" : ""}>
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
