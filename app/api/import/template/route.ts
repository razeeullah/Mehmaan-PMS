import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { toCsv } from "@/lib/csv-zip";
import { addDays, todayISO } from "@/lib/core";

export async function GET(req: Request) {
  const session = await getSession();
  if (!session || !["OWNER", "MANAGER"].includes(session.role)) {
    return NextResponse.json({ error: "Not authorized." }, { status: 403 });
  }
  const kind = new URL(req.url).searchParams.get("kind") || "rooms";
  const t = todayISO();

  let csv = "";
  if (kind === "rooms") {
    csv = toCsv(
      ["RoomNumber", "RoomType", "BaseRatePKR", "Capacity", "Floor", "Housekeeping"],
      [["205", "Deluxe", 14500, 2, "2", "clean"]]
    );
  } else if (kind === "rates") {
    csv = toCsv(
      ["RoomType", "BaseRatePKR", "Capacity"],
      [["Executive Suite", 22000, 3]]
    );
  } else if (kind === "guests") {
    csv = toCsv(
      ["Name", "Phone", "IDType", "IDNumber", "Nationality", "City"],
      [["Demo Guest", "0300-1234567", "CNIC", "35202-1234567-1", "Pakistani", "Lahore"]]
    );
  } else if (kind === "reservations") {
    csv = toCsv(
      ["GuestName", "Phone", "RoomNumber", "RoomType", "CheckIn", "CheckOut", "RatePKR", "AdvancePaidPKR", "Source"],
      [["Demo Guest", "0300-1234567", "", "Deluxe", addDays(t, 5), addDays(t, 7), 14500, 5000, "Excel Import"]]
    );
  } else {
    return NextResponse.json({ error: "Unknown template kind." }, { status: 400 });
  }

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="mehmaan-template-${kind}.csv"`,
    },
  });
}
