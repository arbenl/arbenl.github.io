import Link from 'next/link';
import { ColloquiumPreview } from '../../../../components/colloquium/preview';
import { AuthorizationError, requireCurrentStaff } from '../../../../lib/auth/session';
import { colloquiumLink, colloquiumWeek } from '../../../../lib/colloquium/assessment';
export const dynamic = 'force-dynamic';
export default async function ColloquiumPreviewPage({ searchParams }: { searchParams: Promise<{ test?: string }> }) {
  const week = colloquiumWeek((await searchParams).test);
  try { await requireCurrentStaff(); }
  catch (error) {
    if (!(error instanceof AuthorizationError)) throw error;
    const callback = encodeURIComponent(colloquiumLink('/staff/colloquium/preview', week));
    return <main className="cq-shell"><section className="cq-panel"><h1>Hyrja e profesorit</h1><p>Prova private kërkon llogarinë e autorizuar të profesorit.</p><Link href={`/api/auth/signin?callbackUrl=${callback}`}>Hyr në panel</Link></section></main>;
  }
  return <ColloquiumPreview key={week} week={week} />;
}
