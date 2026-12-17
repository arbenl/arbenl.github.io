import { FacultyNav } from "../../components/faculty-nav";
import Link from "next/link";

import { StaffWorkspace } from "../../components/staff-workspace";
import { AuthorizationError, requireCurrentStaff } from "../../lib/auth/session";

export const dynamic = "force-dynamic";

export default async function StaffPage({ searchParams }: {
  searchParams?: Promise<{ sessionId?: string | string[] }>;
} = {}) {
  try {
    await requireCurrentStaff();
  } catch (error) {
    if (!(error instanceof AuthorizationError)) throw error;
    return (
      <main className="page-shell student-entry staff-entry" id="permbajtja-kryesore">
        <section className="status-card" aria-labelledby="staff-access-title">
          <p className="eyebrow">Paneli i profesorit · 2026/2027</p>
          <h1 id="staff-access-title">Kërkohet hyrja e profesorit</h1>
          <p>Programimi për Pajisje Mobile · Semestri dimëror 2026/2027.</p>
          <p>Hyr me llogarinë GitHub të autorizuar për stafin.</p>
          <Link className="admin-link" href="/api/auth/signin?callbackUrl=%2Fstaff%23course-qr-title">Hyr me GitHub</Link>
        </section>
      </main>
    );
  }

  const params = await searchParams;
  const sessionId = typeof params?.sessionId === "string" ? params.sessionId : undefined;

  return (
    <main className="admin-shell staff-home" id="permbajtja-kryesore">
      <FacultyNav active="/staff"/>
      <header className="admin-page-header">
        <p className="eyebrow">Programimi për Pajisje Mobile · 2026/2027</p>
        <h1>Paneli i profesorit</h1>
        <nav className="course-actions" aria-label="Veprimet e profesorit">
          <a className="admin-link" href="#course-qr-title">Hap kodin e pranisë</a>
          <a className="secondary-link" href="/staff/prania">Të pranishmit · Printo listën</a>
          <Link className="secondary-link" href="/staff/piket?prezantimet=1">Prezantimet e vlerësuara</Link>
          <a className="secondary-link" href="https://aab-rideshare-classroom.vercel.app/staff">RideShare</a>
        </nav>
      </header>
      <StaffWorkspace initialNow={new Date().toISOString()} initialSessionId={sessionId} />
    </main>
  );
}
