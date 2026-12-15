export type SessionEvidence = {
  week: number;
  kind: "lecture" | "lab";
  group: string;
  rosterId: string | null;
  status: "present" | "excused" | null;
};

// One opportunity per week and kind, even when a student attends both groups.
export function summarizeAttendance(
  records: SessionEvidence[],
  id: string,
  group: string,
) {
  const slots = new Map<
    string,
    {
      week: number;
      kind: SessionEvidence["kind"];
      held: boolean;
      present: boolean;
      excused: boolean;
    }
  >();
  const active = new Set(
    records
      .filter((r) => r.status === "present")
      .map((r) => [r.week, r.kind, r.group].join(":")),
  );
  let confirmations = 0;
  for (const r of records) {
    const own = r.rosterId === id;
    const scheduled = r.group === group || r.group === "G1+G2";
    if (!scheduled && !own) continue;
    const key = r.week + ":" + r.kind;
    const slot = slots.get(key) ?? {
      week: r.week,
      kind: r.kind,
      held: false,
      present: false,
      excused: false,
    };
    if (scheduled && active.has(key + ":" + r.group)) slot.held = true;
    if (own && r.status === "present") {
      slot.present = true;
      confirmations++;
    }
    if (own && r.status === "excused" && scheduled) slot.excused = true;
    slots.set(key, slot);
  }
  const entries = [...slots.values()].sort(
    (a, b) => a.week - b.week || a.kind.localeCompare(b.kind),
  );
  const counted = entries.filter((s) => s.present || (s.held && !s.excused));
  const count = (kind: SessionEvidence["kind"]) => {
    const sessions = counted.filter((s) => s.kind === kind);
    return {
      present: sessions.filter((s) => s.present).length,
      held: sessions.length,
    };
  };
  const lecture = count("lecture"),
    lab = count("lab");
  const present = lecture.present + lab.present;
  const held = lecture.held + lab.held;
  return {
    confirmations,
    entries,
    lecture,
    lab,
    present,
    held,
    suggested: held ? Math.round((1000 * present) / held) / 100 : null,
  };
}
export type AttendanceSummary = ReturnType<typeof summarizeAttendance>;
