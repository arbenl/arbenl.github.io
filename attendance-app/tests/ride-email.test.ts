import { it, expect, vi, afterEach } from "vitest";
import { neonCode } from "../lib/attendance/email-code";
const email = "test@example.test";
function mock(data: unknown) {
  vi.stubEnv("NEXTAUTH_URL", "https://course.test");
  vi.stubEnv(
    "DATABASE_NEON_AUTH_BASE_URL",
    "https://demo.neonauth.eu-central-1.aws.neon.tech/neondb/auth",
  );
  const service = vi.fn(async () => Response.json(data));
  vi.stubGlobal("fetch", service);
  return service;
}
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
it("requests a single email code and requires a matching verified account", async () => {
  const service = mock({ success: true });
  await neonCode(email);
  expect(service).toHaveBeenCalledWith(
    expect.objectContaining({
      pathname: "/neondb/auth/email-otp/send-verification-otp",
    }),
    expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ email, type: "sign-in" }),
    }),
  );
  mock({ user: { email, emailVerified: true } });
  await expect(neonCode(email, "123456")).resolves.toBeUndefined();
});
it.each([
  { email, emailVerified: false },
  { email: "another@example.test", emailVerified: true },
  {},
])("does not release grades for invalid identity %o", async (user) => {
  mock({ user });
  await expect(neonCode(email, "123456")).rejects.toThrow("IDENTITY");
});
