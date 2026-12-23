import { gradebook, gradedWeeks, type Values, type Work } from "./gradebook";
import {
  summarizeAttendance,
  type SessionEvidence,
} from "./gradebook-attendance";
import type { ProgressCard, ActivityReport } from "./progress";
import schedule from "./course-schedule.json";
import { getCourseMoment } from "./course-lifecycle.mjs";

export function studentDashboard(
  card: ProgressCard,
  student: ActivityReport["students"][number],
  verified: Work[] | null,
  manual: Values | null,
  now = new Date(),
) {
  if (student.rosterId !== card.id) throw Error("membership");
  const evidence: SessionEvidence[] = [];
  for (const s of card.attendance) {
    if (s.state !== "closed" || (s.kind !== "lecture" && s.kind !== "lab"))
      continue;
    const slot = {
      kind: s.kind as "lecture" | "lab",
      week: s.week,
      group: s.groupName,
    };
    // An anonymous confirmation establishes a held session without exposing classmates.
    if (s.hasEvidence)
      evidence.push({ ...slot, rosterId: null, status: "present" });
    evidence.push({
      ...slot,
      rosterId: card.id,
      status: s.present
        ? "present"
        : s.label === "E arsyetuar"
          ? "excused"
          : null,
    });
  }
  const attendance = summarizeAttendance(evidence, card.id, card.group);
  const tests = [7, 12].map((w) => {
    const published = card.tests?.filter((t) => t.week === w);
    return published?.length === 1 ? published[0].score : null;
  });
  const accounts = student.githubId
    ? [student.githubId, ...(student.submissionGithubIds ?? [])]
    : [];
  const [row] = gradebook(
    [
      {
        id: card.id,
        name: card.name,
        group: card.group,
        index: "",
        login: null,
        accounts,
        attendance,
        tests,
        manual: manual ?? [],
        version: 0,
      },
    ],
    verified,
  ).rows;
  const { nextWeek } = getCourseMoment(schedule, now);
  const work = card.work
    .map((w) => ({
      ...w,
      title: schedule.weeks[w.week - 1].title,
      graded: gradedWeeks.includes(w.week),
      credited: row.githubLab === null ? null : !!row.issues[w.week],
    }))
    .reverse();
  const focus = nextWeek ?? null;
  // Do not present automatic values as final if the manual entries could not be read.
  return {
    name: card.name,
    group: card.group,
    linked: card.linked,
    access: card.submissionAccess,
    work,
    attendance,
    focus,
    upcoming: schedule.weeks.filter(w => !work.some(item => item.week === w.week))
      .map(w => ({week:w.week, date:w.date, title:w.title, url:w.weekUrl})),
    active: card.attendance
      .filter(
        (s) =>
          s.state === "open" &&
          (s.present || s.groupName === card.group || s.groupName === "G1+G2"),
      )
      .map((s) => ({ week: s.week, kind: s.kind, label: s.label })),
    marks: [row.lab, ...(manual ? row.points : [null, null, null, null])],
    manual: manual?.map((v) => v !== null) ?? null,
    total: manual ? row.total : row.lab,
    partial: row.partial || !manual,
    testsAvailable: card.tests !== null,
    creditedWeeks:
      row.githubLab === null ? null : gradedWeeks.filter((w) => row.issues[w]),
  };
}
export type Dashboard = ReturnType<typeof studentDashboard>;
