import { requireSession } from "@/lib/auth";
import { repo } from "@/lib/db";
import { getSanitizedInHouseRooms } from "@/lib/pos-ledger";
import { PosClient } from "@/components/pos-client";

export const dynamic = "force-dynamic";

export default async function PosPage() {
  const session = await requireSession(["OWNER", "MANAGER", "FRONT_DESK", "RESTAURANT", "ACCOUNTANT"]);
  const [hotel, menu, orders, inHouseRooms] = await Promise.all([
    repo.hotelById(session.hotelId),
    repo.menuItems(session.hotelId),
    repo.posOrders(session.hotelId),
    getSanitizedInHouseRooms(session.hotelId),
  ]);

  return (
    <PosClient
      initialMenu={menu}
      initialOrders={orders}
      inHouseRooms={inHouseRooms}
      hotelName={hotel?.name || "Hotel"}
    />
  );
}
