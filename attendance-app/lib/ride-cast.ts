import { searchKey } from "./attendance/profile-keys";
import type { Group } from "./ride";
type Row = { name: string; group: string; total: number | null };
export function cast(rows: Row[]) {
  const seen = new Set<string>();
  const chosen: { name: string; group: Group }[] = [];
  for (const r of [...rows].sort(
    (a, b) =>
      (b.total ?? -1) - (a.total ?? -1) || a.name.localeCompare(b.name, "sq"),
  )) {
    if ((r.group !== "G1" && r.group !== "G2") || r.total === null) continue;
    const key = searchKey(r.name);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    chosen.push({ name: r.name, group: r.group });
    if (chosen.length === 40) break;
  }
  // Keep score order off the projector. Roles follow a fixed alphabetical permutation.
  chosen.sort((a, b) => a.name.localeCompare(b.name, "sq"));
  if (chosen.length !== 40) return [];
  return chosen.map((_, i) => chosen[(i * 13) % chosen.length]);
}
