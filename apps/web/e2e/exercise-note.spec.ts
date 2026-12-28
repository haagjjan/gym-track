import { expect, test, type Page } from "@playwright/test";

/** One lasting note per exercise: written once, shown in the next workout. */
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

test("keeps an exercise note for the next workout", async ({ page }) => {
  const username = `note_${Date.now()}${process.pid}`;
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
  await page.getByRole("button", { name: "Add exercise note" }).click();
  const sheet = page.getByRole("dialog", { name: "Exercise note" });
  await sheet.getByRole("textbox").fill("Seat height 4");

  // A failed save keeps the sheet and the text.
  await page.route("**/api/exercises/*/note", (route) => route.abort());
  await sheet.getByRole("button", { name: "Save note" }).click();
  await expect(sheet.getByRole("alert")).toBeVisible();
  await expect(sheet.getByRole("textbox")).toHaveValue("Seat height 4");
  await page.unroute("**/api/exercises/*/note");
  await sheet.getByRole("button", { name: "Save note" }).click();
  await expect(sheet).toHaveCount(0);
  const note = page.getByRole("button", { name: "Edit exercise note: Seat height 4" });
  await expect(note).toBeVisible();

  await page.getByRole("button", { name: "Add set" }).click();
  await page.getByRole("button", { name: "Save set" }).click();
  await page.getByRole("button", { name: "Finish workout", exact: true }).click();
  await page.getByRole("button", { name: "Tap again to finish", exact: true }).click();
  await expect(page.getByText("Workout complete")).toBeVisible();
  await startWithBench(page);
  await expect(note).toBeVisible();
  await note.click();
  await sheet.getByRole("textbox").fill("");
  await sheet.getByRole("button", { name: "Save note" }).click();
  await expect(page.getByRole("button", { name: "Add exercise note" })).toBeVisible();
});
