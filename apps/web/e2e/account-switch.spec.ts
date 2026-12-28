import { expect, test, type Page } from "@playwright/test";

/** Signing out drops loaded data, so the next person on this tab never sees it. */
test.setTimeout(90_000);
test.use({ actionTimeout: 15_000 });

async function signUp(page: Page, username: string): Promise<void> {
  await page.locator('form[data-hydrated="true"]').waitFor();
  await page.getByLabel(/Email address/i).fill(`${username}@example.com`);
  await page.getByLabel(/^Username$/i).fill(username);
  await page.getByLabel(/^Password \(at least 10 characters\)$/i).fill("switch-passphrase-1");
  await page.getByLabel(/at least 18 and live in Switzerland/i).check();
  await page.getByLabel(/I accept the Terms/i).check();
  await page.getByRole("button", { name: "CREATE ACCOUNT" }).click();
  await page.getByRole("region", { name: "Try the example" }).getByRole("button", { name: "Not now", exact: true }).click();
  await page.getByRole("dialog", { name: "Device storage choice" }).getByRole("button", { name: "Save settings on this device" }).click();
}

test("does not show the previous account's workouts after switching accounts", async ({ page }) => {
  const tag = `${Date.now()}${process.pid}`;
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/signup");
  await signUp(page, `first_${tag}`);

  const nav = page.getByRole("navigation", { name: "Primary" });
  await page.goto("/workout");
  await page.getByRole("button", { name: "Start empty workout", exact: true }).click();
  await expect(page.getByRole("button", { name: "Add exercises" })).toBeVisible();
  await page.goto("/");
  await nav.getByRole("link", { name: "History", exact: true }).click();
  await expect(page.getByRole("main").getByText("In progress").first()).toBeVisible();

  // From here on the tab is never reloaded, so anything left in memory would show.
  await page.getByRole("complementary").getByRole("button", { name: /sign out/i }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.getByRole("link", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/signup/);

  // The second account's workouts never arrive: only leftovers could be listed.
  await page.route("**/api/workouts**", () => undefined);
  await signUp(page, `second_${tag}`);
  await nav.getByRole("link", { name: "History", exact: true }).click();
  await expect(page).toHaveURL(/\/workouts/);
  await expect(page.getByRole("heading", { name: "History", level: 1 })).toBeVisible();
  await expect(page.getByText(/in progress/i)).toHaveCount(0);
});
