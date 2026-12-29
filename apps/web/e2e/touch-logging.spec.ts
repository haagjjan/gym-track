import { expect, test, type CDPSession, type Locator, type Page } from "@playwright/test";

/** Phone touch behaviour of the logger: closing the keyboard, finishing, and swiping an exercise away. */
test.setTimeout(120_000);
test.use({ actionTimeout: 15_000, hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

test("closes the keyboard first, then swipes exercises away", async ({ browserName, page }) => {
  test.skip(browserName !== "chromium", "Raw touch input uses the Chromium DevTools Protocol.");
  const username = `touch_${Date.now()}${process.pid}`;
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
  const client = await page.context().newCDPSession(page);

  await page.goto("/workout");
  await page.getByRole("button", { name: "Start empty workout", exact: true }).click();
  await addExercises(page, "Add exercises", "Add selected exercises");
  const names = await rowNames(page, "Workout exercises");
  expect(names).toHaveLength(3);

  // A tap beside the field only closes the keyboard, wherever it lands.
  await row(page, "Workout exercises", 0).getByRole("button", { name: /No sets yet/ }).tap();
  await page.getByRole("button", { name: "Add set" }).tap();
  const sheet = page.getByRole("dialog", { name: "New set" });
  const weight = sheet.getByRole("textbox", { name: "Weight, kg" });
  const reps = sheet.getByRole("textbox", { name: "Reps" });
  const repsBefore = await reps.inputValue();
  for (const target of ["Decrease reps", "Increase weight", "Save set", "Cancel"]) {
    await weight.tap();
    await weight.fill("62.5");
    await sheet.getByRole("button", { name: target }).tap();
    await expect(weight).not.toBeFocused();
    await expect(sheet).toBeVisible();
    await expect(weight).toHaveValue("62.5");
    await expect(reps).toHaveValue(repsBefore);
  }
  await weight.tap();
  await page.touchscreen.tap(195, 60);
  await expect(weight).not.toBeFocused();
  await expect(sheet).toBeVisible();
  // Straight from one field to the other, and buttons work again on the next tap.
  await weight.tap();
  await reps.tap();
  await expect(reps).toBeFocused();
  await sheet.getByRole("button", { name: "Increase reps" }).tap();
  await expect(reps).toHaveValue(repsBefore);
  await sheet.getByRole("button", { name: "Increase reps" }).tap();
  await expect(reps).toHaveValue(String(Number(repsBefore) + 1));
  await sheet.getByRole("button", { name: "Save set" }).tap();
  await expect(sheet).toHaveCount(0);
  await page.getByRole("button", { name: "Exercises", exact: true }).tap();

  // Nothing logged: removed at once, and Undo puts it back in its place.
  await swipeLeft(client, row(page, "Workout exercises", 1));
  await page.getByRole("button", { name: `Remove ${names[1]} from the list` }).tap();
  await expect.poll(() => rowNames(page, "Workout exercises")).toEqual([names[0], names[2]]);
  const reordered = page.waitForResponse((response) => response.url().endsWith("/exercises/reorder"));
  await page.getByRole("button", { name: "Undo" }).tap();
  await expect.poll(() => rowNames(page, "Workout exercises")).toEqual(names);
  expect((await reordered).ok()).toBe(true);
  await page.reload();
  await expect.poll(() => rowNames(page, "Workout exercises")).toEqual(names);

  // An open row closes on the next tap instead of opening the exercise.
  await swipeLeft(client, row(page, "Workout exercises", 2));
  const reveal = page.getByRole("button", { name: `Remove ${names[2]} from the list` });
  await expect(reveal).toBeVisible();
  await page.getByRole("heading", { name: "Exercises", exact: true }).tap();
  await expect(reveal).toHaveCount(0);

  // Sets logged: it asks first.
  await swipeLeft(client, row(page, "Workout exercises", 0));
  await page.getByRole("button", { name: `Remove ${names[0]} from the list` }).tap();
  const dialog = page.getByRole("alertdialog", { name: `Remove ${names[0]}?` });
  await dialog.getByRole("button", { name: "Cancel" }).tap();
  expect(await rowNames(page, "Workout exercises")).toEqual(names);
  await swipeLeft(client, row(page, "Workout exercises", 0));
  await page.getByRole("button", { name: `Remove ${names[0]} from the list` }).tap();
  await dialog.getByRole("button", { name: "Remove exercise" }).tap();
  await expect.poll(() => rowNames(page, "Workout exercises")).toEqual(names.slice(1));

  // The same gesture in the template editor.
  await page.goto("/workouts/templates");
  await page.getByRole("button", { name: /New template/i }).tap();
  await addExercises(page, "Choose exercises", "Add selected exercises");
  const list = page.getByRole("list").filter({ has: page.getByRole("button", { name: /^Drag to reorder/ }) });
  await expect(list.getByRole("listitem")).toHaveCount(3);
  const second = await list.getByRole("listitem").nth(1).locator("p").first().innerText();
  await swipeLeft(client, list.getByRole("listitem").nth(1));
  await page.getByRole("button", { name: `Remove ${second} from the list` }).tap();
  await expect(list.getByRole("listitem")).toHaveCount(2);
  await page.getByRole("button", { name: "Undo" }).tap();
  await expect(list.getByRole("listitem").nth(1).locator("p").first()).toHaveText(second);
});

async function addExercises(page: Page, open: string, add: string): Promise<void> {
  await page.getByRole("button", { name: open }).tap();
  const picker = page.getByRole("dialog", { name: /^Choose/ });
  for (const search of ["Bench Press", "Deadlift", "Lateral Raise"]) {
    await picker.getByRole("searchbox").fill(search);
    await picker.getByRole("button", { name: new RegExp(`^${search}`) }).first().tap();
  }
  await picker.getByRole("button", { name: `${add} (3)` }).tap();
  await expect(picker).toHaveCount(0);
  const back = page.getByRole("button", { name: "Exercises", exact: true });
  if (open === "Add exercises") await back.tap();
}

function row(page: Page, list: string, index: number): Locator {
  return page.getByRole("list", { name: list }).getByRole("listitem").nth(index);
}

async function rowNames(page: Page, list: string): Promise<string[]> {
  return page.getByRole("list", { name: list }).locator("span.text-headline").allInnerTexts();
}

async function swipeLeft(client: CDPSession, target: Locator): Promise<void> {
  await target.scrollIntoViewIfNeeded();
  const box = await target.boundingBox();
  if (!box) throw new Error("The row is not on screen.");
  const y = box.y + box.height / 2;
  const from = box.x + box.width * 0.7;
  await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: from, y }] });
  for (let step = 1; step <= 6; step += 1) {
    await client.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: from - step * 20, y }] });
  }
  await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}
