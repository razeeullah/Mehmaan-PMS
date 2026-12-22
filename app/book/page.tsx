import { ensureSeed } from "@/lib/seed";
import HotelDirectBookPage from "./[slug]/page";

export const dynamic = "force-dynamic";

export default async function BookPage() {
  const hotel = await ensureSeed();
  return <HotelDirectBookPage params={Promise.resolve({ slug: hotel.slug })} />;
}
