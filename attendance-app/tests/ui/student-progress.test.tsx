import { render, screen, cleanup, fireEvent, within } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { StudentProgress } from "../../components/student-progress";
import {
  progressCards,
  type ActivityReport,
} from "../../lib/attendance/progress";
afterEach(cleanup);
const report: ActivityReport = {
  students: [
    { rosterId: "1", fullName: "Arta Çela", groupName: "G1", githubId: "11" },
    { rosterId: "2", fullName: "Dren Test", groupName: "G2", githubId: null },
  ],
  sessions: [
    {
      id: "l",
      week: 1,
      kind: "lecture",
      title: "Ligjërata",
      state: "closed",
      groupName: "G1+G2",
    },
    {
      id: "u",
      week: 2,
      kind: "lab",
      title: "Ushtrime",
      state: "closed",
      groupName: "G2",
    },
  ],
  present: [
    { rosterId: "1", sessionId: "l" },
    { rosterId: "1", sessionId: "u" },
  ],
};
it('resets the selected card when the authenticated student changes', () => {
  const cards = progressCards(report, [], [], new Date('2026-11-12T12:00:00Z'));
  const view = render(<StudentProgress cards={cards} viewerId="1" />);
  expect(screen.getByRole('heading',{name:'Arta Çela'})).toBeTruthy();
  view.rerender(<StudentProgress cards={cards} viewerId="2" />);
  expect(screen.getByRole('heading',{name:'Dren Test'})).toBeTruthy();
  expect(screen.queryByRole('heading',{name:'Arta Çela'})).toBeNull();
});
it('does not open an arbitrary student card for a professor, even with one student', () => {
  const cards = progressCards({...report,students:[report.students[0]]}, [], [], new Date('2026-11-12T12:00:00Z'));
  render(<StudentProgress cards={cards} viewerId={null} isStaff />);
  expect(screen.queryByRole('heading',{name:'Arta Çela'})).toBeNull();
  fireEvent.click(screen.getByRole('button',{name:/Arta Çela/}));
  expect(screen.getByRole('heading',{name:'Arta Çela'})).toBeTruthy();
});
it("counts cross-group attendance, deduplicates sessions and excludes future work", () => {
  const cards = progressCards(
    { ...report, present: [...report.present, report.present[0]] },
    [
      {
        githubId: "11",
        login: "arta",
        week: 1,
        number: 1,
        url: "https://github.com/a/b/issues/1",
      },
      {
        githubId: "11",
        login: "arta",
        week: 15,
        number: 2,
        url: "https://github.com/a/b/issues/2",
      },
    ],
    [{ rosterId: "1", week: 7, score: 0, maxScore: 10 }],
    new Date("2026-09-24T12:00:00Z"),
  );
  expect(cards[0]).toMatchObject({
    lecture: 1,
    lab: 1,
    total: 2,
    submitted: 1,
    percentage: 50,
  });
  expect(cards[0].work).toHaveLength(2);
  expect(cards[0].tests?.[0].score).toBe(0);
  expect(cards[1].percentage).toBeNull();
});
it("shows own card first and searches names without accents; filters tests and registration", () => {
  const cards = progressCards(
    report,
    [],
    [{ rosterId: "1", week: 7, score: 7, maxScore: 10 }],
    new Date("2026-11-12T12:00:00Z"),
  );
  render(<StudentProgress cards={cards} viewerId="1" />);
  expect(screen.getByRole("heading", { name: "Arta Çela" })).toBeTruthy();
  expect(screen.getByText("7/10")).toBeTruthy();
  expect(screen.queryByRole("searchbox")).toBeNull();
  cleanup();
  render(<StudentProgress cards={cards} viewerId={null} isStaff />);
  fireEvent.change(screen.getByRole("searchbox"), {
    target: { value: "cela" },
  });
  expect(screen.queryByRole("button", { name: /Dren Test/ })).toBeNull();
  fireEvent.change(screen.getByLabelText("Testi i mbajtur"), {
    target: { value: "missing" },
  });
  expect(screen.getByText(/Nuk u gjet student/)).toBeTruthy();
});
it("does not mark unavailable data or unlinked profiles red", () => {
  const cards = progressCards(
    report,
    null,
    null,
    new Date("2026-11-12T12:00:00Z"),
  );
  render(<StudentProgress cards={cards} viewerId="2" />);
  expect(screen.queryByText(/Pa dorëzim/)).toBeNull();
  expect(screen.getAllByText(/E panjohur/).length).toBeGreaterThan(0);
});

it("keeps the matching Week 13 submission link on the student's own card and links materials if identity is unlinked", () => {
  const issueUrl = "https://github.com/example/course/issues/133";
  const cards = progressCards(report, [
    { githubId: "11", login: "arta", week: 13, number: 133, url: issueUrl },
  ], [], new Date("2026-12-10T12:00:00Z"));
  const view = render(<StudentProgress cards={cards} viewerId="1" />);
  expect(view.getByRole("link", { name: "Java 13 · ✓ Dorëzuar" }).getAttribute("href")).toBe(issueUrl);
  view.rerender(<StudentProgress cards={cards} viewerId="2" />);
  expect(view.queryByRole("link", { name: "Java 13 · ✓ Dorëzuar" })).toBeNull();
  expect(view.getByRole("link", { name: "Java 13 · Materialet" }).getAttribute("href"))
    .toBe("https://arbenl.github.io/lendet/2026-2027/mobile/java-13/");
  expect(view.getAllByText("GitHub i palidhur").length).toBeGreaterThan(0);
});

it("opens each week's actual work only from the corresponding student's authenticated card", () => {
  const activeReport = {
    ...report,
    viewerRosterId: "1",
    students: [report.students[0], { ...report.students[1], githubId: "12" }],
  };
  const cards = progressCards(activeReport, [
    { githubId: "11", login: "arta", week: 13, number: 48, url: "https://github.com/example/course/issues/48", repositoryUrl: "https://github.com/arta/java13" },
    { githubId: "12", login: "dren", week: 13, number: 49, url: "https://github.com/example/course/issues/49", repositoryUrl: "https://github.com/dren/java13" },
  ], [], new Date("2026-12-10T12:00:00Z"));
  render(<StudentProgress cards={cards} viewerId="1" />);
  expect(screen.getByRole("link", { name: "Hap detyrën e Javës 13" }).getAttribute("href"))
    .toBe("https://github.com/arta/java13");
  expect(cards).toHaveLength(1);
  expect(screen.queryByText(/Dren Test/)).toBeNull();
  expect(document.querySelector(".progress-roster, .progress-search")).toBeNull();
});

it("separates completed and remaining weeks on the student's own card, excluding future weeks", () => {
  const cards = progressCards({ ...report, viewerRosterId: "1" }, [
    { githubId: "11", login: "arta", week: 13, number: 48, url: "https://github.com/example/course/issues/48", repositoryUrl: "https://github.com/arta/java13" },
    { githubId: "11", login: "arta", week: 15, number: 49, url: "https://github.com/example/course/issues/49" },
  ], [], new Date("2026-12-10T12:00:00Z"));
  render(<StudentProgress cards={cards} viewerId="1" />);
  const completed = screen.getByRole("heading", { name: "Javët e dorëzuara (1)" }).nextElementSibling as HTMLElement;
  const remaining = screen.getByRole("heading", { name: "Javët që të kanë mbetur (12)" }).nextElementSibling as HTMLElement;
  expect(within(completed).getByRole("link", { name: "Hap detyrën e Javës 13" })).toBeTruthy();
  expect(within(remaining).getByRole("link", { name: "Java 12 · Materialet" })).toBeTruthy();
  expect(screen.queryByRole("link", { name: /^Java 15/ })).toBeNull();
});

it("does not count unverified weeks as remaining when GitHub is unavailable", () => {
  const cards = progressCards(report, null, [], new Date("2026-12-10T12:00:00Z"));
  render(<StudentProgress cards={cards} viewerId="1" />);
  expect(screen.queryByRole("heading", { name: /Javët që të kanë mbetur/ })).toBeNull();
  expect(screen.getByRole("link", { name: "Java 13 · Materialet" })).toBeTruthy();
  expect(screen.queryByText("Pa dorëzim të gjetur")).toBeNull();
});

it("excludes explicitly marked staff test issues from student progress", async () => {
  const { parseSubmissions } = await import("../../lib/attendance/submissions");
  expect(
    parseSubmissions([
      {
        number: 804,
        title: "[MOBILE DORËZIM] [TEST STAFI 2026/2027] Java 8",
        body: "### Java\n\nJava 8\n\n### Linku i punës në GitHub\n\nhttps://github.com/example/repo",
        html_url: "https://github.com/example/course/issues/804",
        created_at: "2026-11-05",
        user: { id: 11, login: "test" },
      },
    ]),
  ).toEqual([]);
});

it("keeps teacher-verified submission evidence distinct from an account linked for login", () => {
  const cards = progressCards(
    {
      ...report,
      students: [
        {
          ...report.students[0],
          githubId: "20",
          loginGithubId: null,
          submissionLogins: ["arta-work"],
        },
      ],
    },
    [
      {
        githubId: "20",
        login: "arta-work",
        week: 1,
        number: 1,
        url: "https://github.com/example/course/issues/1",
      },
    ],
    [],
    new Date("2026-09-17T12:00:00Z"),
  );
  expect(cards[0]).toMatchObject({
    linked: false,
    percentage: 100,
    submitted: 1,
  });
  render(<StudentProgress cards={cards} viewerId="1" />);
  expect(screen.queryByText(/Vetëm profesori/)).toBeNull();
  expect(
    screen.getByText(/Dorëzime të verifikuara nga: arta-work/),
  ).toBeTruthy();
});

it('keeps account-linking tools inside the authenticated student own card, after their identity',()=>{
 const cards=progressCards(report,[],[],new Date('2026-11-12T12:00:00Z'));
 const view=render(<StudentProgress cards={cards} viewerId="1" selfTools={<button>Lidh llogarinë time provuese</button>}/>);
 const own=view.getByRole('heading',{name:'Arta Çela'});
 const tools=view.getByRole('button',{name:'Lidh llogarinë time provuese'});
 expect(tools.closest('.identity-card')).toBe(own.closest('.identity-card'));
 expect(own.compareDocumentPosition(tools)&Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
 expect(view.queryByRole('button',{name:/Dren Test/})).toBeNull();
});

it("distinguishes credited weeks, excuses and attendance with another group",()=>{
 const cards=progressCards({...report,viewerRosterId:"1",viewerIsStaff:false,
 sessions:[...report.sessions,{...report.sessions[0],id:"exc",week:3}],
 excused:[{rosterId:"1",sessionId:"exc"}]},[],[],new Date("2026-12-25T12:00:00Z"));
 expect(cards).toHaveLength(1);
 expect(cards[0].attendance.map(s=>s.label)).toEqual(["Prani","Prani","E arsyetuar"]);
 render(<StudentProgress cards={cards} viewerId="1"/>);
 expect(screen.getAllByText("Me pikë · deri në 3")).toHaveLength(10);
 expect(screen.getAllByText("Pa pikë")).toHaveLength(5);
 expect(document.querySelector(".progress-work a")?.textContent).toContain("Java 2 ");
});
