import { requireSession } from "@/lib/auth";
import { repo } from "@/lib/db";
import { todayISO } from "@/lib/core";
import { PageHeader } from "@/components/server";
import { DataManager } from "@/components/data-manager";

export const dynamic = "force-dynamic";

export default async function DataPage() {
  const session = await requireSession(["OWNER", "MANAGER"]);
  const [hotel, batches] = await Promise.all([
    repo.hotelById(session.hotelId),
    repo.importBatches(session.hotelId),
  ]);

  return (
    <>
      <PageHeader
        title="Import & Export"
        meta={`${hotel?.name} · ${todayISO()} · Onboarding import & full exit export`}
      />
      <DataManager batches={batches} isOwner={session.role === "OWNER"} />
    </>
  );
}
