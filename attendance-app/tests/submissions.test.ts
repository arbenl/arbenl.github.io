import { afterEach, describe, expect, it, vi } from "vitest";
import {
  loadSubmissions,
  parseSubmissions,
  mapSubmissionAccounts,
  type SubmissionIssue,
} from "../lib/attendance/submissions";

function issue(number: number, week = 3, userId = 100): SubmissionIssue {
  return {
    number,
    title: "[MOBILE DORËZIM]",
    body: `### Java\n\nJava ${week}\n\n### Linku i punës në GitHub\n\nhttps://github.com/student/project`,
    html_url: `https://github.com/arbenl/arbenl-mobile-assignments-2026-2027/issues/${number}`,
    created_at: "2026-10-01T12:00:00Z",
    user: { id: userId, login: `student${userId}` },
  };
}
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});
describe("weekly submissions", () => {
  it("deduplicates by stable author ID and week, retains latest link, and supports the previous week 2 form", () => {
    const legacy = {
      ...issue(4),
      title: "[MOBILE J02] RideShare",
      body: "### Linku i punës në GitHub\n\nhttps://github.com/student/project",
    };
    const rows = parseSubmissions([
      issue(3),
      issue(1),
      issue(2, 2),
      legacy,
      issue(6, 3, 200),
      { ...issue(10), pull_request: {} },
      { ...issue(11), created_at: "2025-10-01" },
      issue(12, 16),
      { ...issue(13), body: "### Java\n\nJava 3" },
    ]);
    expect(rows.map((r) => [r.githubId, r.week, r.number])).toEqual([
      ["100", 3, 3],
      ["100", 2, 4],
      ["200", 3, 6],
    ]);
  });
  it("reads the work URL from that week's submission form and keeps the issue if the URL is untrusted", () => {
    const work = issue(13, 13);
    const [valid, invalid] = parseSubmissions([
      { ...work, body: work.body!.replace("https://github.com/student/project", "[RideShare](https://github.com/student/java13.git)") },
      { ...issue(14, 12), body: issue(14, 12).body!.replace("https://github.com/student/project", "https://github.com.evil.test/student/project") },
    ]);
    expect(valid).toMatchObject({
      week: 13, githubId: "100", url: work.html_url, repositoryUrl: "https://github.com/student/java13",
    });
    expect(invalid).toMatchObject({ week: 12, url: issue(14, 12).html_url });
    expect(invalid.repositoryUrl).toBeUndefined();
  });
  it("reads all pages including closed issues, with more than 30 authors", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify(
            Array.from({ length: 100 }, (_, i) => issue(i + 1, 3, i + 100)),
          ),
          { headers: { link: '<https://api.github.com/next>; rel="next"' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify([issue(101, 3, 300)])),
      );
    expect(await loadSubmissions()).toHaveLength(101);
    expect(fetchMock.mock.calls[0][0]).toContain(
      "https://api.github.com/repos/arbenl/arbenl-mobile-assignments-2026-2027/issues?state=all",
    );
    expect(fetchMock.mock.calls[1][0]).toContain("page=2");
  });
  it("reads the public submission repository using server OAuth credentials when configured", async () => {
    vi.stubEnv("GITHUB_ID", "test-course-client");
    vi.stubEnv("GITHUB_SECRET", "test-course-secret");
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify([issue(1, 13)])),
    );
    expect(await loadSubmissions()).toMatchObject([{ week: 13, githubId: "100" }]);
    expect(fetchMock.mock.calls[0][0]).toMatch(/^https:\/\/api\.github\.com\/repos\//);
    expect(fetchMock.mock.calls[0][1]).toMatchObject({
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Basic ${Buffer.from("test-course-client:test-course-secret").toString("base64")}`,
      },
      redirect: "error",
    });
  });
  it("fails the whole read when a later page is unavailable, rather than reporting missing work", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify([issue(1)]), {
          headers: { link: '<https://api.github.com/next>; rel="next"' },
        }),
      )
      .mockResolvedValueOnce(new Response("unavailable", { status: 429 }));
    await expect(loadSubmissions()).rejects.toThrow("could not be loaded");
  });
});

it("maps teacher-verified submission accounts to the existing profile and deduplicates weeks", () => {
  const items = [
    {
      githubId: "281168996",
      login: "ilda-sh",
      week: 6,
      number: 600,
      url: "https://github.com/example/course/issues/600",
    },
    {
      githubId: "333398587",
      login: "ildasheholli",
      week: 6,
      number: 647,
      url: "https://github.com/example/course/issues/647",
    },
    {
      githubId: "333398587",
      login: "ildasheholli",
      week: 5,
      number: 551,
      url: "https://github.com/example/course/issues/551",
    },
  ];
  const mapped = mapSubmissionAccounts(items, [
    { githubId: "281168996", submissionGithubIds: ["333398587"] },
  ]);
  expect(mapped).toHaveLength(2);
  expect(mapped.find((s) => s.week === 6)).toMatchObject({
    githubId: "281168996",
    number: 647,
  });
  expect(mapped.every((s) => s.githubId === "281168996")).toBe(true);
  expect(() =>
    mapSubmissionAccounts(items, [
      { githubId: "281168996", submissionGithubIds: ["333398587"] },
      { githubId: "another", submissionGithubIds: ["333398587"] },
    ]),
  ).toThrow("Ambiguous");
});

it("preserves the opaque GitHub cursor past the offset limit and keeps the repository URL fixed",async()=>{
 const fetcher=vi.spyOn(globalThis,'fetch').mockResolvedValueOnce(Response.json([issue(11)],{headers:{link:'<https://api.github.com/repositories/123/issues?page=2&after=abc%2B%3D>; rel="next"'}})).mockResolvedValueOnce(Response.json([issue(12,5)]));
 expect(await loadSubmissions()).toHaveLength(2);
 const target=new URL(String(fetcher.mock.calls[1][0]));
 expect(target.pathname).toBe('/repos/arbenl/arbenl-mobile-assignments-2026-2027/issues');
 expect(target.searchParams.get('after')).toBe('abc+=');
});
