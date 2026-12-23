// @vitest-environment node
import { it, expect, vi, beforeEach, afterEach } from "vitest";
const mock = vi.hoisted(() => ({
  jar: new Map<string, string>(),
  query: vi.fn(),
  provider: vi.fn(),
  marks: vi.fn(),
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (key: string) => ({ value: mock.jar.get(key) }),
    set: (key: string, value: string) => mock.jar.set(key, value),
  }),
}));
vi.mock("../lib/db/client", () => ({ db: { execute: mock.query } }));
vi.mock("../lib/attendance/email-code", () => ({
  neonCode: mock.provider,
  DeliveryError: class extends Error {},
}));
vi.mock("../lib/attendance/gradebook-server", () => ({
  verifiedEmailMarks: mock.marks,
}));
vi.mock("../lib/attendance/classroom-registration", () => ({
  consumeLimit: vi.fn(),
  ClassroomRegistrationError: class extends Error {},
}));
const origin = "https://course.test";
const student = { email: "student@example.test", index: "COURSE-2" };
const id = "00000000-0000-4000-a000-000000000002";
beforeEach(() => {
  vi.stubEnv("NEXTAUTH_SECRET", "tests-only-example-grade-challenge-secret");
  vi.stubEnv("NEXTAUTH_URL", origin);
  mock.jar.clear();
  vi.clearAllMocks();
  mock.query.mockResolvedValue([{ id }]);
  mock.marks.mockResolvedValue({
    marks: [27, 9, 8, 7, 35],
    total: 86,
    partial: false,
  });
});
afterEach(() => vi.unstubAllEnvs());
async function post(data: unknown) {
  const { POST } = await import("../app/api/ride/points/email/route");
  return POST(
    new Request(origin + "/api/ride/points/email", {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify(data),
    }),
  );
}
it("shows only the verified student's grades without GitHub and consumes the browser challenge", async () => {
  expect(await (await post(student)).json()).toEqual({ requested: true });
  expect(mock.marks).not.toHaveBeenCalled();
  const result = await post({ otp: "123456" });
  expect(result.status).toBe(200);
  expect(result.headers.get("Cache-Control")).toContain("no-store");
  expect(await result.json()).toEqual({
    marks: [27, 9, 8, 7, 35],
    total: 86,
    partial: false,
  });
  expect(mock.marks).toHaveBeenCalledWith(id, student.email);
  expect((await post({ otp: "123456" })).status).toBe(400);
  expect(mock.marks).toHaveBeenCalledTimes(1);
});
it("does not send to an unmatched registration or disclose marks", async () => {
  mock.query.mockResolvedValueOnce([]);
  await post(student);
  expect((await post({ otp: "123456" })).status).toBe(400);
  expect(mock.provider).not.toHaveBeenCalled();
  expect(mock.marks).not.toHaveBeenCalled();
});
it("requires the provider to confirm the code before loading any marks", async () => {
  await post(student);
  mock.provider.mockRejectedValueOnce(new Error("not verified"));
  expect((await post({ otp: "000000" })).status).toBe(400);
  expect(mock.marks).not.toHaveBeenCalled();
});
