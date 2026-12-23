import { it, expect, vi, afterEach } from "vitest";
import {
  gradebook,
  gradedWeeks,
  type Profile,
} from "../lib/attendance/gradebook";
import { loadGradedWork } from "../lib/attendance/submissions";
import { GET, POST } from "../app/api/staff/piket/route";
import { AuthorizationError, requireCurrentStaff } from "../lib/auth/session";
vi.mock("../lib/auth/session", async (orig) => ({
  ...(await orig<object>()),
  requireCurrentStaff: vi.fn(),
}));
const profile: Profile = {
  name: "Test",
  group: "G1",
  id: "a",
  index: "X1",
  login: "a",
  accounts: ["1", "2"],
  tests: [8, 9],
  manual: [0, null, 10, 40],
  version: 1,
};
const work = Array.from({ length: 15 }, (_, i) => ({
  author: "1",
  week: i + 1,
  issue: i + 1,
}));
afterEach(() => {
  vi.restoreAllMocks();
});
it("counts each graded week once across approved accounts and respects a manual zero", () => {
  const result = gradebook(
    [profile],
    [
      ...work,
      { week: 2, author: "2", issue: 30 },
      { week: 2, author: "5", issue: 31 },
    ],
  );
  expect(result.rows[0]).toMatchObject({
    lab: 30,
    points: [0, 9, 10, 40],
    total: 89,
    partial: false,
  });
  expect(result.rows[0].issues[2]).toBe(30);
  expect(result.unmatched).toBe(1);
  expect(gradedWeeks).toHaveLength(10);
});
it("does not assign points by name or treat an outage as zero", () => {
  const other = { ...profile, id: "b", accounts: [] };
  expect(gradebook([profile, other], []).rows.map((r) => r.lab)).toEqual([
    0,
    null,
  ]);
  expect(gradebook([profile], null).rows[0].lab).toBeNull();
  expect(
    gradebook([profile, { ...other, accounts: ["2"] }], work).rows.every(
      (r) => r.lab === null,
    ),
  ).toBe(true);
});
it("rejects another owners repository before deduplication", async () => {
  const issue = (login: string, number: number) => ({
    title: "[MOBILE DORËZIM]",
    body:
      "### Java\n\nJava 2\n\n### Linku i punës në GitHub\n\nhttps://github.com/" +
      login +
      "/app",
    user: { login: "test", id: 1 },
    created_at: "2026-10-10",
    number,
  });
  vi.spyOn(globalThis, "fetch").mockResolvedValue(
    Response.json([issue("test", 1), issue("other", 2)]),
  );
  expect(await loadGradedWork()).toEqual([{ author: "1", issue: 1, week: 2 }]);
});
it.each([401, 403] as const)(
  "denies all gradebook operations with %i",
  async (status) => {
    vi.mocked(requireCurrentStaff).mockRejectedValue(
      new AuthorizationError("denied", status),
    );
    for (const [fn, path] of [
      [GET, ""],
      [GET, "?source=github"],
      [POST, ""],
    ] as const) {
      const res = await fn(
        new Request("https://course.test/api/staff/piket" + path),
      );
      expect(res.status).toBe(status);
      expect(res.headers.get("cache-control")).toContain("no-store");
    }
  },
);
it("flags similar indices without sharing submissions or points", () => {
  const { rows } = gradebook([
    { ...profile, index: "Ab-123/26" },
    { ...profile, id: "b", index: "AB123/26", name: "Other", accounts: ["3"] },
    { ...profile, id: "c", index: "123", accounts: [] },
  ], work);
  expect(rows.map(r => r.similarIndex)).toEqual([true, true, false]);
  expect(rows.map(r => r.lab)).toEqual([30, 0, null]);
});

it("overrides the lab total without changing GitHub weeks and restores it when cleared",()=>{
  const original={...profile,manual:[8,9,7.5,38,null]}
  const calculate=(lab:number|null)=>gradebook([{...original,manual:[8,9,7.5,38,lab]}],work).rows[0]
  expect(calculate(0)).toMatchObject({githubLab:30,lab:0,total:62.5})
  expect(calculate(26)).toMatchObject({githubLab:30,lab:26,total:88.5})
  expect(calculate(null)).toMatchObject({lab:30,total:92.5})
  expect(gradebook([{...original,accounts:[],manual:[10,10,10,40,30]}],null).rows[0]).toMatchObject({githubLab:null,lab:30,total:100,partial:false})
})
