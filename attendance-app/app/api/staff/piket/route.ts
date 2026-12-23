import { z } from "zod";
import { requireCurrentStaff, AuthorizationError } from "@/lib/auth/session";
import { readRoster, saveMarks } from "@/lib/attendance/gradebook-server";
import { editLimits } from "@/lib/attendance/gradebook";
import { getEnv } from "@/lib/env";
import { loadGradedWork } from "@/lib/attendance/submissions";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
const reply = (body: unknown, status = 200) =>
  Response.json(body, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      Vary: "Cookie",
      "X-Robots-Tag": "noindex",
    },
  });
const fail = (e: unknown) =>
  reply(
    { error: "unavailable" },
    e instanceof AuthorizationError ? e.status : 503,
  );
export async function GET(req: Request) {
  try {
    const staff = await requireCurrentStaff();
    if (new URL(req.url).searchParams.get("source") === "github")
      return reply(await loadGradedWork());
    return reply(await readRoster(staff));
  } catch (e) {
    return fail(e);
  }
}
const schema = z
  .object({
    id: z.string().uuid(),
    version: z.number().int().nonnegative().max(2147483646),
    marks: z
      .array(z.number().min(0).max(40).multipleOf(0.01).nullable())
      .min(4)
      .max(5)
      .refine((a) => a.every((v, i) => v === null || v <= editLimits[i])),
  })
  .strict();
export async function POST(req: Request) {
  try {
    const staff = await requireCurrentStaff();
    if (
      req.headers.get("origin") !== new URL(getEnv().NEXTAUTH_URL).origin ||
      !req.headers.get("content-type")?.startsWith("application/json")
    )
      return reply({}, 403);
    const body = schema.safeParse(await req.json().catch(() => null));
    if (!body.success) return reply({}, 400);
    const { id, version, marks } = body.data;
    return (await saveMarks(staff, id, version, marks))
      ? reply({ version: version + 1 })
      : reply({}, 409);
  } catch (e) {
    return fail(e);
  }
}
