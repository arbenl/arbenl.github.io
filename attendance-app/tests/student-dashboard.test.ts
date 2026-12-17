import { it, expect } from "vitest";
import { studentDashboard } from "../lib/attendance/student-dashboard";
import { progressCards, type ActivityReport } from "../lib/attendance/progress";
const viewer = {
  rosterId: "student",
  fullName: "Student Example",
  groupName: "G1",
  githubId: "1",
  submissionGithubIds: ["2"],
};
const report: ActivityReport = {
  viewerIsStaff: false,
  viewerRosterId: "student",
  students: [viewer],
  present: [{ rosterId: "student", sessionId: "b" }],
  sessions: ["a", "b", "c", "d"].map((id, i) => ({
    id,
    title: id,
    week: i < 2 ? 1 : i,
    groupName: i === 1 ? "G2" : "G1",
    state: i === 3 ? "open" : "closed",
    kind: "lecture",
    hasEvidence: true,
  })),
};
const now = new Date("2026-12-17T12:00Z");
const [card] = progressCards(
  report,
  [],
  [
    { rosterId: "student", week: 7, score: 8, maxScore: 10 },
    { rosterId: "peer", week: 12, score: 10, maxScore: 10 },
  ],
  now,
);
it("matches gradebook rules for approved accounts, attendance, explicit zero and manual marks", () => {
  const d = studentDashboard(
    card,
    viewer,
    [
      { author: "2", week: 2, issue: 1 },
      { author: "1", week: 2, issue: 2 },
      { author: "3", week: 3, issue: 3 },
    ],
    [null, 0, null, 38],
    now,
  );
  expect(d.marks).toEqual([3, 8, 0, 5, 38]);
  expect(d.total).toBe(54);
  expect(d.partial).toBe(false);
  expect(d.attendance.held).toBe(2);
  expect(d.active).toHaveLength(1);
  expect(d.focus?.week).toBe(14);
  expect(d.upcoming.map(item => item.week)).toEqual([15]);
});
it("keeps missing data distinct from an actual zero", () => {
  expect(studentDashboard(card, viewer, null, null, now).total).toBeNull();
  const partial = studentDashboard(
    card,
    viewer,
    null,
    [null, null, null, null],
    now,
  );
  expect(partial.marks).toEqual([null, 8, null, 5, null]);
  expect(partial.partial).toBe(true);
  expect(
    studentDashboard(card, viewer, [], [null, null, null, null], now).marks[0],
  ).toBe(0);
  expect(() =>
    studentDashboard(
      card,
      { ...viewer, rosterId: "someone-else" },
      [],
      null,
      now,
    ),
  ).toThrow();
});

it("includes an early submission in the student history without counting other future weeks", () => {
  const [early] = progressCards(
    report,
    [
      {
        githubId: "1",
        week: 14,
        login: "example",
        url: "https://github.com/example/project/issues/1",
        number: 1,
      },
    ],
    [],
    new Date("2026-12-16T12:00Z"),
  );
  expect(early.work).toHaveLength(14);
  expect(early.work.at(-1)?.submission).toBeTruthy();
  expect(early.percentage).toBe(7);
});
