import { NextRequest, NextResponse } from "next/server";
import { loadUpcomingCalendly } from "@/lib/calendly";
import { verifyToken } from "@/lib/supabase-server";

export async function GET(req: NextRequest) {
  /* ── Auth ─────────────────────────────────────────── */
  const auth = req.headers.get("authorization");
  const pw = req.nextUrl.searchParams.get("pw");

  if (auth?.startsWith("Bearer ")) {
    const user = await verifyToken(auth.slice(7));
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  } else {
    const expected = process.env.DASHBOARD_PASSWORD;
    if (expected && pw !== expected) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  /* ── Upcoming Calendly laden ─────────────────────── */
  const upcoming = await loadUpcomingCalendly();

  return NextResponse.json({
    groups: upcoming.groups,
    total: upcoming.total,
    error: upcoming.error,
  });
}
