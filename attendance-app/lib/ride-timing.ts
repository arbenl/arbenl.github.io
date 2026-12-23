import { CURRENT_COURSE_SESSIONS } from "./attendance/current-course";
import type { Scope } from "./ride";
// Classroom estimates. Gjilan and Ferizaj to Fushe Kosove, Istog to Prishtina.
// https://www.rome2rio.com/s/Gjilan/Fush%C3%AB-Kosov%C3%AB-Kosovo
// https://www.rome2rio.com/s/Ferizaj/Fush%C3%AB-Kosov%C3%AB-Kosovo
// https://www.rome2rio.com/s/Istog/Pristina
const minutes = [20, 25, 30, 35, 20, 25, 53, 32, 80];
export const hhmm = (t: number) =>
  String(Math.floor(t / 60)).padStart(2, "0") +
  ":" +
  String(Math.floor(t % 60)).padStart(2, "0");
export function scheduleFor(scope: Scope) {
  const lectures = CURRENT_COURSE_SESSIONS.filter(
    (x) =>
      x.weekNumber === 15 &&
      x.kind === "lecture" &&
      (scope === "both" || x.groupName === scope || x.groupName === "G1+G2"),
  );
  const start = Math.min(
    ...lectures.map((x) => {
      const [h, m] = x.startTime.split(":").map(Number);
      return h * 60 + m;
    }),
  );
  const arrival = start - 15;
  const departures = minutes.map((m) => arrival - 5 * Math.ceil((m + 20) / 5));
  return { start, arrival, departures };
}
export function itinerary(area: number, scope: Scope) {
  const s = scheduleFor(scope);
  return (
    hhmm(s.departures[area]) +
    " → AAB " +
    hhmm(s.arrival) +
    " · Ligjërata " +
    hhmm(s.start)
  );
}
