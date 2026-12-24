import { NextRequest, NextResponse } from "next/server";
import {
  buildRange,
  buildYesterday,
  buildCustomRange,
} from "@/lib/date-range";
import { loadTypeform } from "@/lib/typeform";
import { loadCalendly, loadUpcomingCalendly } from "@/lib/calendly";
import { loadMetaAds, loadMetaDailySpend } from "@/lib/meta";
import {
  verifyToken,
  buildCacheKey,
  getCachedResponse,
  setCachedResponse,
} from "@/lib/supabase-server";

export async function GET(req: NextRequest) {
  /* ── Auth (Supabase Token oder Legacy-Passwort) ───── */
  const auth = req.headers.get("authorization");
  const pw = req.nextUrl.searchParams.get("pw");

  if (auth?.startsWith("Bearer ")) {
    const user = await verifyToken(auth.slice(7));
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  } else {
    // Legacy password fallback
    const expected = process.env.DASHBOARD_PASSWORD;
    if (expected && pw !== expected) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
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

  const defaultBudget = Number(req.nextUrl.searchParams.get("defaultBudget")) || 750;
  const dailyBudgetsParam = req.nextUrl.searchParams.get("dailyBudgets");
  let perDayBudgets: Record<string, number> = {};
  try {
    if (dailyBudgetsParam) perDayBudgets = JSON.parse(dailyBudgetsParam);
  } catch {}

  /* ── Cache pruefen ───────────────────────────────── */
  const noCache = req.nextUrl.searchParams.get("noCache") === "1";
  const cacheKey = buildCacheKey({
    days,
    from,
    to,
    defaultBudget: req.nextUrl.searchParams.get("defaultBudget"),
    dailyBudgets: dailyBudgetsParam,
  });

  if (!noCache) {
    try {
      const cached = await getCachedResponse(cacheKey);
      if (cached) {
        return NextResponse.json({ ...(cached as Record<string, unknown>), fromCache: true });
      }
    } catch {
      // Cache-Fehler ignorieren, einfach frisch laden
    }
  }

  /* ── Daten parallel laden (Calendly sequentiell, um 429 zu vermeiden) */
  const [typeform, calendlyResult, metaAds, metaSpend] = await Promise.all([
    loadTypeform(range.since, range.until),
    (async () => {
      const cal = await loadCalendly(range.since, range.until);
      const up = await loadUpcomingCalendly();
      return { cal, up };
    })(),
    loadMetaAds(range.since, range.until),
    loadMetaDailySpend(range.since, range.until),
  ]);
  const calendly = calendlyResult.cal;
  const upcoming = calendlyResult.up;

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

  // Manuelles Budget: immer aus per-day Budgets oder Default berechnen
  let estimatedSpend = 0;
  {
    const cur = new Date(range.since + "T00:00:00");
    const end = new Date(range.until + "T00:00:00");
    while (cur <= end) {
      const dateStr = cur.toISOString().slice(0, 10);
      const dayBudget =
        perDayBudgets[dateStr] !== undefined
          ? perDayBudgets[dateStr]
          : defaultBudget;
      estimatedSpend += dayBudget;
      // Budget auch in dailyMap eintragen fuer Chart
      const entry = dailyMap.get(dateStr) ?? {
        responses: 0,
        qualified: 0,
        calls: 0,
        spend: 0,
      };
      entry.spend = dayBudget;
      dailyMap.set(dateStr, entry);
      cur.setDate(cur.getDate() + 1);
    }
  }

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

  /* ── Ad Performance Baum (Kampagne > Ad-Set > Ad) ── */

  // Namen-Lookup aus Meta-Daten aufbauen
  const nameMap: Record<string, string> = {};
  for (const ad of metaAds.rows) {
    if (ad.campaign_id) nameMap[ad.campaign_id] = ad.campaign_name;
    if (ad.adset_id) nameMap[ad.adset_id] = ad.adset_name;
    if (ad.ad_id) nameMap[ad.ad_id] = ad.ad_name;
  }

  // Namen aus Typeform Hidden Fields ergaenzen
  for (const r of typeform.rows) {
    if (r.utmCampaign && r.campaignName) nameMap[r.utmCampaign] = r.campaignName;
    if (r.utmContent && r.adsetName) nameMap[r.utmContent] = r.adsetName;
    if (r.utmTerm && r.adName) nameMap[r.utmTerm] = r.adName;
  }

  // Baum aufbauen: Campaign > AdSet > Ad
  type Stats = { responses: number; qualified: number; calls: number };
  const tree = new Map<string, Map<string, Map<string, Stats>>>();

  function addToTree(
    campaignId: string,
    adSetId: string,
    adId: string,
    type: "response" | "qualified" | "call"
  ) {
    if (!tree.has(campaignId)) tree.set(campaignId, new Map());
    const campaign = tree.get(campaignId)!;
    if (!campaign.has(adSetId)) campaign.set(adSetId, new Map());
    const adSet = campaign.get(adSetId)!;
    if (!adSet.has(adId)) adSet.set(adId, { responses: 0, qualified: 0, calls: 0 });
    const ad = adSet.get(adId)!;
    if (type === "response") ad.responses++;
    if (type === "qualified") ad.qualified++;
    if (type === "call") ad.calls++;
  }

  for (const r of typeform.rows) {
    const cId = r.utmCampaign || "unbekannt";
    const asId = r.utmContent || "unbekannt";
    const aId = r.utmTerm || "unbekannt";
    addToTree(cId, asId, aId, "response");
    if (r.qualified) addToTree(cId, asId, aId, "qualified");
  }

  for (const r of calendly.rows) {
    const cId = r.utmCampaign || "unbekannt";
    const asId = r.utmContent || "unbekannt";
    const aId = r.utmTerm || "unbekannt";
    addToTree(cId, asId, aId, "call");
  }

  // Baum in JSON serialisieren
  const adPerformance = [...tree.entries()]
    .map(([campaignId, adSets]) => {
      const adSetArr = [...adSets.entries()].map(([adSetId, ads]) => {
        const adArr = [...ads.entries()]
          .map(([adId, stats]) => ({
            id: adId,
            name: nameMap[adId] || "",
            ...stats,
          }))
          .sort((a, b) => b.responses - a.responses);
        const totals = adArr.reduce(
          (acc, a) => ({
            responses: acc.responses + a.responses,
            qualified: acc.qualified + a.qualified,
            calls: acc.calls + a.calls,
          }),
          { responses: 0, qualified: 0, calls: 0 }
        );
        return { id: adSetId, name: nameMap[adSetId] || "", ...totals, ads: adArr };
      }).sort((a, b) => b.responses - a.responses);
      const totals = adSetArr.reduce(
        (acc, a) => ({
          responses: acc.responses + a.responses,
          qualified: acc.qualified + a.qualified,
          calls: acc.calls + a.calls,
        }),
        { responses: 0, qualified: 0, calls: 0 }
      );
      return { id: campaignId, name: nameMap[campaignId] || "", ...totals, adSets: adSetArr };
    })
    .sort((a, b) => b.responses - a.responses);

  /* ── Response ─────────────────────────────────────── */
  const responseBody = {
    range,
    rangeDays,
    metaConnected: !!(
      process.env.META_ACCESS_TOKEN && process.env.META_AD_ACCOUNT_ID
    ),
    kpi: {
      totalResponses,
      qualifiedCount,
      totalCalls,
      totalSpend: estimatedSpend,
      spendIsEstimated: true,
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
    adPerformance,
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
  };

  /* ── In Cache speichern (async, blockiert Response nicht) ── */
  const hasErrors = Object.values(responseBody.errors).some(Boolean);
  if (!hasErrors) {
    // Nur fehlerfreie Responses cachen
    setCachedResponse(cacheKey, responseBody).catch(() => {});
  }

  return NextResponse.json(responseBody);
}

function round(n: number, decimals = 2): number {
  return Math.round(n * 10 ** decimals) / 10 ** decimals;
}
