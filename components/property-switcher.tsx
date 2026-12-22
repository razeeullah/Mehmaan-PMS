"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function PropertySwitcher({
  currentHotelId,
  hotels,
}: {
  currentHotelId: string;
  hotels: { hotelId: string; hotelName: string; hotelCity: string }[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  if (hotels.length <= 1) return null;

  return (
    <label style={{ fontSize: 12, color: "rgba(234,243,238,.8)", gap: 4 }}>
      Active Property
      <select
        disabled={busy}
        value={currentHotelId}
        onChange={async (e) => {
          setBusy(true);
          await fetch("/api/hotels/switch", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ hotelId: e.target.value }),
          });
          router.refresh();
          setBusy(false);
        }}
      >
        {hotels.map((h) => (
          <option key={h.hotelId} value={h.hotelId} style={{ color: "#14231d" }}>
            {h.hotelName} ({h.hotelCity})
          </option>
        ))}
      </select>
    </label>
  );
}
