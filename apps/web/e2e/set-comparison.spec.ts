import { expect, test, type Page } from "@playwright/test";

/** Warm-ups don't count as sets, and the card lists last time's working sets. */
test.setTimeout(90_000);
test.use({ actionTimeout: 15_000 });

async function startWithBench(page: Page): Promise<void> {
  await page.goto("/workout");
  await page.getByRole("button", { name: "Start empty workout", exact: true }).click();
  await page.getByRole("button", { name: "Add exercises" }).click();
  const picker = page.getByRole("dialog", { name: "Choose exercises" });
  await picker.getByRole("searchbox", { name: "Search exercises" }).fill("Bench Press");
  await picker.getByRole("button", { name: /^Bench Press\b/ }).first().click();
  await page.getByRole("button", { name: "Add selected exercises (1)" }).click();
}

async function addSet(page: Page, type: "Working" | "Warm-up", weight: string): Promise<void> {
  await page.getByRole("button", { name: "Add set" }).click();
  await page.getByRole("radio", { name: type }).click();
  await page.locator('input[inputmode="decimal"]').first().fill(weight);
  await page.getByRole("button", { name: "Save set" }).click();
  await expect(page.getByRole("button", { name: "Add set" })).toBeVisible();
}

test("shows last time's working sets and starts from fresh values", async ({ page }) => {
  const username = `cmp_${Date.now()}${process.pid}`;
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/signup");
  await page.locator('form[data-hydrated="true"]').waitFor();
  await page.getByLabel(/Email address/i).fill(`${username}@example.com`);
  await page.getByLabel(/^Username$/i).fill(username);
  await page.getByLabel(/^Password \(at least 10 characters\)$/i).fill("compare-passphrase-1");
  await page.getByLabel(/at least 18 and live in Switzerland/i).check();
  await page.getByLabel(/I accept the Terms/i).check();
  await page.getByRole("button", { name: "CREATE ACCOUNT" }).click();
  await page.getByRole("region", { name: "Try the example" }).getByRole("button", { name: "Not now", exact: true }).click();
  await page.getByRole("dialog", { name: "Device storage choice" }).getByRole("button", { name: "Save settings on this device" }).click();

  await startWithBench(page);
  await addSet(page, "Warm-up", "40");
  await addSet(page, "Working", "80");
  await expect(page.getByRole("button", { name: /^Warm-up: 40 kg/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Set 1: 80 kg/ })).toBeVisible();
  await page.getByRole("button", { name: "Finish workout", exact: true }).click();
  await page.getByRole("button", { name: "Tap again to finish", exact: true }).click();
  await expect(page.getByText("Workout complete")).toBeVisible();

  await startWithBench(page);
  await page.getByRole("button", { name: "Add set" }).click();
  await expect(page.locator('input[inputmode="decimal"]').first()).toHaveValue("80");
  await page.getByRole("button", { name: "Cancel" }).click();

  await addSet(page, "Warm-up", "50");
  // On a slow connection the next set still starts from the one just saved.
  await page.route(/\/api\/workouts\/[0-9a-f-]+$/, async (route) => {
    if (route.request().method() === "GET") await new Promise((resolve) => setTimeout(resolve, 2_000));
    await route.continue().catch(() => undefined);
  });
  await addSet(page, "Working", "82.5");
  await page.getByRole("button", { name: "Add set" }).click();
  await expect(page.getByRole("radio", { name: "Working" })).toBeChecked();
  await expect(page.locator('input[inputmode="decimal"]').first()).toHaveValue("82.5");
  await page.getByRole("button", { name: "Save set" }).click();
  await expect(page.getByRole("button", { name: /^Set 1: 82\.5 kg/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Set 2: 82\.5 kg/ })).toBeVisible();

  await page.getByRole("button", { name: /Previous best set/ }).click();
  await expect(page.getByRole("list", { name: "Previous sets for Bench Press" }).getByRole("listitem")).toHaveText(["80 kg × 8"]);

  // Editing and deleting count at once too, before the slow reload arrives.
  const weight = page.locator('input[inputmode="decimal"]').first();
  await page.getByRole("button", { name: /^Set 2: 82\.5 kg/ }).click();
  await weight.fill("85");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("button", { name: "Add set" }).click();
  await expect(page.getByRole("dialog", { name: "New set" })).toBeVisible();
  await expect(weight).toHaveValue("85");
  await page.getByRole("button", { name: "Cancel" }).click();
  await page.getByRole("button", { name: /^Set 2: 85 kg/ }).click();
  await page.getByRole("button", { name: "Delete set" }).click();
  await page.getByRole("button", { name: "Tap again to delete" }).click();
  await page.getByRole("button", { name: "Add set" }).click();
  await expect(page.getByRole("dialog", { name: "New set" })).toBeVisible();
  await expect(weight).toHaveValue("82.5");
});
