import { createClient } from "@supabase/supabase-js";

/** Server-side Supabase client – uses service role key for auth verification */
export function createServerClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  );
}

/** Verify a Supabase access token and return the user, or null */
export async function verifyToken(token: string) {
  const sb = createServerClient();
  const { data, error } = await sb.auth.getUser(token);
  if (error || !data.user) return null;
  return data.user;
}

/* ── Dashboard Cache ──────────────────────────────────── */

/**
 * Build a unique cache key from request parameters.
 * - "days:30" for preset ranges
 * - "range:2026-12-01:2026-12-24" for custom ranges
 * - Budget params are included so different budgets don't share cache
 */
export function buildCacheKey(params: {
  days?: string | null;
  from?: string | null;
  to?: string | null;
  defaultBudget?: string | null;
  dailyBudgets?: string | null;
}): string {
  const range =
    params.from && params.to
      ? `range:${params.from}:${params.to}`
      : `days:${params.days || "30"}`;
  const budget = params.defaultBudget || "750";
  const daily = params.dailyBudgets || "";
  // Simple hash to keep key short when daily budgets are long
  let hash = 0;
  for (let i = 0; i < daily.length; i++) {
    hash = ((hash << 5) - hash + daily.charCodeAt(i)) | 0;
  }
  return `${range}|b:${budget}${daily ? `|d:${hash}` : ""}`;
}

/**
 * TTL in seconds for a cache key.
 * - "today" (days:1) = 2 minutes (data changes throughout the day)
 * - "yesterday" (days:-1) = 10 minutes
 * - Everything else  = 15 minutes (historische Daten aendern sich kaum)
 */
export function getCacheTtl(cacheKey: string): number {
  if (cacheKey.startsWith("days:1|") || cacheKey === "days:1") return 120;
  if (cacheKey.startsWith("days:-1|") || cacheKey === "days:-1") return 600;
  return 900; // 15 minutes
}

/** Get cached dashboard response if still fresh, or null */
export async function getCachedResponse(cacheKey: string): Promise<unknown | null> {
  const sb = createServerClient();
  const ttl = getCacheTtl(cacheKey);

  const { data, error } = await sb
    .from("dashboard_cache")
    .select("response, cached_at")
    .eq("cache_key", cacheKey)
    .single();

  if (error || !data) return null;

  const cachedAt = new Date(data.cached_at).getTime();
  const age = (Date.now() - cachedAt) / 1000;
  if (age > ttl) return null; // stale

  return data.response;
}

/** Store dashboard response in cache */
export async function setCachedResponse(cacheKey: string, response: unknown): Promise<void> {
  const sb = createServerClient();
  await sb
    .from("dashboard_cache")
    .upsert(
      { cache_key: cacheKey, response, cached_at: new Date().toISOString() },
      { onConflict: "cache_key" }
    );
}
