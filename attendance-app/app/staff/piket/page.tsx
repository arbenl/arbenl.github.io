import { redirect } from "next/navigation";
import { requireCurrentStaff, AuthorizationError } from "@/lib/auth/session";
import Gradebook from "./gradebook";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Raportimi i pikëve · Mobile 2026/27",
  robots: { index: false },
};
export default async function Page() {
  try {
    await requireCurrentStaff();
  } catch (e) {
    if (e instanceof AuthorizationError)
      redirect("/signin?callbackUrl=%2Fstaff%2Fpiket");
    throw e;
  }
  return <Gradebook />;
}
