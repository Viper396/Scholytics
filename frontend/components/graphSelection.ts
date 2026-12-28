const key = "scholytics.selectedForGraph";
export const GRAPH_LIMIT = 25;

export function loadGraphSelection(): string[] {
  try {
    const values: unknown = JSON.parse(localStorage.getItem(key) || "[]");
    if (!Array.isArray(values)) return [];
    const ids = values.filter(id => typeof id === "string" && id.trim()).map(id => id.trim());
    return Array.from(new Set<string>(ids)).slice(0, GRAPH_LIMIT);
  } catch {
    return [];
  }
}

export function saveGraphSelection(ids: string[]) {
  try {
    localStorage.setItem(key, JSON.stringify(ids));
  } catch { /* Private browsing may disable storage. */ }
}
