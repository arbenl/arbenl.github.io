import { it, expect } from "vitest";
import { cast } from "../lib/ride-cast";
import { hhmm, scheduleFor } from "../lib/ride-timing";
import { areas } from "../lib/ride";
it("schedules the shared round ahead of the first lecture", () => {
  const s = scheduleFor("both");
  expect(s.departures).toHaveLength(areas.length);
  expect(s.departures.slice(-3).map(hhmm)).toEqual(["15:00", "15:20", "14:35"]);
  expect(hhmm(s.arrival)).toBe("16:15");
  expect(scheduleFor("G1")).toEqual(s);
  expect(hhmm(scheduleFor("G2").arrival)).toBe("17:00");
});
it("uses only distinct names with the highest totals and strips marks", () => {
  const rows = Array.from({ length: 60 }, (_, i) => ({
    name: "Test " + i,
    group: i % 2 ? "G1" : "G2",
    total: i,
    index: "private",
  }));
  const result = cast([...rows, rows[59]]);
  expect(result).toHaveLength(40);
  expect(result.map((p) => p.name).sort()).toEqual(
    rows
      .slice(20)
      .map((p) => p.name)
      .sort(),
  );
  expect(Object.keys(result[0])).toEqual(["name", "group"]);
});
