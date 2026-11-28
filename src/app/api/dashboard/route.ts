import { NextRequest, NextResponse } from "next/server";
import {
  buildRange,
  buildYesterday,
  buildCustomRange,
} from "@/lib/date-range";
import { loadTypeform } from "@/lib/typeform";
import { loadCalendly, loadUpcomingCalendly } from "@/lib/calendly";
import { loadMetaAds, loadMetaDailySpend } from "@/lib/meta";

export async function GET(req: NextRequest) {
  /* ── Auth ─────────────────────────────────────────── */
  const pw = req.nextUrl.searchParams.get("pw");
  const expected = process.env.DASHBOARD_PASSWORD;
  if (expected && pw !== expected) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  /* ── Datum-Range ──────────────────────────────────── */
  const days = req.nextUrl.searchParams.get("days"); // 1,3,7,30,90 oder -1
  const from = req.nextUrl.searchParams.get("from");
  const to = req.nextUrl.searchParams.get("to");

  let range: { since: string; until: string };
  if (from || to) {
    range = buildCustomRange(from ?? "", to ?? "");
  } else if (days === "-1") {
    range = buildYesterday();
  } else {
    range = buildRange(Number(days) || 30);
  }

  const threshold = Number(process.env.QUALIFICATION_THRESHOLD) || 500;
  const dailyBudget = Number(process.env.DEFAULT_DAILY_BUDGET) || 750;

  /* ── Daten parallel laden ─────────────────────────── */
  const [typeform, calendly, upcoming, metaAds, metaSpend] =
    await Promise.all([
      loadTypeform(range.since, range.until, threshold),
      loadCalendly(range.since, range.until),
      loadUpcomingCalendly(),
      loadMetaAds(range.since, range.until),
      loadMetaDailySpend(range.since, range.until),
    ]);

  /* ── Metriken berechnen ───────────────────────────── */
  const totalResponses = typeform.rows.length;
  const qualifiedCount = typeform.rows.filter((r) => r.qualified).length;
  const totalCalls = calendly.rows.length;

  // Tägliche Daten für Chart
  const dailyMap = new Map<
    string,
    { responses: number; qualified: number; calls: number; spend: number }
  >();

  // Typeform pro Tag
  for (const r of typeform.rows) {
    const entry = dailyMap.get(r.date) ?? {
      responses: 0,
      qualified: 0,
      calls: 0,
      spend: 0,
    };
    entry.responses++;
    if (r.qualified) entry.qualified++;
    dailyMap.set(r.date, entry);
  }

  // Calendly pro Tag
  for (const r of calendly.rows) {
    const entry = dailyMap.get(r.date) ?? {
      responses: 0,
      qualified: 0,
      calls: 0,
      spend: 0,
    };
    entry.calls++;
    dailyMap.set(r.date, entry);
  }

  // Meta Spend pro Tag
  for (const r of metaSpend.rows) {
    const entry = dailyMap.get(r.date) ?? {
      responses: 0,
      qualified: 0,
      calls: 0,
      spend: 0,
    };
    entry.spend = r.spend;
    dailyMap.set(r.date, entry);
  }

  const dailyData = [...dailyMap.entries()]
    .map(([date, data]) => ({ date, ...data }))
    .sort((a, b) => a.date.localeCompare(b.date));

  // Gesamter Ad Spend
  const totalSpend = metaSpend.rows.reduce((sum, r) => sum + r.spend, 0);

  // Tage im Zeitraum berechnen
  const msPerDay = 86_400_000;
  const sinceDate = new Date(range.since + "T00:00:00");
  const untilDate = new Date(range.until + "T23:59:59");
  const rangeDays =
    Math.ceil((untilDate.getTime() - sinceDate.getTime()) / msPerDay) || 1;

  // Falls kein Meta: geschätzter Spend aus DEFAULT_DAILY_BUDGET
  const estimatedSpend =
    totalSpend > 0 ? totalSpend : dailyBudget * rangeDays;

  // Abgeleitete Metriken
  const costPerResponse =
    totalResponses > 0 ? estimatedSpend / totalResponses : 0;
  const costPerQualified =
    qualifiedCount > 0 ? estimatedSpend / qualifiedCount : 0;
  const costPerCall = totalCalls > 0 ? estimatedSpend / totalCalls : 0;
  const qualRate =
    totalResponses > 0 ? (qualifiedCount / totalResponses) * 100 : 0;
  const callRate =
    totalResponses > 0 ? (totalCalls / totalResponses) * 100 : 0;

  /* ── Response ─────────────────────────────────────── */
  return NextResponse.json({
    range,
    rangeDays,
    threshold,
    metaConnected: !!(
      process.env.META_ACCESS_TOKEN && process.env.META_AD_ACCOUNT_ID
    ),
    kpi: {
      totalResponses,
      qualifiedCount,
      totalCalls,
      totalSpend: estimatedSpend,
      spendIsEstimated: totalSpend === 0,
      costPerResponse: round(costPerResponse),
      costPerQualified: round(costPerQualified),
      costPerCall: round(costPerCall),
      qualRate: round(qualRate),
      callRate: round(callRate),
    },
    daily: dailyData,
    funnel: [
      { label: "Typeform Responses", value: totalResponses },
      { label: "Qualifiziert", value: qualifiedCount },
      { label: "Calls gebucht", value: totalCalls },
    ],
    upcoming: {
      groups: upcoming.groups,
      total: upcoming.total,
      error: upcoming.error,
    },
    metaAds: {
      rows: metaAds.rows,
      error: metaAds.error,
    },
    errors: {
      typeform: typeform.error,
      calendly: calendly.error,
      metaAds: metaAds.error,
      metaSpend: metaSpend.error,
    },
  });
}

function round(n: number, decimals = 2): number {
  return Math.round(n * 10 ** decimals) / 10 ** decimals;
}
