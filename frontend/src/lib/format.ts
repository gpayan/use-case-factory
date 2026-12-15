const eur0 = new Intl.NumberFormat("en-GB", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const eur2 = new Intl.NumberFormat("en-GB", { style: "currency", currency: "EUR", maximumFractionDigits: 2 });
const eurCompact = new Intl.NumberFormat("en-GB", {
  style: "currency",
  currency: "EUR",
  notation: "compact",
  maximumFractionDigits: 1,
});
const num = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 });
const num1 = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 1 });
const numCompact = new Intl.NumberFormat("en-GB", { notation: "compact", maximumFractionDigits: 1 });

/** €1,250 — whole euros, used in tables. */
export const euro = (v: number | null | undefined) => (v == null ? "—" : eur0.format(v));
/** €12.50 — for small amounts such as token cost. */
export const euroExact = (v: number | null | undefined) =>
  v == null ? "—" : Math.abs(v) < 100 ? eur2.format(v) : eur0.format(v);
/** €130.9K — for headline figures. */
export const euroCompact = (v: number) => (Math.abs(v) < 10_000 ? eur0.format(v) : eurCompact.format(v));
export const int = (v: number | null | undefined) => (v == null ? "—" : num.format(v));
export const compact = (v: number) => (Math.abs(v) < 10_000 ? num.format(v) : numCompact.format(v));
export const hours = (v: number | null | undefined) =>
  v == null ? "—" : `${v < 10 ? num1.format(v) : num.format(v)} h`;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2027-01" -> "Jan 2027" */
export function monthLabel(month: string | null | undefined, short = false): string {
  if (!month) return "—";
  const [y, m] = month.split("-").map(Number);
  return short ? `${MONTHS[m - 1]} ${String(y).slice(2)}` : `${MONTHS[m - 1]} ${y}`;
}

export function currentMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const idx = y * 12 + (m - 1) + delta;
  return `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, "0")}`;
}

/** Accepts "2026-12-15" or an ISO timestamp (API timestamps are UTC without a zone). */
export function parseDate(value: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split("-").map(Number);
    return new Date(y, m - 1, d);
  }
  return new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(value) ? value : value + "Z");
}

/** "15 Dec 2026" */
export function dateLabel(value: string | null | undefined, withYear = true): string {
  if (!value) return "—";
  const d = parseDate(value);
  const base = `${String(d.getDate()).padStart(2, "0")} ${MONTHS[d.getMonth()]}`;
  return withYear ? `${base} ${d.getFullYear()}` : base;
}

/** Whole days from today to the date (negative = in the past). */
export function daysFromToday(value: string): number {
  const d = parseDate(value);
  const today = new Date();
  const a = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const b = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((a - b) / 86_400_000);
}

export function relativeDay(value: string): string {
  const n = daysFromToday(value);
  if (n === 0) return "today";
  if (n === 1) return "tomorrow";
  if (n === -1) return "yesterday";
  return n > 0 ? `in ${n} days` : `${-n} days ago`;
}

export function initials(name: string): string {
  const parts = name.trim().split(/[\s.@]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?";
}

export function plural(n: number, one: string, many = one + "s"): string {
  return `${num.format(n)} ${n === 1 ? one : many}`;
}

export function isGoogleDoc(url: string): boolean {
  try {
    return new URL(url).hostname.endsWith("docs.google.com");
  } catch {
    return false;
  }
}
