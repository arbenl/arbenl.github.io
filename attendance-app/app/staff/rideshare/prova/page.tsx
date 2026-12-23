import { redirect } from "next/navigation";
import { requireCurrentStaff, AuthorizationError } from "@/lib/auth/session";
import { readRoster } from "@/lib/attendance/gradebook-server";
import { loadGradedWork } from "@/lib/attendance/submissions";
import { gradebook } from "@/lib/attendance/gradebook";
import { cast } from "@/lib/ride-cast";
import Cinema from "../../../rideshare/cinema";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export const metadata = {
  title: "RideShare · Prova private",
  robots: { index: false },
};
export default async function Page() {
  let roster: ReturnType<typeof cast> = [];
  try {
    const staff = await requireCurrentStaff();
    const [people, work] = await Promise.all([
      readRoster(staff),
      loadGradedWork(),
    ]);
    roster = cast(gradebook(people, work).rows);
  } catch (e) {
    if (e instanceof AuthorizationError)
      redirect("/signin?callbackUrl=%2Fstaff%2Frideshare%2Fprova");
  }
  if (roster.length === 40) return <Cinema roster={roster} />;
  return (
    <main>
      <h1>Prova private nuk u ngarkua</h1>
      <p>
        Kontrollo regjistrin dhe pikët.{" "}
        <a href="/staff/rideshare/prova">Provo sërish</a> ose{" "}
        <a href="/rideshare/demo">hap demonstrimin sintetik</a>.
      </p>
    </main>
  );
}
