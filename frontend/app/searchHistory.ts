export const AVAILABLE_CATEGORIES = [
  "cs.AI",
  "cs.CL",
  "cs.CV",
  "cs.LG",
  "cs.RO",
  "stat.ML",
];

export const CURRENT_YEAR = new Date().getFullYear();
export const MIN_YEAR = 2015;

export const LIMITS = [5, 10, 15, 20, 25];
const key = "scholytics.recentSearches";

export function searchParams(query: string, year: number, categories: string[], limit: number) {
  const params = new URLSearchParams({ q: query });
  if (year > MIN_YEAR) params.set("since", String(year));
  if (categories.length) params.set("categories", [...categories].sort().join(","));
  if (limit !== 10) params.set("limit", String(limit));
  return params.toString();
}

export function parseSearch(value: string) {
  const params = new URLSearchParams(value);
  const query = params.get("q")?.trim().slice(0, 400);
  if (!query) return null;
  const since = Number(params.get("since"));
  const year = Number.isInteger(since) && since > MIN_YEAR && since <= CURRENT_YEAR ? since : MIN_YEAR;
  const limit = Number(params.get("limit"));
  const cats = params.get("categories")?.split(",") ?? [];
  const categories = AVAILABLE_CATEGORIES.filter(cat => cats.includes(cat));
  return { query, year, categories, limit: LIMITS.includes(limit) ? limit : 10 };
}

export function loadRecent(): string[] {
  try {
    const values = JSON.parse(localStorage.getItem(key) || "[]");
    if (Array.isArray(values)) {
      return values.filter(v => typeof v === "string" && parseSearch(v)).slice(0, 5);
    }
  } catch {}
  return [];
}

export function saveRecent(params?: string) {
  const recent = params ? [params, ...loadRecent().filter(item => item !== params)].slice(0, 5) : [];
  try {
    if (params) localStorage.setItem(key, JSON.stringify(recent));
    else localStorage.removeItem(key);
  } catch { /* History is optional. */ }
  return recent;
}
