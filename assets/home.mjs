import { getCourseMoment } from "./course-lifecycle.mjs";
const templates = [...document.querySelectorAll("template[data-week]")];
const timeZone = document.querySelector("main").dataset.zone;
const weeks = templates.map((t) => ({
  week: Number(t.dataset.week),
  date: t.dataset.date,
}));
const focus = document.querySelector("#focus"),
  materials = document.querySelector("#materials");
const initial = [[...focus.children], ...materials.children];
let current;
function update() {
  const { nextWeek } = getCourseMoment({ timeZone, weeks });
  if (current === nextWeek) return;
  current = nextWeek;
  document.querySelectorAll(".numbers a").forEach((a, j) => {
    const active = nextWeek?.week === j + 1;
    a.classList.toggle("current", active);
    if (active) a.setAttribute("aria-current", "step");
    else a.removeAttribute("aria-current");
  });
  if (!nextWeek) {
    focus.replaceChildren(...initial[0]);
    materials.replaceChildren(...initial.slice(1));
    document.querySelector(".grid h3").textContent = "Materialet e semestrit";
    return;
  }
  const [banner, links] =
    templates[nextWeek.week - 1].content.cloneNode(true).children;
  focus.replaceChildren(banner);
  materials.replaceChildren(...links.children);
}
update();
setInterval(update, 60000);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) update();
});
for (const a of document.querySelectorAll("[data-open]")) {
  const dlg = document.getElementById(a.dataset.open);
  a.onclick = (e) => {
    if (!dlg.showModal || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    dlg.showModal();
    dlg.scrollTop = 0;
  };
  dlg.querySelector("button").onclick = () => dlg.close();
}
