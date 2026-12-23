import { cookies } from "next/headers";
import { encode, decode } from "next-auth/jwt";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { requireCurrentStaff, AuthorizationError } from "@/lib/auth/session";
import { CURRENT_COURSE } from "@/lib/attendance/current-course";
import {
  consumeLimit,
  ClassroomRegistrationError,
} from "@/lib/attendance/classroom-registration";
import { neonCode, DeliveryError } from "@/lib/attendance/email-code";
import { verifiedEmailMarks } from "@/lib/attendance/gradebook-server";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
const key = "ride-grade-challenge";
const purpose = { salt: key, secret: process.env.NEXTAUTH_SECRET! };
const requestSchema = z
  .object({
    test: z.boolean().optional(),
    email: z.string().trim().toLowerCase().email().max(254).optional(),
    index: z.string().trim().min(1).max(100).optional(),
    otp: z
      .string()
      .regex(/^\d{6}$/)
      .optional(),
  })
  .strict();
const challenge = z.object({
  email: z.string().email(),
  id: z.string().uuid().nullable(),
  test: z.boolean(),
});
function reply(body: unknown, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store", Vary: "Cookie" },
  });
}
export async function POST(req: Request) {
  if (
    req.headers.get("origin") !== new URL(process.env.NEXTAUTH_URL!).origin ||
    req.headers.get("content-type")?.split(";")[0] !== "application/json"
  )
    return reply({}, 403);
  const parsed = requestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success)
    return reply({ error: "Kontrollo fushat dhe kodin prej 6 shifrash." }, 400);
  const { email, index, otp, test = false } = parsed.data;
  let staff = false;
  try {
    if (test) {
      await requireCurrentStaff();
      staff = true;
    }
    const { db } = await import("@/lib/db/client");
    const jar = await cookies();
    const options = {
      path: "/api/ride/points/email",
      httpOnly: true,
      secure: process.env.VERCEL !== undefined,
      sameSite: "strict" as const,
    };
    if (!otp) {
      if (!test && (!email || !index)) return reply({}, 400);
      const recipient = test ? "arben.lila@gmail.com" : email!;
      await consumeLimit(db, "ride_otp_send", recipient, 3);
      const matches = test
        ? []
        : await db.execute(
            sql`select r.id from roster r join semesters s on s.id=r.semester_id where s.title=${CURRENT_COURSE.title} and s.status='active' and r.student_id=${index} and lower(trim(r.email))=${recipient} and r.group_name in ('G1','G2') and not exists(select 1 from staff f where f.user_id=r.user_id)`,
          );
      const id = matches.length === 1 ? String(matches[0].id) : null;
      if (test || id) await neonCode(recipient);
      const token = await encode({
        ...purpose,
        maxAge: 300,
        token: { email: recipient, id, test },
      });
      jar.set(key, token, { ...options, maxAge: 300 });
      return reply({ requested: true });
    }
    const saved = challenge.safeParse(
      await decode({ ...purpose, token: jar.get(key)?.value }).catch(
        () => null,
      ),
    );
    if (!saved.success || saved.data.test !== test || (!test && !saved.data.id))
      return reply(
        { error: "Kodi ose të dhënat nuk përputhen. Kërko kod të ri." },
        400,
      );
    const data = saved.data;
    await consumeLimit(db, "ride_otp_check", data.email, 6);
    await neonCode(data.email, otp);
    jar.set(key, "", { ...options, maxAge: 0 });
    if (test) return reply({ verified: true });
    const marks = await verifiedEmailMarks(data.id!, data.email);
    if (!marks)
      return reply({ error: "Nuk u gjet profili i konfirmuar." }, 403);
    return reply(marks);
  } catch (e) {
    if (e instanceof AuthorizationError) return reply({}, 403);
    if (e instanceof ClassroomRegistrationError)
      return reply({ error: "Shumë tentativa. Provo pas 10 minutash." }, 429);
    const detail = staff && e instanceof DeliveryError ? " · " + e.message : "";
    return reply(
      {
        error:
          (otp
            ? "Kodi nuk u konfirmua. Kontrolloje ose kërko kod të ri."
            : "Dërgimi nuk u konfirmua. Provo përsëri më vonë.") + detail,
      },
      otp ? 400 : 503,
    );
  }
}
