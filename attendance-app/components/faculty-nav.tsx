import Image from "next/image";
import Link from "next/link";
import { Icon } from "./dashboard-icon";

const routes = [
  ["/staff","Ora","qr"],
  ["/staff/piket","Pikët","chart"],
  ["/staff/report","Vijueshmëria","check"],
  ["/progress","Regjistri","user"],
];
export function FacultyNav({active}:{active:string}){
  return <nav className="faculty-nav" aria-label="Mjetet e profesorit">
    <a className="faculty-brand" href="https://arbenl.github.io/profesor.html" aria-label="Ballina e profesorit">
      <Image unoptimized src="/aab_logo_transparent.png" alt="Kolegji AAB" width={134} height={27}/>
      <span>Profesori · Mobile</span>
    </a>
    <div>{routes.map(([href,label,icon])=><Link key={href} href={href} aria-current={active===href?"page":undefined}><Icon name={icon}/>{label}</Link>)}</div>
  </nav>
}
