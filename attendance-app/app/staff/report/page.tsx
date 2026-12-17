import courseSchedule from "../../../lib/attendance/course-schedule.json";
import { getCourseMoment } from "../../../lib/attendance/course-lifecycle.mjs";
import { FacultyNav } from "../../../components/faculty-nav";
import Link from "next/link";

import { attendanceService } from "../../../lib/attendance/service";
import { CURRENT_COURSE } from "../../../lib/attendance/current-course";
import { AuthorizationError, getCurrentSession, requireStaff } from "../../../lib/auth/session";

export const dynamic = "force-dynamic";

const statusLabels: Record<string, string> = {
  present: "I pranishëm",
  absent: "Mungesë",
  excused: "E arsyetuar",
  rejected: "E refuzuar",
  pending: "Ora është e hapur",
};

export default async function AttendanceReportPage({ searchParams }: {
  searchParams: Promise<{ week?: string;group?:string;presence?:string }>;
}) {
  const session = await getCurrentSession();
  try {
    await requireStaff(session);
  } catch (error) {
    if (!(error instanceof AuthorizationError)) throw error;
    return (
      <main className="page-shell student-entry staff-entry" id="permbajtja-kryesore">
        <section className="status-card">
          <p className="eyebrow">Vetëm për profesorin</p>
          <h1>Raporti i vijueshmërisë</h1>
          <p>Hyr me llogarinë e autorizuar GitHub për të parë raportin.</p>
          <Link className="admin-link" href="/api/auth/signin?callbackUrl=/staff/report">Hyr me GitHub</Link>
        </section>
      </main>
    );
  }

  const report = await attendanceService.getWeeklyAttendanceReport(session);
  const {week:requestedWeek,group,presence}=await searchParams;
  const groups=[...new Set(report.rows.map(r=>r.studentGroup))].sort()
  const selectedGroup=group&&groups.includes(group)?group:""
  const selectedPresence=presence&&["Po","Jo","Në pritje"].includes(presence)?presence:""
  const filters=new URLSearchParams({group:selectedGroup,presence:selectedPresence})
  const focusWeek = getCourseMoment(courseSchedule).nextWeek?.week;
  const availableWeeks = [...new Set(report.rows.map((row) => row.weekNumber))].sort((a, b) => a - b);
  const parsedWeek = Number(requestedWeek);
  const selectedWeek = Number.isInteger(parsedWeek) && parsedWeek >= 1 && parsedWeek <= CURRENT_COURSE.weekCount
    ? parsedWeek
    : (focusWeek ?? availableWeeks.at(-1) ?? CURRENT_COURSE.weekCount);
  const weekRows = report.rows.filter((row) => row.weekNumber === selectedWeek && (!selectedGroup||row.studentGroup===selectedGroup)&&(!selectedPresence||row.present===selectedPresence));
  const sessionIds = [...new Set(weekRows.map((row) => row.sessionId))];
  const count = (value: string) => weekRows.filter((row) => row.present === value).length;

  return (
    <main className="admin-shell attendance-report" id="permbajtja-kryesore">
      <FacultyNav active="/staff/report"/>
      <header className="admin-page-header">
        <p className="eyebrow">Vetëm për profesorin · {report.semesterTitle}</p>
        <h1>Raporti i vijueshmërisë</h1>
        <p>Pa konfirmim, studenti shënohet “Në pritje” gjatë orës dhe “Jo” pas mbylljes së regjistrimit.</p>
        <div className="report-actions">

          <a className="admin-link" href={`/api/semesters/${report.semesterId}/export`}>CSV · I gjithë semestri</a>
        </div>
      </header>

      <nav className="report-week-picker" aria-label="Zgjidh javën e raportit">
        {Array.from({ length: CURRENT_COURSE.weekCount }, (_, index) => index + 1).map((week) => (
          <Link key={week} data-focus={week===focusWeek?"yes":undefined} href={`/staff/report?week=${week}&${filters}`} aria-current={week === selectedWeek ? "page" : undefined}>
            Java {week}
          </Link>
        ))}
      </nav>

      <section className="admin-section" aria-labelledby="report-week-title">
        <h2 id="report-week-title">Java {selectedWeek}</h2>
        <form className="report-filters" action="/staff/report" method="get">
          <input type="hidden" name="week" value={selectedWeek}/>
          <label>Grupi<select name="group" defaultValue={selectedGroup}><option value="">Të gjitha grupet</option>{groups.map(g=><option key={g}>{g}</option>)}</select></label>
          <label>Prania<select name="presence" defaultValue={selectedPresence}><option value="">Të gjitha</option>{["Po","Jo","Në pritje"].map(p=><option key={p}>{p}</option>)}</select></label>
          <button type="submit">Filtro</button><Link href={`/staff/report?week=${selectedWeek}`}>Pastro filtrat</Link>
        </form>
        {sessionIds.length ? (
          <p className="report-overview">{sessionIds.length} orë · {count("Po")} Po · {count("Jo")} Jo{count("Në pritje") ? ` · ${count("Në pritje")} në pritje` : ""}</p>
        ) : (
          <p>{selectedGroup||selectedPresence?"Nuk u gjetën rreshta për këta filtra.":"Nuk ka orë të regjistruara për këtë javë."}</p>
        )}
      </section>

      {sessionIds.map((sessionId) => {
        const rows = weekRows.filter((row) => row.sessionId === sessionId);
        const first = rows[0];
        const sessionRows = report.rows.filter(row => row.sessionId === sessionId);
        const yes = sessionRows.filter((row) => row.present === "Po").length;
        return (
          <section className="admin-section" key={sessionId} aria-labelledby={`report-session-${sessionId}`}>
            <div className="report-session-heading">
              <div>
                <p className="eyebrow">Java {selectedWeek} · {first.kind === "lecture" ? "Ligjëratë" : "Ushtrime"} · {first.sessionGroup}</p>
                <h2 id={`report-session-${sessionId}`}>{first.sessionTitle}</h2>
                <p>{first.state === "open" ? "Ora është ende e hapur" : "Ora përfundoi"} · <strong>{yes}/{sessionRows.length} të pranishëm në orë</strong></p>
              </div>
              <Link className="admin-link" href={`/staff?sessionId=${sessionId}#session-admin-title`}>Hap regjistrin</Link>
            </div>
            <div className="report-table-scroll">
              <table className="report-table">
                <caption>Vijueshmëria për {first.sessionTitle}</caption>
                <thead><tr><th scope="col">Nr.</th><th scope="col">Studenti</th><th scope="col">Indeksi</th><th scope="col">Grupi</th><th scope="col">Prezent</th><th scope="col">Statusi</th><th scope="col">Koha</th></tr></thead>
                <tbody>
                  {rows.map((row, index) => (
                    <tr key={`${row.sessionId}-${row.studentId}`}>
                      <td data-label="Nr.">{index + 1}</td>
                      <th scope="row">{row.fullName}</th>
                      <td data-label="Indeksi">{row.studentId}</td>
                      <td data-label="Grupi">{row.studentGroup}</td>
                      <td data-label="Prania"><strong className={`report-presence ${row.present === "Po" ? "is-present" : row.present === "Jo" ? "is-absent" : "is-pending"}`}>{row.present}</strong></td>
                      <td data-label="Statusi">{statusLabels[row.status] ?? row.status}</td>
                      <td data-label="Koha">{row.recordedAt ? new Intl.DateTimeFormat("sq-AL", { timeZone: "Europe/Belgrade", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(row.recordedAt)) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}
    </main>
  );
}
