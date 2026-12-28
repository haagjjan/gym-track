import { expect, test } from "@playwright/test";

/** Exercises the person has done lead the picker and the library, with their set count. */
test.setTimeout(90_000);
test.use({ actionTimeout: 15_000 });

test("puts done exercises first and finds a muscle region by name", async ({ page }) => {
  const username = `hist_${Date.now()}${process.pid}`;

  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto("/signup");
  await page.locator('form[data-hydrated="true"]').waitFor();
  await page.getByLabel(/Email address/i).fill(`${username}@example.com`);
  await page.getByLabel(/^Username$/i).fill(username);
  await page.getByLabel(/^Password \(at least 10 characters\)$/i).fill("history-passphrase-1");
  await page.getByLabel(/at least 18 and live in Switzerland/i).check();
  await page.getByLabel(/I accept the Terms/i).check();
  await page.getByRole("button", { name: "CREATE ACCOUNT" }).click();
  await page.getByRole("region", { name: "Try the example" }).getByRole("button", { name: "Not now", exact: true }).click();
  await page.getByRole("dialog", { name: "Device storage choice" }).getByRole("button", { name: "Save settings on this device" }).click();

  await page.goto("/workout");
  await page.getByRole("button", { name: "Start empty workout", exact: true }).click();
  await page.getByRole("button", { name: "Add exercises" }).click();
  const picker = page.getByRole("dialog", { name: "Choose exercises" });
  await expect(picker.getByRole("button", { name: /Ab Roller/ })).toBeVisible();
  await expect(picker.getByRole("heading", { name: "Your exercises" })).toHaveCount(0);
  await picker.getByRole("searchbox", { name: "Search exercises" }).fill("sidedelts");
  await picker.getByRole("button", { name: /^Cable Lateral Raise/ }).click();
  await page.getByRole("button", { name: "Add selected exercises (1)" }).click();
  await page.getByRole("button", { name: "Add set" }).click();
  await page.getByRole("button", { name: "Save set" }).click();
  await expect(page.getByRole("button", { name: /^Set 1:/ })).toBeVisible();

  await page.getByRole("button", { name: "Finish workout", exact: true }).click();
  await page.getByRole("button", { name: "Tap again to finish", exact: true }).click();
  await expect(page.getByText("Workout complete")).toBeVisible();

  await page.goto("/workouts/exercises");
  await expect(page.getByRole("heading", { name: "Your exercises" })).toBeVisible();
  await expect(page.getByRole("listitem").first()).toContainText("Cable Lateral Raise");
  await expect(page.getByRole("listitem").first()).toContainText("1 set, last done today");
  await expect(page.getByRole("heading", { name: "Other exercises" })).toBeVisible();

  const rows = page.getByRole("main").getByRole("listitem");
  const before = await rows.count();
  await page.getByRole("button", { name: "Load more exercises" }).click();
  await expect.poll(() => rows.count()).toBeGreaterThan(before);

  await page.getByRole("searchbox", { name: "Search exercises" }).fill("side delts");
  await expect(page.getByRole("heading", { name: "Your exercises" })).toHaveCount(0);
  await expect(page.getByRole("listitem").first()).toContainText("Cable Lateral Raise");
});
