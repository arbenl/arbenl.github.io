import { test, expect } from "@playwright/test";
test("projector demo runs without class data and fits 40 names", async ({
  page,
}) => {
  let api = 0;
  page.on("request", (r) => {
    if (r.url().includes("/api/ride")) api++;
  });
  await page.goto("/rideshare/demo");
  await page.getByRole("button", { name: /Pauzë/ }).click();
  const stage = async (name: string) =>
    page.locator(".rs-cinema nav button").filter({ hasText: name }).click();
  await stage("Shoferët");
  await expect(page.locator(".rs-person")).toHaveCount(0);
  await stage("Udhëtarët");
  await expect(page.locator(".rs-driver")).toHaveCount(10);
  await stage("Kërkesat");
  await expect(page.locator(".rs-person")).toHaveCount(30);
  await expect(page.locator(".waiting").first()).toBeVisible();
  await stage("Vendimet");
  await expect(page.locator(".refused").first()).toBeVisible();
  await stage("Riprovo");
  await expect(page.locator(".accepted")).toHaveCount(27);
  await stage("Nisja");
  await expect(page.locator(".accepted")).toHaveCount(30);
  await expect
    .poll(() =>
      page
        .locator(".rs-auto")
        .first()
        .evaluate((e) => parseFloat(e.style.left)),
    )
    .toBeGreaterThan(0);
  await stage("Mbërritja");
  await expect(page.locator('[data-arrived="true"]')).toHaveCount(10);
  for (const [width, height] of [
    [1024, 768],
    [1280, 720],
    [1366, 768],
    [1920, 1080],
  ]) {
    await page.setViewportSize({ width, height });
    expect(
      await page.evaluate(() => [
        document.documentElement.scrollWidth,
        document.documentElement.scrollHeight,
      ]),
    ).toEqual([width, height]);
  }
  expect(api).toBe(0);
});
