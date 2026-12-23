import {
  test,
  expect,
  type APIRequestContext,
  type Page,
} from "@playwright/test";
import postgres from "postgres";
import type { Command, View } from "../../lib/ride";
const db = postgres(process.env.DATABASE_URL!, { max: 1, onnotice: () => {} });
const site = process.env.E2E_BASE_URL!;
const baseURL = site.replace("127.0.0.1", "localhost");
const headers = { origin: site };
async function post(client: APIRequestContext, cmd: Command, expected = 200) {
  const response = await client.post("/api/ride", { data: cmd, headers });
  if (response.status() !== expected)
    throw Error(
      cmd.action +
        " " +
        response.status() +
        " " +
        (await response.text()).slice(0, 100),
    );
  return (await response.json()) as View;
}
async function view(client: APIRequestContext) {
  const res = await client.get("/api/ride");
  expect(res.status()).toBe(200);
  return (await res.json()) as View;
}
async function phase<T>(
  name: string,
  n: number,
  action: (i: number) => Promise<T>,
) {
  const start = Date.now(),
    times: number[] = [];
  const out = await Promise.all(
    Array.from({ length: n }, async (_, i) => {
      const t = Date.now();
      const result = await action(i);
      times.push(Date.now() - t);
      return result;
    }),
  );
  times.sort((a, b) => a - b);
  console.log(
    name,
    n,
    "p50",
    times[Math.ceil(n * 0.5) - 1],
    "p95",
    times[Math.ceil(n * 0.95) - 1],
    "max",
    times[n - 1],
    "total",
    Date.now() - start,
  );
  return out;
}
test.afterAll(() => db.end());
test("ride15 simultaneous class with authenticated profiles and a projected board", async ({
  page,
  playwright,
  browser,
}, info) => {
  test.setTimeout(160000);
  await db`truncate users,semesters,request_limits restart identity cascade`;
  const staff = await playwright.request.newContext({ baseURL });
  expect(
    (
      await staff.post("/api/test/session", { data: { persona: "professor" } })
    ).status(),
  ).toBe(200);
  expect((await staff.post("/api/admin/bootstrap")).status()).toBe(201);
  expect((await staff.post("/api/admin/course-setup")).status()).toBe(200);
  await page.goto("/");
  await page.evaluate(() =>
    fetch("/api/test/session", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ persona: "professor" }),
    }).then((r) => r.status),
  );
  await page.goto("/staff/qr?week=15&kind=lab&group=G1");
  const token = await page.locator(".pin-display strong").innerText();
  const clients = await Promise.all(
    Array.from({ length: 150 }, () =>
      playwright.request.newContext({ baseURL }),
    ),
  );
  const fresh = await browser.newPage({
    viewport: { width: 375, height: 812 },
  });
  const snap = async (tab: Page, file: string) => {
    await tab.screenshot({
      path: info.outputPath(file + ".png"),
      fullPage: true,
    });
    expect(
      await tab.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  };
  try {
    await fresh.goto("/rideshare");
    await expect(fresh.getByText("Hyr në RideShare")).toBeVisible();
    await snap(fresh, "welcome");
    expect((await clients[0].get("/api/ride")).status()).toBe(401);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/staff/rideshare");
    await page.getByRole("button", { name: /Fillo raundin/ }).click();
    await expect(page.getByText("Klasa në lëvizje")).toBeVisible();
    const round = (await view(staff)).round!.id;
    await phase("login", 150, async (i) => {
      const c = clients[i];
      const csrf = await (await c.get("/api/auth/csrf")).json();
      const result = await c.post("/api/auth/callback/classroom", {
        form: {
          csrfToken: csrf.csrfToken,
          json: "true",
          token,
          week: "15",
          email: "synthetic" + i + "@example.test",
          firstName:
            i === 0
              ? "Dritoni"
              : i === 30
                ? "Arta"
                : [
                    "Mira",
                    "Dren",
                    "Era",
                    "Art",
                    "Dita",
                    "Blerim",
                    "Elira",
                    "Vesa",
                    "Valon",
                    "Adel",
                  ][i % 10],
          lastName: "Demo " + (i + 1),
          studentId: "SYN-" + (1000 + i),
          groupName: i % 2 ? "G2" : "G1",
        },
      });
      if (!result.ok())
        throw Error(
          "Login " +
            result.status() +
            " " +
            (await result.text()).slice(0, 100),
        );
    });
    await post(clients[0], { action: "stop", round }, 403);
    await phase("open", 150, (i) => view(clients[i]));
    const joined = await phase("join", 150, (i) =>
      post(clients[i], {
        action: "join",
        round,
        capacity: i < 30 ? 4 : 0,
        area: i % 6,
      }),
    );
    const pid = (i: number) => joined[i].player!;
    expect(new Set(joined.map((x) => x.player)).size).toBe(150);
    const student = await browser.newPage({
      baseURL,
      storageState: await clients[30].storageState(),
      viewport: { width: 390, height: 844 },
    });
    const driver = await browser.newPage({
      baseURL,
      storageState: await clients[0].storageState(),
      viewport: { width: 390, height: 844 },
    });
    await student.goto("/rideshare");
    await driver.goto("/rideshare");
    await expect(student.getByText(/Shoferë me vende/)).toBeVisible();
    await snap(student, "choose");
    await student.getByRole("searchbox").fill("Dritoni");
    await student
      .locator(".rd-row")
      .filter({ hasText: "Dritoni" })
      .getByRole("button")
      .click();
    await expect(student.getByText("Në pritje të shoferit")).toBeVisible();
    await expect(driver.getByRole("button", { name: "Prano" })).toBeVisible();
    await snap(driver, "driver");
    await post(clients[30], { action: "request", round, target: pid(1) }, 409);
    await post(
      clients[0],
      { action: "switch", round, capacity: 0, area: 0 },
      409,
    );
    const limited = await view(clients[31]);
    expect(JSON.stringify(limited)).not.toContain("Arta Demo 31");
    expect(limited.round!.events).toHaveLength(0);
    expect(limited.round).not.toHaveProperty("members");
    await driver.getByRole("button", { name: "Prano" }).click();
    await expect(student.getByText("Vendi është i yti.")).toBeVisible();
    await snap(student, "booked");
    await post(clients[30], { action: "cancel", round, target: pid(0) });
    await post(clients[30], { action: "request", round, target: pid(0) });
    await post(clients[0], { action: "reject", round, target: pid(30) });
    await student.close();
    await driver.close();
    const ask = (i: number) =>
      post(clients[i + 30], { action: "request", round, target: pid(i % 30) });
    const accept = (i: number) =>
      post(clients[i % 30], { action: "accept", round, target: pid(i + 30) });
    await phase("requests", 120, ask);
    await phase("accept-first", 60, accept);
    await page.reload();
    await expect(page.getByText("Klasa në lëvizje")).toBeVisible();
    await page.screenshot({ path: info.outputPath("projector.png") });
    await snap(page, "board");
    await page.getByRole("button", { name: "G2", exact: true }).click();
    await expect(page.getByText(/75 pjesëmarrës/)).toBeVisible();
    await page.getByRole("button", { name: "G1 + G2", exact: true }).click();
    await page.getByRole("searchbox").fill("Dritoni");
    await expect(
      page.locator(".rd-lane").first().getByText("Dritoni Demo 1"),
    ).toBeVisible();
    await page.getByRole("searchbox").clear();
    await page.setViewportSize({ width: 375, height: 812 });
    await snap(page, "board-small");
    await page.setViewportSize({ width: 1440, height: 900 });
    await Promise.all([
      phase("accept-last", 60, (i) => accept(i + 60)),
      phase("refresh", 150, (i) => view(clients[i])),
    ]);
    const end = (await view(staff)).round!;
    expect(end.people.filter((p) => p.status === "accepted")).toHaveLength(120);
    for (let j = 0; j < 30; j++)
      expect(end.people.filter((p) => p.driver === pid(j))).toHaveLength(4);
    expect((await view(clients[30])).round!.people).toHaveLength(2);
    await post(staff, { action: "stop", round });
    expect((await view(clients[30])).round).toBeNull();
    const next = (await post(staff, { action: "start", scope: "G2" })).round!
      .id;
    expect((await view(clients[0])).round).toBeNull();
    await post(
      clients[0],
      { action: "join", round: next, area: 0, capacity: 1 },
      409,
    );
    await post(
      clients[1],
      { action: "join", round, area: 0, capacity: 1 },
      409,
    );
    await post(clients[1], {
      action: "join",
      round: next,
      area: 0,
      capacity: 1,
    });
    const competition = await phase("race-requests", 50, (i) =>
      post(clients[3 + i * 2], {
        action: "join",
        round: next,
        capacity: 0,
        area: 0,
      }).then((x) =>
        post(clients[3 + i * 2], {
          action: "request",
          round: next,
          target: 1,
        }).then(() => x.player!),
      ),
    );
    const results = await Promise.all(
      competition.map((target) =>
        clients[1].post("/api/ride", {
          headers,
          data: { action: "accept", round: next, target },
        }),
      ),
    );
    expect(results.filter((r) => r.status() === 200)).toHaveLength(1);
    expect(results.filter((r) => r.status() === 409)).toHaveLength(49);
    expect(
      (await view(staff)).round!.people.filter((p) => p.status === "accepted"),
    ).toHaveLength(1);
    await post(staff, { action: "stop", round: next });
  } finally {
    await staff.dispose();
    await fresh.close();
    await Promise.all(clients.map((c) => c.dispose()));
  }
});
