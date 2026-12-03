import { colloquiumRoute } from '@/lib/colloquium/http';
import { studentState } from '@/lib/colloquium/service';
export const preferredRegion = "fra1";
export const maxDuration = 20;

export async function POST(request: Request) {
  return colloquiumRoute(request, true, async (session) => studentState(session, await request.json()));
}
