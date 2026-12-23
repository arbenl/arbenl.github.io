import { getCurrentSession } from "@/lib/auth/session";
import {
  attendanceService,
  AttendanceServiceError,
} from "@/lib/attendance/service";
import { readOwnMarks } from "@/lib/attendance/gradebook-server";
import { progressResults } from "@/lib/colloquium/service";
import { loadStudentWork } from "@/lib/attendance/submissions";
import { progressCards } from "@/lib/attendance/progress";
import { studentDashboard } from "@/lib/attendance/student-dashboard";
export const dynamic = "force-dynamic";
function reply(body: unknown, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store", Vary: "Cookie" },
  });
}
export async function GET() {
  try {
    const session = await getCurrentSession();
    if (!session?.user) return reply({}, 401);
    const report = await attendanceService.getCourseActivityReport(session);
    const viewer = report.students[0];
    if (
      report.viewerIsStaff ||
      report.students.length !== 1 ||
      !viewer ||
      viewer.rosterId !== report.viewerRosterId
    )
      return reply({}, 403);
    const [work, results, manual] = await Promise.all([
      viewer.githubId && !viewer.ambiguous
        ? loadStudentWork([viewer]).catch(() => null)
        : null,
      progressResults(session).catch(() => null),
      readOwnMarks(report),
    ]);
    const [card] = progressCards(report, work?.submissions ?? null, results);
    const { marks, total, partial } = studentDashboard(
      card,
      viewer,
      work?.verified ?? null,
      manual,
    );
    return reply({ marks, total, partial });
  } catch (e) {
    return reply({}, e instanceof AttendanceServiceError ? e.status : 503);
  }
}
