import { NextRequest, NextResponse } from "next/server";
import { verifyToken } from "@/lib/supabase-server";
import { createServerClient } from "@/lib/supabase-server";

async function authenticate(req: NextRequest) {
  const auth = req.headers.get("authorization");
  if (!auth?.startsWith("Bearer ")) return null;
  return verifyToken(auth.slice(7));
}

/** GET /api/sales-reports – fetch all sales reports */
export async function GET(req: NextRequest) {
  const user = await authenticate(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const sb = createServerClient();
  const { data, error } = await sb
    .from("sales_reports")
    .select("*")
    .order("date", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ reports: data });
}

/** POST /api/sales-reports – upsert a sales report */
export async function POST(req: NextRequest) {
  const user = await authenticate(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json();
  const { date, raw_text, call_performance, sales_performance, total_revenue, breakdown } = body;

  if (!date) {
    return NextResponse.json({ error: "date is required" }, { status: 400 });
  }

  const sb = createServerClient();
  const { data, error } = await sb
    .from("sales_reports")
    .upsert(
      {
        date,
        raw_text,
        call_performance,
        sales_performance,
        total_revenue,
        breakdown,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "date" }
    )
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ report: data });
}

/** DELETE /api/sales-reports?date=YYYY-MM-DD – delete a sales report */
export async function DELETE(req: NextRequest) {
  const user = await authenticate(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const date = req.nextUrl.searchParams.get("date");
  if (!date) {
    return NextResponse.json({ error: "date param required" }, { status: 400 });
  }

  const sb = createServerClient();
  const { error } = await sb.from("sales_reports").delete().eq("date", date);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
