/* ── Sales Report Parser ────────────────────────────── */

export interface SalesBreakdownItem {
  count: number;
  revenue: number;
}

export interface SalesReport {
  date: string; // YYYY-MM-DD
  rawText: string;
  parsedAt: string; // ISO timestamp
  callPerformance: {
    scheduledCalls: number;
    attendedCalls: number;
    noShows: number;
    canceledRescheduled: number;
    showUpRate: number;
  };
  salesPerformance: {
    sameDayCloses: number;
    followUpCloses: number;
    sameDayCloseRate: number;
  };
  totalRevenue: number; // in USD
  breakdown: {
    platinum: SalesBreakdownItem;
    goldNew: SalesBreakdownItem;
    goldUpgrade: SalesBreakdownItem;
    renewals: SalesBreakdownItem;
  };
}

function parseNumber(str: string): number {
  // Remove currency symbols, whitespace
  let cleaned = str.replace(/[$€\s]/g, "");
  // Dot as thousands separator: "7.500" → "7500" (3 digits after dot)
  cleaned = cleaned.replace(/\.(\d{3})(?!\d)/g, "$1");
  // Comma as thousands separator: "4,000" → "4000"
  cleaned = cleaned.replace(/,(\d{3})(?!\d)/g, "$1");
  return Number(cleaned) || 0;
}

function parsePercent(str: string): number {
  return parseFloat(str.replace("%", "")) || 0;
}

function parseDateFromHeader(dateStr: string): string {
  const months: Record<string, string> = {
    january: "01",
    february: "02",
    march: "03",
    april: "04",
    may: "05",
    june: "06",
    july: "07",
    august: "08",
    september: "09",
    october: "10",
    november: "11",
    december: "12",
  };
  const match = dateStr.trim().match(/(\w+)\s+(\d{1,2}),?\s+(\d{4})/);
  if (!match) return "";
  const [, month, day, year] = match;
  const mm = months[month.toLowerCase()];
  if (!mm) return "";
  return `${year}-${mm}-${day.padStart(2, "0")}`;
}

function parseBreakdownLine(line: string): SalesBreakdownItem {
  // "Platinum: 2x – $4,000" or "Gold (Upgrade): 1x - 3500€" or "1x – 4.000€"
  const match = line.match(
    /:\s*(\d+)\s*x?\s*[–\-—]\s*[$€]?([\d.,]+)\s*€?/i
  );
  if (match) {
    return { count: parseInt(match[1]), revenue: parseNumber(match[2]) };
  }
  // Just a number (like "0")
  const simpleMatch = line.match(/:\s*(\d+)\s*$/);
  if (simpleMatch) {
    return { count: parseInt(simpleMatch[1]), revenue: 0 };
  }
  return { count: 0, revenue: 0 };
}

export function parseSalesReport(text: string): SalesReport | null {
  if (!text.trim()) return null;

  // Date from header
  const dateMatch = text.match(/DAILY\s+SALES\s+REPORT\s*\|\s*(.+)/i);
  const date = dateMatch ? parseDateFromHeader(dateMatch[1]) : "";
  if (!date) return null;

  // Helper: extract value after a label
  const getVal = (label: string): string => {
    const re = new RegExp(label + "\\s*:\\s*(.+)", "i");
    const m = text.match(re);
    return m ? m[1].trim() : "";
  };

  // Call Performance
  const scheduledCalls = parseNumber(getVal("Scheduled Calls"));
  const attendedCalls = parseNumber(getVal("Attended Calls"));
  const noShows = parseNumber(getVal("No-Shows"));
  const canceledRescheduled = parseNumber(
    getVal("Canceled\\s*/\\s*Rescheduled")
  );
  const showUpRate = parsePercent(getVal("Show-up Rate"));

  // Sales Performance
  const sameDayCloses = parseNumber(getVal("Same-Day Closes"));
  const followUpCloses = parseNumber(getVal("Follow-up Closes"));
  const sameDayCloseRate = parsePercent(getVal("Same-Day Close Rate"));

  // Revenue
  const totalRevenue = parseNumber(getVal("Total Revenue"));

  // Breakdown
  const lines = text.split("\n");
  let platinum: SalesBreakdownItem = { count: 0, revenue: 0 };
  let goldNew: SalesBreakdownItem = { count: 0, revenue: 0 };
  let goldUpgrade: SalesBreakdownItem = { count: 0, revenue: 0 };
  let renewals: SalesBreakdownItem = { count: 0, revenue: 0 };

  for (const line of lines) {
    const trimmed = line.trim();
    if (/^Platinum\s*:/i.test(trimmed)) platinum = parseBreakdownLine(trimmed);
    else if (/^Gold\s*\(New/i.test(trimmed))
      goldNew = parseBreakdownLine(trimmed);
    else if (/^Gold\s*\(Upgrade/i.test(trimmed))
      goldUpgrade = parseBreakdownLine(trimmed);
    else if (/^Renewals/i.test(trimmed))
      renewals = parseBreakdownLine(trimmed);
  }

  return {
    date,
    rawText: text.trim(),
    parsedAt: new Date().toISOString(),
    callPerformance: {
      scheduledCalls,
      attendedCalls,
      noShows,
      canceledRescheduled,
      showUpRate,
    },
    salesPerformance: {
      sameDayCloses,
      followUpCloses,
      sameDayCloseRate,
    },
    totalRevenue,
    breakdown: { platinum, goldNew, goldUpgrade, renewals },
  };
}

/** Aggregate multiple reports for a date range */
export function aggregateSalesReports(reports: SalesReport[]): {
  totalScheduled: number;
  totalAttended: number;
  totalNoShows: number;
  avgShowUpRate: number;
  totalCloses: number;
  avgCloseRate: number;
  totalRevenue: number;
  reportCount: number;
} {
  if (reports.length === 0)
    return {
      totalScheduled: 0,
      totalAttended: 0,
      totalNoShows: 0,
      avgShowUpRate: 0,
      totalCloses: 0,
      avgCloseRate: 0,
      totalRevenue: 0,
      reportCount: 0,
    };

  const totalScheduled = reports.reduce(
    (s, r) => s + r.callPerformance.scheduledCalls,
    0
  );
  const totalAttended = reports.reduce(
    (s, r) => s + r.callPerformance.attendedCalls,
    0
  );
  const totalNoShows = reports.reduce(
    (s, r) => s + r.callPerformance.noShows,
    0
  );
  const totalCloses = reports.reduce(
    (s, r) => s + r.salesPerformance.sameDayCloses + r.salesPerformance.followUpCloses,
    0
  );
  const totalRevenue = reports.reduce((s, r) => s + r.totalRevenue, 0);
  const avgShowUpRate =
    totalScheduled > 0 ? (totalAttended / totalScheduled) * 100 : 0;
  const avgCloseRate =
    totalAttended > 0 ? (totalCloses / totalAttended) * 100 : 0;

  return {
    totalScheduled,
    totalAttended,
    totalNoShows,
    avgShowUpRate,
    avgCloseRate,
    totalCloses,
    totalRevenue,
    reportCount: reports.length,
  };
}
