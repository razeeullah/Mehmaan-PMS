import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cookies } from "next/headers";
import { repo } from "@/lib/db";
import { addDays, money, todayISO } from "@/lib/core";
import { parseDirectBookConfig } from "@/lib/direct-booking";
import { DirectBookWidget } from "@/components/direct-book";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const hotel = await repo.hotelBySlug(slug);
  if (!hotel) return { title: "Hotel Not Found" };
  const cleanName = hotel.name.replace(" (pilot)", "");
  const title = `Book Direct — ${cleanName}, ${hotel.city}`;
  const description = `Official direct booking page for ${cleanName} in ${hotel.city}. Live PKR rates, zero OTA commission, instant WhatsApp support.`;
  return {
    title,
    description,
    openGraph: { title, description, type: "website" },
  };
}

export default async function HotelDirectBookPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const hotel = await repo.hotelBySlug(slug);
  if (!hotel) notFound();

  const roomTypes = await repo.roomTypes(hotel.id);
  const cfg = parseDirectBookConfig(hotel.directBookConfigJson);
  const t = todayISO();
  const cleanName = hotel.name.replace(" (pilot)", "");

  let lastStay: { id: string; name: string; phone: string } | null = null;
  try {
    const raw = (await cookies()).get("mehmaan_last_stay")?.value;
    if (raw) lastStay = JSON.parse(raw);
  } catch {}

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Hotel",
    name: cleanName,
    address: {
      "@type": "PostalAddress",
      streetAddress: hotel.address,
      addressLocality: hotel.city,
      addressCountry: "PK",
    },
    telephone: hotel.phone,
    checkinTime: hotel.checkInTime,
    checkoutTime: hotel.checkOutTime,
    priceRange: "PKR",
  };

  return (
    <div style={{ maxWidth: 1060, margin: "0 auto", padding: "28px 20px" }}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <header>
        <div>
          <h1>{cleanName}</h1>
          <p>{hotel.city} · {hotel.address} · Commission-free direct booking</p>
        </div>
        {lastStay && (
          <Link className="mini primary-mini" href={`/stay/${lastStay.id}`}>
            View your booking ({lastStay.name}) →
          </Link>
        )}
      </header>

      {cfg.photos.length > 0 && (
        <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {cfg.photos.slice(0, 6).map((url, idx) => (
            <img key={idx} src={url} alt={`${cleanName} photo ${idx + 1}`} className="h-40 w-full rounded-xl object-cover border border-slate-200" />
          ))}
        </div>
      )}

      <div className="grid two">
        <div className="card">
          <h2>Reserve your stay</h2>
          <DirectBookWidget
            hotelSlug={hotel.slug}
            hotelName={cleanName}
            hotelWhatsapp={hotel.whatsapp || hotel.phone}
            googleReviewUrl={hotel.googleReviewUrl}
            paymentAccountDetails={hotel.paymentAccountDetails}
            paymentGatewayUrl={cfg.paymentGatewayUrl}
            cancellationPolicy={cfg.cancellationPolicy}
            packages={cfg.packages}
            roomTypes={roomTypes}
            today={t}
            tomorrow={addDays(t, 1)}
            defaultName={lastStay?.name || ""}
            defaultPhone={lastStay?.phone || ""}
          />
        </div>

        <div style={{ display: "grid", gap: 16, alignContent: "start" }}>
          <div className="card">
            <h2>Room types &amp; rates</h2>
            <table>
              <tbody>
                {roomTypes.map((type) => (
                  <tr key={type.id}>
                    <td>
                      <strong>{type.name}</strong>
                      <br />
                      <small className="hint">
                        Sleeps {type.capacity}
                        {cfg.roomAmenities[type.id]?.length ? ` · ${cfg.roomAmenities[type.id].join(", ")}` : ""}
                      </small>
                    </td>
                    <td style={{ textAlign: "right", fontWeight: 600 }}>{money(type.baseRate)}/night</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="hint" style={{ marginTop: 12 }}>
              Check-in: <strong>{hotel.checkInTime}</strong> · Check-out: <strong>{hotel.checkOutTime}</strong><br />
              WhatsApp: <strong>{hotel.whatsapp || hotel.phone}</strong>
            </p>
            {cfg.mapUrl && (
              <p className="mt-2 text-xs">
                <a href={cfg.mapUrl} target="_blank" rel="noreferrer" className="font-bold underline">
                  Open Location Map →
                </a>
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
