import { indexKey } from "./profile-keys";
import type { AttendanceSummary } from "./gradebook-attendance";
export const gradedWeeks = [2, 3, 4, 5, 6, 8, 9, 10, 12, 14];
export const limits = [10, 10, 10, 40];
export const editLimits = [...limits, 30];
export const categories = [
  "Kolokviumi I",
  "Kolokviumi II",
  "Vijueshmëria",
  "Prezantimi i projektit",
];
export type Values = (number | null)[];
export interface Profile {
  id: string;
  name: string;
  group: string;
  index: string;
  attendance?: AttendanceSummary;
  login: string | null;
  accounts: string[];
  tests: Values;
  manual: Values;
  version: number;
}
export type Work = { author: string; week: number; issue: number };
export function gradebook(profiles: Profile[], work: Work[] | null) {
  const counts = new Map<string, number>();
  for (const p of profiles) {
    const key = indexKey(p.index);
    if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const owners = new Map<string, string | null>();
  for (const p of profiles)
    for (const a of new Set(p.accounts))
      owners.set(a, owners.has(a) ? null : p.id);
  const weeks = new Map<string, Record<number, number>>();
  const unmatched = new Set<string>();
  for (const w of work ?? []) {
    const id = owners.get(w.author);
    if (!id) {
      unmatched.add(w.author);
      continue;
    }
    const row = weeks.get(id) ?? {};
    row[w.week] = Math.max(row[w.week] ?? 0, w.issue);
    weeks.set(id, row);
  }
  const rows = profiles.map((p) => {
    const issues = weeks.get(p.id) ?? {};
    const verified =
      p.accounts.length > 0 && p.accounts.every((a) => owners.get(a) === p.id);
    const githubLab =
      work && verified ? gradedWeeks.filter((w) => issues[w]).length * 3 : null;
    const lab = p.manual[4] ?? githubLab;
    const automatic = [
      p.tests[0] ?? null,
      p.tests[1] ?? null,
      p.attendance?.suggested ?? null,
      null,
    ];
    const points = limits.map((_, i) => p.manual[i] ?? automatic[i]);
    const total =
      [lab, ...points].reduce<number>(
        (a, b) => a + Math.round((b ?? 0) * 100),
        0,
      ) / 100;
    const partial = lab === null || points.includes(null);
    return {
      ...p,
      similarIndex: (counts.get(indexKey(p.index)) ?? 0) > 1,
      verified,
      issues,
      lab,
      githubLab,
      points,
      total: lab === null && points.every((v) => v === null) ? null : total,
      partial,
    };
  });
  return { rows, unmatched: unmatched.size };
}
