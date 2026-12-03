import { colloquiumRoute } from '@/lib/colloquium/http';
import { saveAnswer } from '@/lib/colloquium/service';
export const preferredRegion = "fra1";
export const maxDuration = 20;

export async function POST(request: Request) {
  return colloquiumRoute(request, true, async (session) => saveAnswer(session, await request.json()));
}
