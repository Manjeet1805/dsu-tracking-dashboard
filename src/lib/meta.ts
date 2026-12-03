const META_BASE = "https://graph.facebook.com/v21.0";

export interface MetaAdRow {
  ad_id: string;
  ad_name: string;
  campaign_id: string;
  campaign_name: string;
  adset_id: string;
  adset_name: string;
  spend: number;
  impressions: number;
  clicks: number;
  ctr: number;
  conversions: number;
  cost_per_conversion: number | null;
}

export interface MetaDailySpend {
  date: string;
  spend: number;
}

async function getJson(url: string, token: string) {
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(`Meta API ${res.status}`);
  return res.json();
}

/** Account-Level: täglicher Spend */
export async function loadMetaDailySpend(
  since: string,
  until: string
): Promise<{ rows: MetaDailySpend[]; error: string | null }> {
  const token = process.env.META_ACCESS_TOKEN;
  const accountId = process.env.META_AD_ACCOUNT_ID;
  if (!token || !accountId) return { rows: [], error: null };

  try {
    const act = accountId.startsWith("act_") ? accountId : `act_${accountId}`;
    const params = new URLSearchParams({
      fields: "spend",
      time_range: JSON.stringify({ since, until }),
      time_increment: "1",
      limit: "200",
    });
    const payload = await getJson(
      `${META_BASE}/${act}/insights?${params}`,
      token
    );
    const rows: MetaDailySpend[] = (payload.data ?? []).map(
      (row: { date_start?: string; spend?: string }) => ({
        date: row.date_start ?? "",
        spend: Number(row.spend ?? 0) || 0,
      })
    );
    return { rows, error: null };
  } catch (error) {
    const msg =
      error instanceof Error ? error.message : "Meta Ads nicht erreichbar";
    return { rows: [], error: msg };
  }
}

/** Ad-Level: Metriken pro Anzeige */
export async function loadMetaAds(
  since: string,
  until: string
): Promise<{ rows: MetaAdRow[]; error: string | null }> {
  const token = process.env.META_ACCESS_TOKEN;
  const accountId = process.env.META_AD_ACCOUNT_ID;
  if (!token || !accountId) return { rows: [], error: null };

  try {
    const act = accountId.startsWith("act_") ? accountId : `act_${accountId}`;
    const params = new URLSearchParams({
      fields:
        "ad_id,ad_name,campaign_id,campaign_name,adset_id,adset_name,spend,impressions,clicks,ctr,actions,cost_per_action_type",
      time_range: JSON.stringify({ since, until }),
      level: "ad",
      limit: "500",
      filtering: JSON.stringify([
        { field: "impressions", operator: "GREATER_THAN", value: "0" },
      ]),
    });

    const allData: Array<Record<string, unknown>> = [];
    let url: string | null = `${META_BASE}/${act}/insights?${params}`;

    while (url) {
      const payload = await getJson(url, token);
      allData.push(...(payload.data ?? []));
      url = payload.paging?.next ?? null;
    }

    const rows: MetaAdRow[] = allData.map((row) => {
      const spend = Number(row.spend ?? 0) || 0;
      const impressions = Number(row.impressions ?? 0) || 0;
      const clicks = Number(row.clicks ?? 0) || 0;
      const ctr = Number(row.ctr ?? 0) || 0;

      // Conversions aus actions extrahieren (Lead, CompleteRegistration, etc.)
      let conversions = 0;
      const actions = row.actions as
        | Array<{ action_type?: string; value?: string }>
        | undefined;
      if (actions) {
        for (const action of actions) {
          if (
            action.action_type === "lead" ||
            action.action_type === "offsite_conversion.fb_pixel_lead" ||
            action.action_type === "offsite_conversion.fb_pixel_complete_registration"
          ) {
            conversions += Number(action.value ?? 0);
          }
        }
      }

      return {
        ad_id: String(row.ad_id ?? ""),
        ad_name: String(row.ad_name ?? ""),
        campaign_id: String(row.campaign_id ?? ""),
        campaign_name: String(row.campaign_name ?? ""),
        adset_id: String(row.adset_id ?? ""),
        adset_name: String(row.adset_name ?? ""),
        spend,
        impressions,
        clicks,
        ctr,
        conversions,
        cost_per_conversion: conversions > 0 ? spend / conversions : null,
      };
    });

    rows.sort((a, b) => b.spend - a.spend);
    return { rows, error: null };
  } catch (error) {
    const msg =
      error instanceof Error ? error.message : "Meta Ads nicht erreichbar";
    return { rows: [], error: msg };
  }
}
