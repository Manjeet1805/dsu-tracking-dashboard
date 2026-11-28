const TYPEFORM_BASE = "https://api.typeform.com";

interface TypeformField {
  id: string;
  ref: string;
  title: string;
  type: string;
}

interface TypeformAnswer {
  field?: { ref?: string; id?: string };
  choice?: { label?: string };
  choices?: { labels?: string[] };
  text?: string;
  number?: number;
}

interface TypeformResponse {
  response_id?: string;
  token?: string;
  submitted_at?: string;
  landed_at?: string;
  answers?: TypeformAnswer[];
}

export interface TypeformRow {
  id: string;
  date: string;
  email: string;
  budget: string;
  qualified: boolean;
}

function answerText(answer: TypeformAnswer | null | undefined): string {
  if (!answer) return "";
  if (answer.choice?.label) return answer.choice.label;
  if (answer.choices?.labels?.length) return answer.choices.labels.join(", ");
  if (typeof answer.text === "string") return answer.text;
  if (answer.number != null) return String(answer.number);
  return "";
}

function parseAmounts(text: string): number[] {
  const matches = text.match(/[\d.,]+/g) ?? [];
  return matches
    .map((m) => parseFloat(m.replace(/\./g, "").replace(",", ".")))
    .filter((n) => !isNaN(n));
}

function isQualified(label: string, threshold: number): boolean {
  const text = label.toLowerCase();
  const amounts = parseAmounts(text);
  if (!amounts.length) return false;
  const lower = Math.min(...amounts);
  const upper = Math.max(...amounts);
  if (/(unter|below|less than|kleiner|bis)/.test(text)) return upper > threshold;
  if (/(über|ueber|above|more than|mehr als|\bab\b)/.test(text))
    return lower >= threshold;
  return upper >= threshold;
}

function pickBudgetField(
  fields: TypeformField[]
): TypeformField | undefined {
  return fields.find((f) =>
    /budget|invest|ausgab|kosten|preis|price/i.test(f.title ?? "")
  );
}

async function getJson(url: string, token: string) {
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(`API ${res.status}`);
  return res.json();
}

export async function loadTypeform(
  since: string,
  until: string,
  threshold: number
): Promise<{ rows: TypeformRow[]; error: string | null; budgetField: string | null }> {
  const token = process.env.TYPEFORM_TOKEN;
  const formId = process.env.TYPEFORM_FORM_ID;
  if (!token || !formId) return { rows: [], error: "Typeform nicht konfiguriert", budgetField: null };

  try {
    const form = await getJson(`${TYPEFORM_BASE}/forms/${formId}`, token);
    const fields: TypeformField[] = form.fields ?? [];
    const budgetField = pickBudgetField(fields);
    const emailField = fields.find((f) => /e-?mail/i.test(f.title ?? ""));

    const params = new URLSearchParams({
      page_size: "1000",
      since: `${since}T00:00:00Z`,
      until: `${until}T23:59:59Z`,
    });
    const base = `${TYPEFORM_BASE}/forms/${formId}/responses?${params}`;

    const raw: TypeformResponse[] = [];
    let url: string | null = base;
    for (let page = 0; page < 5 && url; page++) {
      const payload = await getJson(url, token);
      const items: TypeformResponse[] = payload.items ?? [];
      raw.push(...items);
      const last = items[items.length - 1];
      const hasMore =
        items.length > 0 && raw.length < (payload.total_items ?? raw.length);
      url =
        hasMore && last?.token ? `${base}&after=${last.token}` : null;
    }

    const rows: TypeformRow[] = raw.map((response) => {
      const answers: TypeformAnswer[] = response.answers ?? [];
      const budgetAnswer = budgetField
        ? answers.find(
            (a) =>
              a.field?.ref === budgetField.ref || a.field?.id === budgetField.id
          ) ?? null
        : null;
      const emailAnswer = emailField
        ? answers.find(
            (a) =>
              a.field?.ref === emailField.ref || a.field?.id === emailField.id
          ) ?? null
        : null;
      const budget = answerText(budgetAnswer);
      return {
        id: response.response_id ?? response.token ?? "",
        date: (response.submitted_at ?? response.landed_at ?? "").slice(0, 10),
        email: answerText(emailAnswer) || "",
        budget,
        qualified: isQualified(budget, threshold),
      };
    });

    // Typeform liefert trotz since/until alle Antworten — client-seitig filtern
    const inRange = rows.filter((r) => r.date >= since && r.date <= until);
    inRange.sort((a, b) => (a.date < b.date ? 1 : -1));

    return { rows: inRange, error: null, budgetField: budgetField?.title ?? null };
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Typeform nicht erreichbar";
    return { rows: [], error: msg, budgetField: null };
  }
}
