import Link from 'next/link';
import { colloquiumLink, colloquiumWeek } from '../../../lib/colloquium/assessment';
import { ColloquiumStaff } from '../../../components/colloquium/staff';
import { AuthorizationError, requireCurrentStaff } from '../../../lib/auth/session';
export const dynamic = 'force-dynamic';
export default async function ColloquiumStaffPage({ searchParams }: { searchParams: Promise<{ test?: string }> }) {
  const week = colloquiumWeek((await searchParams).test);
  try { await requireCurrentStaff(); }
  catch (error) {
    if (!(error instanceof AuthorizationError)) throw error; return <main className="cq-shell"><section className="cq-panel"><h1>Hyrja e profesorit</h1><p>Paneli i kolokviumit kërkon llogarinë e autorizuar të profesorit.</p><Link href={`/api/auth/signin?callbackUrl=${encodeURIComponent(colloquiumLink('/staff/colloquium', week))}`}>Hyr në panel</Link></section></main>; }
  return <ColloquiumStaff key={week} week={week} />;
}
