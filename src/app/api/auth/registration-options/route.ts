import { NextResponse } from "next/server";
import { getPublicRegistrationOptions } from "@/server/registration";

export const dynamic = "force-dynamic";

export async function GET() {
  const options = await getPublicRegistrationOptions();
  return NextResponse.json(options, {
    headers: { "Cache-Control": "no-store" },
  });
}
