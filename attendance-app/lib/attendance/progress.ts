import { CURRENT_COURSE_DATES } from "./current-course";
import type { WeeklySubmission } from "./submissions";
export interface ActivityReport {
  viewerRosterId?: string | null;
  students: {
    rosterId: string;
    fullName: string;
    groupName: string;
    githubId: string | null;
    loginGithubId?: string | null;
    login?: string | null;
    submissionGithubIds?: string[];
    submissionLogins?: string[];
  }[];
  sessions: {
    id: string;
    week: number;
    kind: string;
    title: string;
    state: string;
    groupName: string;
  }[];
  present: { rosterId: string; sessionId: string }[];
}
export interface TestResult {
  rosterId: string;
  week: number;
  score: number;
  maxScore: number;
}
export function progressCards(
  report: ActivityReport,
  submissions: WeeklySubmission[] | null,
  tests: TestResult[] | null,
  now = new Date(),
) {
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Berlin",
  }).format(now);
  const weeks = CURRENT_COURSE_DATES.filter((w) => w.date <= today).map(
    (w) => w.week,
  );
  const sessions = new Map(report.sessions.map((s) => [s.id, s]));
  return report.students.map((student) => {
    const attended = report.present.filter(
      (p) => p.rosterId === student.rosterId && sessions.has(p.sessionId),
    );
    const lecture = new Set(
      attended
        .filter((p) => sessions.get(p.sessionId)?.kind === "lecture")
        .map((p) => p.sessionId),
    ).size;
    const lab = new Set(
      attended
        .filter((p) => sessions.get(p.sessionId)?.kind === "lab")
        .map((p) => p.sessionId),
    ).size;
    const submissionAccess = !student.githubId
      ? "unlinked"
      : submissions === null
        ? "unavailable"
        : "available";
    const work = weeks.map((week) => {
      const submission = submissionAccess === "available"
        ? submissions?.find((item) => item.githubId === student.githubId && item.week === week)
        : undefined;
      return {
        week,
        submission: submission ? { url: submission.url } : null,
        known: submissionAccess === "available",
        repositoryUrl: student.rosterId === report.viewerRosterId
          ? submission?.repositoryUrl ?? null
          : null,
      };
    });
    const submitted = work.filter((w) => w.submission).length;
    return {
      id: student.rosterId,
      name: student.fullName,
      possibleDuplicate: report.students.some(
        (s) =>
          s.rosterId !== student.rosterId &&
          s.fullName
            .normalize("NFD")
            .replace(/\p{Diacritic}/gu, "")
            .toLowerCase()
            .trim() ===
            student.fullName
              .normalize("NFD")
              .replace(/\p{Diacritic}/gu, "")
              .toLowerCase()
              .trim(),
      ),
      githubLogin: student.login ?? null,
      submissionLogins: student.submissionLogins ?? [],
      group: student.groupName,
      linked:
        student.loginGithubId === undefined
          ? !!student.githubId
          : !!student.loginGithubId,
      lecture,
      lab,
      total: lecture + lab,
      work,
      submissionAccess,
      percentage:
        submissions === null || !student.githubId || !weeks.length
          ? null
          : Math.round((submitted / weeks.length) * 100),
      submitted,
      tests: tests?.filter((t) => t.rosterId === student.rosterId) ?? null,
      attendance: report.sessions
        .filter(
          (s) =>
            s.groupName === student.groupName ||
            (s.kind === "lecture" && s.groupName === "G1+G2") ||
            attended.some((p) => p.sessionId === s.id),
        )
        .map((s) => ({
          ...s,
          present: attended.some((p) => p.sessionId === s.id),
        })),
    };
  });
}
export type ProgressCard = ReturnType<typeof progressCards>[number];
