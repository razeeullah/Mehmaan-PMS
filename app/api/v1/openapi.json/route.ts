import { NextResponse } from "next/server";
import { OPENAPI_SPEC } from "@/lib/open-api";

export async function GET() {
  return NextResponse.json(OPENAPI_SPEC);
}
