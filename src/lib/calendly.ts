const CALENDLY_BASE = "https://api.calendly.com";

export interface CalendlyRow {
  date: string;
  name: string;
  utmCampaign: string;
  utmContent: string;
  utmTerm: string;
}

export interface CalendlyGroup {
  date: string;
  label: string;
  events: { time: string; name: string; email: string }[];
}

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function getJson(url: string, token: string, retries = 3) {
  for (let attempt = 0; attempt < retries; attempt++) {
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 429) {
      const wait = 2000 * Math.pow(2, attempt);
      await delay(wait);
      continue;
    }
    if (!res.ok) throw new Error(`Calendly API ${res.status}`);
    return res.json();
  }
  throw new Error("Calendly API 429 (Rate Limit nach mehreren Versuchen)");
}

/** Fuehrt async-Funktionen in Batches aus (z.B. 5 gleichzeitig, dann kurze Pause) */
async function batchProcess<T, R>(
  items: T[],
  fn: (item: T) => Promise<R>,
  batchSize = 5,
  delayMs = 500
): Promise<R[]> {
  const results: R[] = [];
  for (let i = 0; i < items.length; i += batchSize) {
    const batch = items.slice(i, i + batchSize);
    const batchResults = await Promise.all(batch.map(fn));
    results.push(...batchResults);
    // Pause nur zwischen Batches, nicht nach dem letzten
    if (i + batchSize < items.length) {
      await delay(delayMs);
    }
  }
  return results;
}

function berlinDay(iso: string): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(
    new Date(iso)
  );
}

function berlinTime(iso: string): string {
  return new Intl.DateTimeFormat("de-DE", {
    timeZone: "Europe/Berlin",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

let cachedUserUri: string | null = null;

async function getUserUri(token: string): Promise<string> {
  if (cachedUserUri) return cachedUserUri;

  const res = await fetch(`${CALENDLY_BASE}/users/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (res.status === 429) {
    await new Promise((r) => setTimeout(r, 2000));
    const retry = await fetch(`${CALENDLY_BASE}/users/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!retry.ok) throw new Error(`Calendly Rate Limit (retry fehlgeschlagen: ${retry.status})`);
    const data = await retry.json();
    cachedUserUri = data.resource?.uri ?? null;
    if (!cachedUserUri) throw new Error("Calendly User URI nicht in Antwort");
    return cachedUserUri;
  }

  if (!res.ok) throw new Error(`Calendly API ${res.status}`);
  const me = await res.json();
  cachedUserUri = me.resource?.uri ?? null;
  if (!cachedUserUri) throw new Error("Calendly User URI nicht in Antwort");
  return cachedUserUri;
}

export async function loadCalendly(
  since: string,
  until: string
): Promise<{ rows: CalendlyRow[]; error: string | null }> {
  const token = process.env.CALENDLY_TOKEN;
  if (!token) return { rows: [], error: "Calendly nicht konfiguriert" };

  try {
    const userUri = await getUserUri(token);

    const params = new URLSearchParams({
      user: userUri,
      min_start_time: `${since}T00:00:00Z`,
      count: "100",
      sort: "start_time:asc",
    });
    const base = `${CALENDLY_BASE}/scheduled_events?${params}`;

    const events: Array<{
      uri?: string;
      status?: string;
      start_time?: string;
      created_at?: string;
      name?: string;
    }> = [];
    let url: string | null = base;
    for (let page = 0; page < 10 && url; page++) {
      const payload = await getJson(url, token);
      events.push(...(payload.collection ?? []));
      url = payload.pagination?.next_page ?? null;
    }

    const filtered = events.filter((e) => {
      if (e.status === "canceled") return false;
      const createdDay = berlinDay(e.created_at ?? e.start_time ?? "");
      return createdDay >= since && createdDay <= until;
    });

    // UTM-Tracking aus Invitees laden — in 5er-Batches mit 500ms Pause
    const rows = await batchProcess(
      filtered,
      async (e) => {
        let utmCampaign = "";
        let utmContent = "";
        let utmTerm = "";
        try {
          const eventUuid = e.uri?.split("/").pop();
          if (eventUuid) {
            const inv = await getJson(
              `${CALENDLY_BASE}/scheduled_events/${eventUuid}/invitees?count=1`,
              token
            );
            const tracking = inv.collection?.[0]?.tracking ?? {};
            utmCampaign = tracking.utm_campaign ?? "";
            utmContent = tracking.utm_content ?? "";
            utmTerm = tracking.utm_term ?? "";
          }
        } catch {}
        return {
          date: berlinDay(e.created_at ?? e.start_time ?? ""),
          name: e.name ?? "Call",
          utmCampaign,
          utmContent,
          utmTerm,
        };
      },
      5,
      500
    );

    return { rows, error: null };
  } catch (error) {
    const msg =
      error instanceof Error ? error.message : "Calendly nicht erreichbar";
    return { rows: [], error: msg };
  }
}

export async function loadUpcomingCalendly(): Promise<{
  groups: CalendlyGroup[];
  total: number;
  error: string | null;
}> {
  const token = process.env.CALENDLY_TOKEN;
  if (!token)
    return { groups: [], total: 0, error: "Calendly nicht konfiguriert" };

  try {
    const userUri = await getUserUri(token);

    const params = new URLSearchParams({
      user: userUri,
      min_start_time: new Date().toISOString(),
      max_start_time: new Date(
        Date.now() + 60 * 86400000
      ).toISOString(),
      status: "active",
      count: "100",
    });
    const base = `${CALENDLY_BASE}/scheduled_events?${params}`;

    interface CalendlyEvent {
      uri?: string;
      start_time?: string;
      name?: string;
    }

    const events: CalendlyEvent[] = [];
    let url: string | null = base;
    for (let page = 0; page < 5 && url; page++) {
      const payload = await getJson(url, token);
      events.push(...(payload.collection ?? []));
      url = payload.pagination?.next_page ?? null;
    }

    // Invitees laden — in 5er-Batches mit 500ms Pause
    const withInvitees = await batchProcess(
      events,
      async (event) => {
        let email = "";
        try {
          const eventUuid = event.uri?.split("/").pop();
          if (eventUuid) {
            const inv = await getJson(
              `${CALENDLY_BASE}/scheduled_events/${eventUuid}/invitees?count=1`,
              token
            );
            email = inv.collection?.[0]?.email ?? "";
          }
        } catch {
          // Invitee-Daten sind optional
        }
        return {
          date: berlinDay(event.start_time ?? ""),
          time: berlinTime(event.start_time ?? ""),
          name: event.name ?? "Call",
          email,
        };
      },
      5,
      500
    );

    // Nach Datum gruppieren
    const grouped = new Map<string, CalendlyGroup>();
    for (const e of withInvitees) {
      if (!grouped.has(e.date)) {
        const d = new Date(e.date + "T12:00:00");
        const label = d.toLocaleDateString("de-DE", {
          weekday: "short",
          day: "numeric",
          month: "short",
        });
        grouped.set(e.date, { date: e.date, label, events: [] });
      }
      grouped.get(e.date)!.events.push({
        time: e.time,
        name: e.name,
        email: e.email,
      });
    }

    const groups = [...grouped.values()].sort((a, b) =>
      a.date.localeCompare(b.date)
    );

    return { groups, total: withInvitees.length, error: null };
  } catch (error) {
    const msg =
      error instanceof Error ? error.message : "Calendly nicht erreichbar";
    return { groups: [], total: 0, error: msg };
  }
}
