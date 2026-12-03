import { colloquiumWeek } from '@/lib/colloquium/assessment';
import { colloquiumRoute } from '@/lib/colloquium/http';
import { staffState, openLobby } from '@/lib/colloquium/service';
export const dynamic = 'force-dynamic';
export const preferredRegion = "fra1";
export const maxDuration = 20;

export async function GET(request: Request) {
  return colloquiumRoute(request, false, session => staffState(session, colloquiumWeek(new URL(request.url).searchParams.get('test'))));
}
export async function POST(request: Request) {
  return colloquiumRoute(request, true, async (session) => openLobby(session, await request.json()));
}
