import { requireCurrentStaff, AuthorizationError } from "@/lib/auth/session";
import { redirect } from "next/navigation";
import EmailPoints from "../../../rideshare/email-points";
import "../../../rideshare/ride.css";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "RideShare · Emaili i profesorit",
  robots: { index: false },
};
export default async function Page() {
  try {
    await requireCurrentStaff();
  } catch (e) {
    if (e instanceof AuthorizationError)
      redirect("/signin?callbackUrl=%2Fstaff%2Frideshare%2Femail");
    throw e;
  }
  return (
    <main className="rd">
      <section className="rd-panel">
        <h1>RideShare · Prova e emailit</h1>
        <EmailPoints test />
      </section>
    </main>
  );
}
