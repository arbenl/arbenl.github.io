import { test, expect, type APIRequestContext } from "@playwright/test";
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
test.afterAll(() => db.end());
test("RideShare invitation accepts visitors only for the selected round", async ({
  page,
  playwright,
  browser,
}) => {
  test.setTimeout(60000);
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

  await post(staff, { action: "start", scope: "both" });
  const original = (await view(staff)).round!.id;
  await page.goto("/staff/rideshare/test");
  await page.getByRole("button", { name: /Prova teknike/ }).click();
  const code = (await page.getByText(/Kodi RideShare ·/).innerText()).slice(-8);
  const round = (await (await staff.get("/api/ride?practice=1")).json()).round
    .id;
  const guest = await browser.newPage({
    baseURL,
    viewport: { width: 390, height: 844 },
  });
  await guest.goto("/rideshare");
  await guest.getByText("Hyr me një emër të ri").click();
  await guest.locator("[name=name]").fill("Dritoni");
  await guest.locator("[name=code]").fill(code);
  await guest.getByText("Hyr si vizitor").click();
  await expect(guest.getByText("Si do të udhëtosh?")).toBeVisible();
  await guest.getByRole("button", { name: "Shofer", exact: true }).click();
  await guest.getByText(/Ofro vende →/).click();
  await expect(guest.getByText("3 nga 3 të lira")).toBeVisible();
  expect((await view(guest.request)).round).not.toHaveProperty("invite");
  await post(guest.request, { action: "stop", round }, 403);
  await page.getByText("Mbyll provën").click();
  await expect(page.getByText(/Prova teknike ·/)).toBeVisible();
  expect((await view(staff)).round!.id).toBe(original);
  await post(staff, { action: "stop", round: original });
  expect((await guest.request.get("/api/ride")).status()).toBe(401);
  await guest.close();
  await staff.dispose();
});
