import Ride from "./ride";
import "./ride.css";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "RideShare · AAB | Java 15",
  robots: { index: false },
};
export default function Page() {
  return <Ride />;
}
