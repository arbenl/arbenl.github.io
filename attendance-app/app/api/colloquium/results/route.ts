import { colloquiumWeek } from '@/lib/colloquium/assessment';
import { colloquiumRoute } from '@/lib/colloquium/http';
import { results } from '@/lib/colloquium/service';
export const dynamic = 'force-dynamic';
export const preferredRegion = "fra1";
export const maxDuration = 20;

export async function GET(request: Request) {
  return colloquiumRoute(request, false, session => results(session, colloquiumWeek(new URL(request.url).searchParams.get('test'))));
}
