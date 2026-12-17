import { viewIndex, viewNames, viewPath } from "../../lib/attendance/student-views";
import { FacultyNav } from "../../components/faculty-nav";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SignIn } from "../../components/sign-in";
import { StudentGitHubLink } from "../../components/student-github-link";
import { SwitchAccount } from "../../components/student-access";
import {
  attendanceService,
  AttendanceServiceError,
} from "../../lib/attendance/service";
import { getCurrentSession } from "../../lib/auth/session";
import { loadStudentWork,loadSubmissions } from "../../lib/attendance/submissions";
import { progressResults } from "../../lib/colloquium/service";
import { progressCards } from "../../lib/attendance/progress";
import { StudentProgress } from "../../components/student-progress";
import StudentDashboard from "../../components/student-dashboard";
import {studentDashboard} from "../../lib/attendance/student-dashboard";
import {readOwnMarks} from "../../lib/attendance/gradebook-server";
import "./dashboard.css";
export const metadata={title:"Karta ime · Mobile 2026/2027 · AAB",robots:{index:false}};
export const dynamic = "force-dynamic";
export default async function ProgressPage({
  searchParams,
}: { searchParams?: Promise<{ github?: string; view?: string; callbackUrl?: string }> } = {}) {
  const params = await searchParams;
  if (params?.callbackUrl) redirect(`/signin?callbackUrl=${encodeURIComponent(params.callbackUrl)}`);
  const selected = viewIndex(params?.view);
  const destination = viewPath(selected);
  const githubStatus = params?.github;
  const session = await getCurrentSession();
  let report;
  try {
    report = await attendanceService.getCourseActivityReport(session);
  } catch (error) {
    if (
      !(error instanceof AttendanceServiceError) ||
      ![401, 403].includes(error.status)
    )
      throw error;
    const needsActivation=error.status===403 && !!session?.user?.githubLogin;
    return (
      <main className="page-shell student-entry" id="permbajtja-kryesore">
        <section className="status-card">
          <p className="eyebrow">Mobile 2026/2027</p>
          <h1>Karta e studentit</h1>
          <Link className="admin-link" href="/check-in">Regjistro praninë · Kodi 4-shifror</Link>
          {selected > 0 && <p className="entry-target">Pas hyrjes hapet seksioni “{viewNames[selected]}”.</p>}
          <p>
            {needsActivation ? "GitHub-i u njoh, por nuk u gjet një profil i lidhur me këtë llogari." : "Hyr me llogarinë tënde GitHub për të hapur kartën nga çdo telefon ose shfletues."}
          </p>
          {needsActivation ? <div className="student-stack">
            <p>Ke hyrë me GitHub si <strong>{session?.user?.githubLogin}</strong> dhe mund ta ndërrosh llogarinë më poshtë.</p>
            <p>Nëse ke profil me QR dhe email, mos krijo profil të ri. Skano QR-në aktive të profesorit dhe zgjidh “Hyr me QR dhe emailin e regjistruar”. Përdor indeksin dhe emailin e profilit ekzistues.</p>
            <p>Vetëm për regjistrimin e parë</p>
            <Link className="admin-link" href="/student/activate">Aktivizo profilin tim</Link>
          </div> : <SignIn callbackUrl={destination} />}
          {session?.user && <SwitchAccount callbackUrl={destination} />}
          <p><Link href="/staff">Jam profesor · Hap panelin →</Link></p>
          <p>
            Studentët e regjistruar shohin kartën e tyre. Regjistri i plotë hapet vetëm nga profesori.
          </p>
          <p>
            Nëse je regjistruar fillimisht me QR dhe email, lidh GitHub-in një
            herë nga karta në pajisjen ku je i kyçur. Për regjistrimin e parë në
            lëndë shkruaj kodin e profesorit gjatë orës.
          </p>

          <p>
            <Link href="https://arbenl.github.io/lendet/2026-2027/mobile/#javet">
              Vazhdo te materialet e lëndës →
            </Link>
          </p>
        </section>
      </main>
    );
  }
  if(!report.viewerIsStaff){
    const viewer=report.students.find(student=>student.rosterId===report.viewerRosterId)
    if(!viewer||report.students.length!==1)return <main className="page-shell student-entry" id="permbajtja-kryesore"><h1>Profili nuk u gjet</h1><SwitchAccount/></main>
    const [work,results,manual]=await Promise.all([
      viewer.githubId&&!viewer.ambiguous?loadStudentWork([viewer]).catch(()=>null):null,
      progressResults(session).catch(()=>null),
      readOwnMarks(report).catch(()=>null)
    ])
    const [card]=progressCards(report,work?.submissions??null,results)
    return <StudentDashboard initialTab={selected} data={studentDashboard(card,viewer,work?.verified??null,manual)} status={githubStatus}/>
  }
  const [submissions, tests] = await Promise.allSettled([
    loadSubmissions(report.students),
    progressResults(session),
  ]);
  const cards = progressCards(
    report,
    submissions.status === "fulfilled" ? submissions.value : null,
    tests.status === "fulfilled" ? tests.value : null,
  );
  return (
    <main className="admin-shell people-page" id="permbajtja-kryesore">
      <FacultyNav active="/progress"/>
      <header className="admin-page-header">
        <p className="eyebrow">Programimi për Pajisje Mobile · 2026/2027</p>
        <h1>
          {report.viewerIsStaff
            ? "Regjistri i studentëve · Profesori Arben"
            : "Karta ime"}
        </h1>
        <p>
          Hyrë si:{" "}
          <strong>
            {report.viewerIsStaff
              ? "Profesor Arben"
              : (cards.find(card => card.id === report.viewerRosterId)?.name ?? session?.user?.name ?? "Student")}
          </strong>
        </p>
        <SwitchAccount />
        {report.viewerIsStaff && (
          <p>
            <Link className="admin-link" href="/staff/piket">Raportimi i pikëve</Link>{" "}
            <a className="admin-link" href="/api/staff/course-audit">
              Shkarko të dhënat për auditimin e gjithë klasës →
            </a>
          </p>
        )}
        {report.viewerIsStaff && (
          <p>
            <Link className="admin-link" href="/staff">
              Hap panelin e profesorit →
            </Link>
          </p>
        )}
        <p>
          Pjesëmarrja e regjistruar, rezultatet e publikuara të testit dhe dorëzimet
          në GitHub.
        </p>
        <p>
          <Link
            className="admin-link"
            href="https://arbenl.github.io/lendet/2026-2027/mobile/#javet"
          >
            Hap ligjëratat dhe ushtrimet →
          </Link>{" "}
          · <Link href="/report">Raporti sipas javëve</Link>
        </p>
      </header>
      {githubStatus === "link_failed" && (
        <p role="alert">
          GitHub-i nuk u lidh. Llogaria mund të jetë e lidhur me një profil
          tjetër ose konfirmimi ka skaduar. Profili yt nuk u ndryshua.
        </p>
      )}
      {githubStatus === "linked" && (
        <p role="status">
          GitHub-i u konfirmua. Dorëzimet përditësohen brenda 5 minutave.
        </p>
      )}
      <StudentProgress
        cards={cards}
        viewerId={report.viewerRosterId ?? null}
        isStaff={report.viewerIsStaff}
        selfTools={!report.viewerIsStaff && report.viewerRosterId ? <StudentGitHubLink /> : null}
      />
    </main>
  );
}
