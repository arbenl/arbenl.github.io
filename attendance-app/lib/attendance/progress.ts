import { searchKey } from "./profile-keys";
import { CURRENT_COURSE_DATES } from "./current-course";
import type { WeeklySubmission } from "./submissions";
export interface ActivityReport {
  viewerIsStaff?: boolean;
  excused?: { rosterId:string; sessionId:string }[];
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
    hasEvidence?: boolean;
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
  const upcoming = CURRENT_COURSE_DATES.find(w=>w.date>=today)?.week;
  const sessions = new Map(report.sessions.map((s) => [s.id, s]));
  const visible = report.viewerIsStaff === false || report.viewerRosterId
    ? report.students.filter(s=>s.rosterId===report.viewerRosterId)
    : report.students;
  return visible.map((student) => {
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
    // A student can submit the upcoming assignment before the scheduled class.
    const submittedEarly = upcoming && !weeks.includes(upcoming) &&
      student.rosterId === report.viewerRosterId && student.githubId &&
      submissions?.some(s=>s.githubId === student.githubId && s.week === upcoming);
    const visibleWeeks = submittedEarly ? [...weeks, upcoming] : weeks;
    const work = visibleWeeks.map((week) => {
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
      possibleDuplicate: visible.some(other=>other.rosterId!==student.rosterId && searchKey(other.fullName)===searchKey(student.fullName)),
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
        submissions === null || !student.githubId || !visibleWeeks.length
          ? null
          : Math.round((submitted / visibleWeeks.length) * 100),
      submitted,
      tests: tests?.filter((t) => t.rosterId === student.rosterId) ?? null,
      attendance: report.sessions.map(s=>{
        const present = attended.some(p=>p.sessionId===s.id);
        const other = s.groupName!==student.groupName && s.groupName!=="G1+G2";
        const excused = report.excused?.some(p=>p.rosterId===student.rosterId && p.sessionId===s.id);
        const covered = attended.some(p=>{
          const slot=sessions.get(p.sessionId);
          return slot?.week===s.week && slot.kind===s.kind && slot.groupName!==s.groupName;
        });
        const label = present ? "Prani" : other ? "Grupi tjetër · nuk llogaritet" :
          covered ? "Prani në grupin tjetër" : excused ? "E arsyetuar" :
          s.state==="open" ? "Në pritje" : s.hasEvidence===false ? "Pa evidencë" : "Pa konfirmim";
        return {...s,present,label};
      }),
    };
  });
}
export type ProgressCard = ReturnType<typeof progressCards>[number];
