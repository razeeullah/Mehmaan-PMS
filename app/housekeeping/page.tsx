import { requireSession } from "@/lib/auth";
import { buildHousekeepingBoard } from "@/lib/housekeeping";
import { HousekeepingBoard } from "@/components/housekeeping-board";

export const dynamic = "force-dynamic";

export default async function HousekeepingPage() {
  const session = await requireSession();
  const board = await buildHousekeepingBoard(session.hotelId);

  return (
    <HousekeepingBoard
      initialBoard={board}
      userRole={session.role}
      userName={session.name}
    />
  );
}
