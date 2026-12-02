import { colloquiumLink, colloquiumWeek } from '../../lib/colloquium/assessment';
import { ColloquiumStudent } from '../../components/colloquium/student';
import { redirect } from 'next/navigation';
import { AuthorizationError, requireCurrentStaff } from '../../lib/auth/session';

export const dynamic = 'force-dynamic';

export default async function ColloquiumPage({ searchParams }: { searchParams: Promise<{ test?: string }> }) {
  const week = colloquiumWeek((await searchParams).test);
  try {
    await requireCurrentStaff();
  } catch (error) {
    if (error instanceof AuthorizationError) return <ColloquiumStudent key={week} week={week} />;
    throw error;
  }
  redirect(colloquiumLink('/staff/colloquium', week));
}
