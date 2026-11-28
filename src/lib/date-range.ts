const pad = (v: number) => String(v).padStart(2, "0");

export function toIso(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function buildRange(days: number): { since: string; until: string } {
  const until = new Date();
  const since = new Date();
  since.setDate(since.getDate() - (days - 1));
  return { since: toIso(since), until: toIso(until) };
}

export function buildYesterday(): { since: string; until: string } {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const iso = toIso(d);
  return { since: iso, until: iso };
}

export function buildCustomRange(
  start: string,
  end: string
): { since: string; until: string } {
  const today = toIso(new Date());
  const from = start || end || today;
  const to = end || start || today;
  return from <= to ? { since: from, until: to } : { since: to, until: from };
}

export type RangePreset = {
  days: number;
  label: string;
};

export const RANGES: RangePreset[] = [
  { days: 1, label: "Heute" },
  { days: -1, label: "Gestern" },
  { days: 3, label: "3 Tage" },
  { days: 7, label: "7 Tage" },
  { days: 30, label: "30 Tage" },
  { days: 90, label: "90 Tage" },
];
