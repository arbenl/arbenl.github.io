import { AuthorizationError, getCurrentSession, requireStaff } from "@/lib/auth/session";
import { attendanceService } from "@/lib/attendance/service";
import { CURRENT_COURSE, CURRENT_COURSE_SESSIONS } from "@/lib/attendance/current-course";
import schedule from "@/lib/attendance/course-schedule.json";
import { getCourseMoment } from "@/lib/attendance/course-lifecycle.mjs";

export const dynamic = "force-dynamic";
export default async function Hours({searchParams}: {searchParams: Promise<{week?:string}>}) {
  const requested = Number((await searchParams).week);
  const week = schedule.weeks.find(w => w.week === requested) ??
    getCourseMoment(schedule).nextWeek ?? schedule.weeks[schedule.weeks.length - 1];
  const here = "/staff/oret?week=" + week.week;
  const session = await getCurrentSession();
  try { await requireStaff(session); }
  catch (error) {
    if (!(error instanceof AuthorizationError)) throw error;
    return <main className="page-shell student-entry staff-entry"><section className="status-card">
      <h1>Hap orën · Java {week.week}</h1>
      <p>Hyr si profesor për të zgjedhur grupin dhe kodin e pranisë.</p>
      <a className="admin-link" href={"/api/auth/signin?callbackUrl="+encodeURIComponent(here)}>Hyr me GitHub</a>
      <a className="secondary-link" href="/check-in">Jam student · Regjistro praninë</a>
    </section></main>;
  }
  const sessions = (await attendanceService.listClassSessions(session))
    .filter(s => s.semesterTitle === CURRENT_COURSE.title && s.weekNumber === week.week);
  const slots = CURRENT_COURSE_SESSIONS.filter(s=>s.weekNumber===week.week);
  return <main className="admin-shell staff-home" id="permbajtja-kryesore">
    <section className="admin-section hours-calendar">
      <h1 id="course-qr-title">Hap orën · Java {week.week}</h1>
      <p>{week.date.split("-").reverse().join(".")} · Kodi vlen 2 minuta pasi zgjedh “Hap kodin”.</p>
      <article className="week-hours" data-current-qr-week={week.week}>
        <div className="hour-groups">
          {[CURRENT_COURSE.groupName,"G1","G2"].map(group=>{
            const hours=slots.filter(s=>s.groupName===group).sort((a,b)=>a.startTime.localeCompare(b.startTime));
            if (!hours.length) return null;
            return <section key={group} data-group={group} className="hour-group">
              <h2>{group===CURRENT_COURSE.groupName?"G1 + G2":"Grupi "+group}</h2>
              {hours.map(slot=>{
                const row=sessions.find(s=>s.kind===slot.kind && s.groupName===group)
                  ?? (slot.kind==="lecture" ? sessions.find(s=>s.kind==="lecture" && s.groupName===CURRENT_COURSE.groupName && s.state!=="draft") : undefined);
                const launch="/staff/qr?week="+week.week+"&kind="+slot.kind+(group===CURRENT_COURSE.groupName?"":"&group="+group);
                const list="/staff/prania?sessionId="+row?.id;
                return <div className="hour-slot" key={slot.kind} data-state={row?.state ?? "draft"}>
                  <div><strong>{slot.kind==="lab"?"Ushtrime":"Ligjëratë"}</strong><time>{slot.startTime}</time></div>
                  {row?.state==="closed" ? <a className="hour-action" href={list}>Lista / Rihap</a>
                    : row?.state==="cancelled" ? <span>Anuluar</span>
                    : row?.state==="open" ? <><a className="hour-action" href={"/staff/project/"+row.id}>Kodi aktiv</a><a className="hour-list" href={list}>Lista e pranisë</a></>
                    : <a className="hour-action" href={launch}>Hap kodin</a>}
                </div>;
              })}
            </section>;
          })}
        </div>
      </article>
      <h2>Ndërro javën</h2>
      <nav className="hour-weeks" aria-label="Javët e semestrit">{schedule.weeks.map(w=>
        <a href={"/staff/oret?week="+w.week} key={w.week} aria-current={w.week===week.week?"page":undefined}>{w.week}</a>)}</nav>
      <nav className="course-actions"><a className="admin-link" href={here}>Rifresko orët</a>
        <a className="secondary-link" href="/staff/prania">Të pranishmit</a>
        <a className="secondary-link" href="/staff">Paneli i profesorit</a></nav>
    </section>
  </main>;
}
