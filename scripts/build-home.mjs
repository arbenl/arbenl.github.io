import { readFile, writeFile, access } from "node:fs/promises";
const course = "/lendet/2026-2027/mobile/",
  app = "https://aab-mobile-attendance.vercel.app/";
const icons = {
  book: "M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14",
  qr: "M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3ZM14 14h3v3h4m0-3v1m-7 2v4h3m4-1v1",
  code: "m8 6-6 6 6 6m8-12 6 6-6 6m-2-15-4 18",
  play: "M4 4h16v16H4ZM10 9l5 3-5 3Z",
  arrow: "M5 12h14m-6-6 6 6-6 6",
  go: "m9 6 6 6-6 6",
  chart: "M4 20V10m6 10V4m6 16v-7m5 7H2",
  check: "M3 5h18v16H3ZM7 3v4m10-4v4M3 10h18M9 15l2 2 4-4",
  file: "M6 3h8l5 5v13H6ZM14 3v6h5M9 13h7m-7 4h5",
  send: "M3 10 21 3l-7 18-3-8-8-3Zm8 3L21 3",
  user: "M5 21v-2a7 6 0 0 1 14 0v2M8 7a4 4 0 1 0 8 0 4 4 0 1 0-8 0",
  cap: "m2 9 10-5 10 5-10 5L2 9Zm4 3v5q6 5 12 0v-5m4-3v7",
  menu: "M3 6h18M3 12h18M3 18h18",
  screen: "M3 4h18v13H3Zm9 13v4m-4 0h8",
  calendar: "M3 5h18v16H3ZM7 3v4m10-4v4M3 10h18M8 15h1m5 0h1",
};
const i = (k) =>
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
  icons[k] +
  '"/></svg>';
// Pre-render Albanian dates even for browsers without the Albanian locale.
function dateLabel(iso) {
  const date = new Date(iso + "T12:00:00Z");
  const day = [
    "E diel",
    "E hënë",
    "E martë",
    "E mërkurë",
    "E enjte",
    "E premte",
    "E shtunë",
  ][date.getUTCDay()];
  const month =
    "janar shkurt mars prill maj qershor korrik gusht shtator tetor nëntor dhjetor".split(
      " ",
    )[date.getUTCMonth()];
  return `${day}, ${date.getUTCDate()} ${month} ${date.getUTCFullYear()}`;
}
const esc = (text) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;");
const item = (icon, title, caption, url, tone = "") =>
  `<a class="row" href="${esc(url)}"><span class="icon ${tone}">${i(icon)}</span><span><b>${esc(title)}</b><small>${esc(caption)}</small></span>${i("go")}</a>`;
const action = (icon, text, url, primary = false) =>
  `<a class="btn${primary ? " primary" : ""}" href="${esc(url)}">${i(icon)}${text}</a>`;
const classroom = "https://aab-rideshare-classroom.vercel.app/staff";
const repo =
  "https://github.com/arbenl/arbenl-mobile-assignments-2026-2027/issues";
const teacherTools =
  item("check", "Lista e të pranishmëve", "Zgjidh orën · Printo PDF", app + "staff/prania") +
  item(
    "chart",
    "Raporti i pikëve",
    "Ushtrimet, vijueshmëria dhe vlerësimet",
    app + "staff/piket",
  ) +
  item(
    "check",
    "Regjistri i vijueshmërisë",
    "Pjesëmarrja sipas javës",
    app + "staff/report",
    "blue",
  ) +
  item(
    "file",
    "Kollokviumet",
    "Seancat dhe rezultatet",
    "#kolokviumi-2",
    "pink",
  );
const studentTools =
  item("chart", "Pikët e mia", "Ushtrimet, kolokviumet dhe prezantimi", app + "progress?view=piket") +
  item(
    "check",
    "Vijueshmëria ime",
    "Ligjëratat dhe ushtrimet",
    app + "progress?view=vijueshmeria",
    "blue",
  ) +
  item(
    "file",
    "Detyrat e mia",
    "Të dorëzuara, të mbetura dhe për kontroll",
    app + "progress?view=detyrat",
    "pink",
  );
const staffActions =
  action("qr", "Hap orën", app + "staff#course-qr-title", true) +
  action("screen", "RideShare", classroom);
const extraTools = `<details id="kolokviumi-2"><summary>Kollokviumet dhe rezultatet</summary>
<a href="${app}staff/colloquium?test=2">Kollokviumi II</a>
<a href="${app}staff/colloquium/preview?test=2">Provo privatisht</a>
<a href="${app}staff/colloquium">Kollokviumi I</a></details>`;
const fallback =
  item(
    "book",
    "Të gjitha materialet",
    "Ligjëratat dhe ushtrimet",
    course + "#javet",
    "blue",
  ) +
  item(
    "file",
    "Udhëzuesi i dorëzimeve",
    "Hapat dhe kriteret e vlerësimit",
    course + "dorezimet.html",
  ) +
  item(
    "calendar",
    "RideShare · Demo Day",
    "Eksperimenti në klasë",
    course + "#rideshare-klasa",
    "gold",
  );
async function resources(w, prof) {
  if (w.published === false) return fallback;
  let rows = "";
  if (w.lectureUrl)
    rows += item(
      prof ? "screen" : "book",
      prof ? "Ligjërata në projektor" : "Ligjërata",
      w.week === 14
        ? "Next.js dhe cikli i kërkesës"
        : "Materialet e javës " + w.week,
      w.lectureUrl,
      "blue",
    );
  if (w.labUrl)
    rows += item(
      "code",
      prof ? "Ushtrimet në projektor" : "Ushtrimet",
      prof ? "Udhëzimet për grupin" : "Udhëzuesi praktik dhe detyrat",
      prof ? w.weekUrl + "prezantimi-ushtrimeve.html" : w.labUrl,
    );
  if (w.week === 15)
    return (
      item("book", "Demo Day", "Mbrojtja individuale", w.weekUrl, "blue") +
      item(
        "code",
        "Ushtrimet",
        "Udhëzuesi praktik",
        w.weekUrl + "ushtrimet.html",
      ) +
      item(
        "play",
        "RideShare në klasë",
        "Orari dhe hyrja",
        prof ? classroom : course + "#rideshare-klasa",
        "gold",
      )
    );
  for (const path of ["demo.html", "demo/", "demonstrimi.html"]) {
    try {
      await access(
        w.weekUrl.slice(1) + path + (path.endsWith("/") ? "index.html" : ""),
      );
    } catch {
      continue;
    }
    rows += item(
      "play",
      "Demonstrimi RideShare",
      w.week === 14 ? "Tri raste interaktive" : "Hap demonstrimin e javës",
      w.weekUrl + path,
      "gold",
    );
    break;
  }
  return rows || fallback;
}
export function portalHeader(active,prof=false,home="/"){
  const links=[[home,"Ballina"],["/lendet/","Lëndët"],["/vitet/2025-2026/","Arkiva"],["/profili.html","Profili"]];
  const onHome=active==="Ballina";
  return `<header><nav aria-label="Navigimi kryesor"><img src="/img/aab_logo_transparent.png" alt="Kolegji AAB">
 ${links.map(([url,label])=>`<a class="${label===active?'selected ':''}desktop" href="${url}"${label===active?' aria-current="page"':''}>${label}</a>`).join('')}
 <div class="tabs"><a href="/" ${onHome&&!prof?'aria-current="page"':""}>${i("cap")}Student</a><a href="/profesor.html" ${prof?'aria-current="page"':""}>${i("user")}Profesor</a></div>
 ${onHome?`<a href="/lendet/" class="mobile menu" aria-label="Menuja" data-open="menu">${i("menu")}</a>`:""}</nav></header>`;
}

export async function buildHome(weeks, plan, assetUrl) {
  const svg = await readFile("templates/rideshare.svg", "utf8");
  for (const prof of [false, true]) {
    const role = prof ? "profesorit" : "studentit",
      home = prof ? "/profesor.html" : "/";
    const templates = await Promise.all(
      weeks.map(async (w) => {
        const actions = prof
          ? staffActions
          : (w.published === false
              ? ""
              : action(
                  "send",
                  "Dorëzo detyrën",
                  repo +
                    "/new?template=mobile-submission.yml&week=Java%20" +
                    w.week,
                  true,
                )) + action("book", "Hap javën", w.weekUrl);
        const caption = prof
          ? "Përgatit orën me RideShare në Next.js."
          : "RideShare në Next.js · " +
            (plan.weeks[w.week - 1].graded
              ? "Deri në 3 pikë"
              : "Pa pikë ushtrimesh");
        return `<template data-week="${w.week}" data-date="${w.date}">
 <div><div class="date"><span class="badge">Java ${w.week}</span><time datetime="${w.date}">${dateLabel(w.date)}</time></div><h2>${esc(w.title)}</h2>
 <p>${w.published === false ? "Materialet ende nuk janë publikuar." : caption}</p><div class="actions">${actions}</div></div>
 <div>${await resources(w, prof)}</div></template>`;
      }),
    );
    const html = `<!doctype html><html lang="sq"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none'; base-uri 'self'">
 <title>Hapësira e ${role} · Arben Lila · AAB</title>
 <link rel="icon" href="/img/aab_logo.png"><link rel="stylesheet" href="${await assetUrl("home.css")}">
 <script src="${await assetUrl("catalog.js")}" defer></script><script type="module" src="${await assetUrl("home.mjs")}"></script></head>
 <body class="${prof ? "prof" : "student"}"><a class="skip" href="#main">Kalo te përmbajtja</a>
${portalHeader("Ballina",prof,home)}
 <main id="main" data-zone="${plan.timezone}"><div class="flex" id="mobile-2026-2027"><div><div class="eyebrow">Hapësira e ${role} &nbsp; / &nbsp; 2026–2027</div><h1>Programimi për Pajisje Mobile</h1></div><a class="btn desktop" href="/lendet/">${i("book")}Ndërro lëndën</a></div>
${prof ? `<a class="pin-home" href="${app}staff#course-qr-title">${i("qr")} Hap orën dhe kodin <small>Ligjërata dhe ushtrime · G1 dhe G2</small></a>` : `<a class="pin-home" href="${app}check-in">${i("qr")} Regjistro praninë <small>Kodi 4-shifror · 2 minuta</small></a><a class="staff-hours-link" href="${app}staff#course-qr-title">Profesor · Hap orën dhe kodin →</a>`}
 <section class="hero">${svg}<div id="focus"><span class="badge">2026/2027</span><h2>Kalendari i lëndës</h2><p>Ligjëratat, ushtrimet dhe rezultatet</p><div class="actions">${prof ? staffActions : action("book", "Hap lëndën", course, true) + action("send", "Dorëzimet", course + "dorezimet.html")}</div></div></section>
 <div class="grid"><section class="panel"><div class="head"><h3>${prof ? "Materialet për orën" : "Materialet e javës"}</h3><a class="link" href="${course}#javet" data-open="weeks">15 javët ${i("arrow")}</a></div>
 <div id="materials">${fallback}</div></section>
 <section class="panel"><div class="head"><h3>${prof ? "Menaxhimi i klasës" : "Karta ime"}</h3></div>${prof ? teacherTools : studentTools}</section></div>
 <section class="panel weeks"><div class="head"><h3>Javët e semestrit</h3><a class="link" href="${course}syllabusi-2026-2027.html">Syllabusi ${i("arrow")}</a></div>
 <div class="numbers">${weeks.map((w) => `<a href="${w.weekUrl}" aria-label="Java ${w.week} · ${esc(w.title)}">${w.week}</a>`).join("")}</div>
 ${prof ? extraTools : ""}</section>
 <footer><a href="${course}">Faqja e lëndës</a><a href="${course}dorezimet.html">Si dorëzoj?</a><a href="${course}#kolokviumi-2">Kollokviumet dhe rezultatet</a><a href="${app}report">Raporti javor</a><a href="${course}#rideshare-klasa">RideShare · Demo Day</a></footer></main>
 <dialog id="weeks" aria-label="Javët e semestrit"><div class="head"><h3>Javët e semestrit</h3><button aria-label="Mbyll">✕</button></div>${weeks.map((w) => item("calendar", "Java " + w.week, w.title, w.weekUrl) + (prof && w.labUrl ? `<a class="guide" href="${w.labUrl}">Udhëzuesi i ushtrimeve · Java ${w.week}</a>` : "")).join("")}</dialog>
 <dialog id="menu" aria-label="Menuja"><div class="head"><h3>Portali i lëndëve</h3><button aria-label="Mbyll">✕</button></div>${item("book", "Lëndët", "Kërko sipas vitit", "/lendet/") + item("calendar", "Arkiva", "2025/2026", "/vitet/2025-2026/") + item("user", "Profili", "Prof. Arben Lila", "/profili.html")}</dialog>
 ${templates.join("\n")}</body></html>`;
    await writeFile(prof ? "profesor.html" : "index.html", html);
  }
}
