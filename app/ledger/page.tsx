import { requireSession } from "@/lib/auth";
import { repo } from "@/lib/db";
import { computeLedgerSummary } from "@/lib/pos-ledger";
import { LedgerClient } from "@/components/ledger-client";

export const dynamic = "force-dynamic";

export default async function LedgerPage() {
  const session = await requireSession(["OWNER", "MANAGER", "ACCOUNTANT", "FRONT_DESK"]);
  const [accounts, invoices, payments, commissions, reservations, guests] = await Promise.all([
    repo.corporateAccounts(session.hotelId),
    repo.ledgerInvoices(session.hotelId),
    repo.ledgerPayments(session.hotelId),
    repo.agentCommissions(session.hotelId),
    repo.reservations(session.hotelId),
    repo.guests(session.hotelId),
  ]);

  const gMap = new Map(guests.map((g) => [g.id, g]));
  const summary = computeLedgerSummary(accounts, invoices, payments);

  return (
    <LedgerClient
      initialAccounts={accounts}
      initialInvoices={invoices}
      initialCommissions={commissions}
      initialSummary={summary}
      reservations={reservations
        .filter((r) => ["confirmed", "checked_in", "checked_out"].includes(r.status))
        .map((r) => ({ id: r.id, guestName: gMap.get(r.guestId)?.name || "Guest", checkIn: r.checkIn, checkOut: r.checkOut }))}
      userRole={session.role}
    />
  );
}
