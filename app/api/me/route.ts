import { NextRequest, NextResponse } from "next/server";
import { currentBuyer } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const email = await currentBuyer(req);
  return email ? NextResponse.json({ email }) : NextResponse.json({ error: "login" }, { status: 401 });
}
