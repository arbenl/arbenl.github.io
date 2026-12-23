import { z } from "zod";
export class DeliveryError extends Error {}
export async function neonCode(email: string, otp?: string) {
  const base =
    process.env.DATABASE_NEON_AUTH_BASE_URL || process.env.NEON_AUTH_BASE_URL;
  if (!base) throw new DeliveryError("CONFIG");
  const endpoint = new URL(
    base.replace(/\/+$/, "") +
      (otp ? "/sign-in/email-otp" : "/email-otp/send-verification-otp"),
  );
  if (
    endpoint.protocol !== "https:" ||
    !endpoint.hostname.endsWith(".neon.tech") ||
    endpoint.username ||
    endpoint.password ||
    endpoint.search
  )
    throw new DeliveryError("ENDPOINT");
  const res = await fetch(endpoint, {
    method: "POST",
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
    headers: {
      "Content-Type": "application/json",
      Origin: new URL(process.env.NEXTAUTH_URL!).origin,
    },
    body: JSON.stringify(otp ? { email, otp } : { email, type: "sign-in" }),
  });
  const value: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const detail = z
      .object({ code: z.string().regex(/^[A-Z_]{2,50}$/) })
      .safeParse(value);
    throw new DeliveryError(
      String(res.status) + (detail.success ? " " + detail.data.code : ""),
    );
  }
  if (!otp) {
    if (!z.object({ success: z.literal(true) }).safeParse(value).success)
      throw new DeliveryError("DELIVERY");
    return;
  }
  const account = z
    .object({
      user: z.object({
        email: z.string().email(),
        emailVerified: z.literal(true),
      }),
    })
    .safeParse(value);
  if (
    !account.success ||
    account.data.user.email.trim().toLowerCase() !== email
  )
    throw new DeliveryError("IDENTITY");
}
