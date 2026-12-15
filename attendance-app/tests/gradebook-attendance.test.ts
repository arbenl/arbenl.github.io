import { expect, it } from "vitest";
import {
  summarizeAttendance,
  type SessionEvidence,
} from "../lib/attendance/gradebook-attendance";

const lecture: SessionEvidence = {
  week: 2,
  kind: "lecture",
  group: "G1",
  rosterId: "student",
  status: "present",
};
it("keeps confirmations but counts a repeated class only once and accepts the other group", () => {
  const a = summarizeAttendance(
    [
      lecture,
      { ...lecture, group: "G2" },
      { ...lecture, group: "G2", kind: "lab" },
      { ...lecture, week: 3, group: "G1+G2", rosterId: "other" },
    ],
    "student",
    "G1",
  );
  expect(a).toMatchObject({
    confirmations: 3,
    present: 2,
    held: 3,
    suggested: 6.67,
    lecture: { present: 1, held: 2 },
    lab: { present: 1, held: 1 },
  });
});
it("does not turn empty, excused or unrelated sessions into absences", () => {
  const a = summarizeAttendance(
    [
      { ...lecture, rosterId: null, status: null },
      { ...lecture, week: 4, status: "excused" },
      { ...lecture, week: 4, rosterId: "other" },
      { ...lecture, week: 5, group: "G2", rosterId: "other" },
    ],
    "student",
    "G1",
  );
  expect(a.held).toBe(0);
  expect(a.suggested).toBeNull();
  expect(summarizeAttendance([lecture], "other", "G1").suggested).toBe(0);
});

import { gradebook, type Profile } from "../lib/attendance/gradebook";
it("adds attendance once up to ten points without GitHub and preserves manual zero", () => {
  const student: Profile = {
    id: "a",
    name: "Test",
    index: "x",
    group: "G1",
    login: null,
    accounts: [],
    tests: [6, 7],
    manual: [null, null, null, 20],
    version: 0,
    attendance: summarizeAttendance(
      [lecture, { ...lecture, kind: "lab", rosterId: "other" }],
      "student",
      "G1",
    ),
  };
  const automatic = gradebook([student], null).rows[0];
  expect(automatic.points).toEqual([6, 7, 5, 20]);
  expect(automatic.total).toBe(38);
  expect(
    gradebook([{ ...student, manual: [null, null, 0, 20] }], null).rows[0]
      .total,
  ).toBe(33);
  expect(
    gradebook(
      [{ ...student, attendance: summarizeAttendance([], "student", "G1") }],
      null,
    ).rows[0].points[2],
  ).toBeNull();
});
