import { chromium, test, expect, type Page } from "@playwright/test";

async function start(page: Page) {
  await page.goto("/cycles/new");
  await page.getByRole("button", { name: "כלי מניקור", exact: true }).click();
  await page.getByRole("spinbutton", { name: "כמות כלי מניקור" }).fill("4");
  await page.getByRole("button", { name: "התחלת מחזור", exact: true }).click();
  await expect(page).toHaveURL(/\/cycles\/[\w-]+\/active$/);
}

async function sign(page: Page) {
  const canvas = page.locator("canvas");
  await canvas.scrollIntoViewIfNeeded();
  const box = await canvas.boundingBox();
  if (!box) throw new Error("Signature pad missing");
  await page.mouse.move(box.x + 25, box.y + 30);
  await page.mouse.down();
  await page.mouse.move(box.x + 60, box.y + 75, { steps: 4 });
  await page.mouse.move(box.x + 120, box.y + 35, { steps: 5 });
  await page.mouse.move(box.x + 170, box.y + 80, { steps: 5 });
  await page.mouse.up();
}

async function readings(page: Page) {
  await page.getByLabel("טמפרטורה בפועל (°C)", { exact: true }).fill("134");
  await page.getByLabel("לחץ בפועל", { exact: true }).fill("2.1");
  await page.getByLabel("משך בפועל (דק׳)", { exact: true }).fill("22");
}

test("start, refresh, verify failed result, sign, correct, filter and export", async ({ page }, info) => {
  const dashboard = await page.goto("/dashboard");
  expect(dashboard?.status()).toBe(200);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { name: /שלום/ })).toBeVisible();
  if (process.env.SCREENSHOTS) await page.screenshot({ path: info.outputPath("dashboard-desktop.png"), fullPage: true });
  await start(page);
  await expect(page.getByRole("timer")).toBeVisible();
  const before = await page.getByRole("timer").innerText();
  await page.waitForTimeout(1300);
  await page.reload();
  await expect(page.getByRole("timer")).not.toHaveText(before);
  await page.getByRole("button", { name: "סיום מחזור", exact: true }).click();
  await expect(page).toHaveURL(/\/finish$/);
  await expect(page.getByRole("radio", { name: "תקין", exact: true })).not.toBeChecked();
  await page.getByRole("button", { name: "שמירת מחזור" }).click();
  await expect(page.getByText("יש למלא את השדות המסומנים.")).toBeVisible();
  await readings(page);
  await page.getByRole("radio", { name: "לא תקין", exact: true }).check();
  await sign(page);
  await page.getByRole("button", { name: "שמירת מחזור" }).click();
  await expect(page.getByText("יש לתאר את התקלה.")).toBeVisible();
  await page.getByLabel("תיאור התקלה *").fill("Indicator did not change");
  await page.getByRole("button", { name: "שמירת מחזור" }).click();
  await expect(page).toHaveURL(/saved=1/);
  await expect(page.getByText("המחזור נשמר")).toBeVisible();
  await expect(page.getByRole("img", { name: "חתימת מפעיל/ה" })).toBeVisible();
  const pdfHref = await page.getByRole("link", { name: "הורדת PDF" }).getAttribute("href");
  const pdf = await page.request.get(pdfHref!);
  expect(pdf.ok()).toBe(true);
  expect(pdf.headers()["cache-control"]).toContain("no-store");
  expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");
  const pdfDownload = page.waitForEvent("download");
  await page.getByRole("link", { name: "הורדת PDF" }).click();
  if (process.env.SCREENSHOTS) await (await pdfDownload).saveAs(info.outputPath("cycle.pdf"));
  else await pdfDownload;
  await page.getByRole("link", { name: "תיקון מתועד" }).click();
  await page.getByRole("radio", { name: "לא נבדק", exact: true }).check();
  await page.getByLabel("סיבת התיקון").fill("Recorded a follow-up inspection");
  await page.getByRole("button", { name: "שמירה", exact: true }).click();
  await expect(page.getByRole("heading", { name: "היסטוריית תיקונים" })).toBeVisible();
  await expect(page.getByText("לא נבדק", { exact: true }).first()).toBeVisible();
  await page.goto("/history");
  const shell = page.locator(".app");
  await shell.evaluate(node => node.setAttribute("data-filter-test", "same-document"));
  await page.getByText("סינון", { exact: true }).click();
  await page.locator('select[name="period"]').selectOption("today");
  await page.locator('select[name="result"]').selectOption("not_checked");
  await page.locator('input[name="q"]').fill("29");
  await page.getByRole("button", { name: "החלה", exact: true }).click();
  await expect(page.getByRole("link", { name: "#29", exact: true })).toBeVisible();
  await expect(shell).toHaveAttribute("data-filter-test", "same-document");
  const csv = await page.request.get("/api/reports?period=today&format=csv");
  expect(csv.ok()).toBe(true);
  expect(await csv.text()).toContain("Indicator did not change");
  await page.getByRole("main").getByRole("link", { name: "דוחות", exact: true }).click();
  await expect(page.getByRole("heading", { name: "דוחות", exact: true })).toBeVisible();
});

test("validates PWA metadata and syncs a signed result after connection loss", async ({ page, context }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await expect(page.getByRole("navigation", { name: "סביבת עבודה" }).getByRole("link")).toHaveCount(4);
  if (process.env.SCREENSHOTS) await page.screenshot({ path: info.outputPath("dashboard-mobile.png"), fullPage: true });
  const manifest = await (await page.request.get("/manifest.webmanifest")).json();
  expect(manifest.display).toBe("standalone");
  expect(manifest.icons.some((icon: { purpose: string }) => icon.purpose === "maskable")).toBe(true);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise<void>(resolve => {
      navigator.serviceWorker.addEventListener("controllerchange", () => resolve(), { once: true });
    });
  });
  await start(page);
  const active = page.url();
  await context.setOffline(true);
  await expect(page.getByText("ללא חיבור", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.locator("#timer")).toBeVisible();
  await context.setOffline(false);
  await page.goto(active);
  await expect(page.getByRole("timer")).toBeVisible();
  await context.setOffline(true);
  await page.getByRole("button", { name: "סיום מחזור", exact: true }).click();
  await readings(page);
  await page.getByRole("radio", { name: "לא נבדק", exact: true }).check();
  await sign(page);
  await page.getByRole("button", { name: "שמירת מחזור" }).click();
  await expect(page.getByText("הפעולה נשמרה במכשיר ותסונכרן בחיבור הבא.")).toBeVisible();
  await context.setOffline(false);
  await page.goto("/dashboard");
  await expect(page.getByText("ממתין לסנכרון", { exact: true })).toHaveCount(0, { timeout: 15000 });
  await page.goto(active);
  await expect(page).not.toHaveURL(/\/active$/);
  await expect(page.getByRole("img", { name: "חתימת מפעיל/ה" })).toBeVisible();
});

test("starting shows the cycle screen during a slow write and preserves the form on failure", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/cycles/new");
  await page.getByRole("button", { name: "כלי מניקור", exact: true }).click();
  await page.getByRole("spinbutton", { name: "כמות כלי מניקור" }).fill("4");

  let release = () => {};
  const slowWrite = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/api/mutate", async route => {
    await slowWrite;
    await route.fulfill({ status: 503, json: { error: "error" } });
  }, { times: 1 });
  await page.getByRole("button", { name: "התחלת מחזור", exact: true }).click();
  await expect(page.getByText("המחזור מתחיל…")).toBeVisible();
  await expect(page.getByRole("timer")).toHaveCount(0);
  release();
  await expect(page.getByRole("alert").filter({ hasText: "לא ניתן להשלים את הפעולה" })).toBeVisible();
  await expect(page.getByRole("spinbutton", { name: "כמות כלי מניקור" })).toHaveValue("4");
  await page.getByRole("button", { name: "התחלת מחזור", exact: true }).click();
  await expect(page).toHaveURL(/\/cycles\/[\w-]+\/active$/);
  await expect(page.getByRole("timer")).toBeVisible();
  await expect(page.getByRole("link", { name: "בתהליך" })).toBeVisible();
});

test("login supports locale selection and rejects missing OAuth callback codes", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("button", { name: "כניסה עם Google" })).toBeVisible();
  await page.getByRole("button", { name: "English", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await expect(page.getByRole("button", { name: "Sign in with Google" })).toBeVisible();
  // The demo process has no OAuth credentials. A malformed callback still follows the safe failure route.
  const callback = await page.request.get("/auth/callback", { maxRedirects: 0 });
  expect(callback.status()).toBe(307);
  expect(callback.headers().location).toMatch(/\/login\?error=oauth$/);
});

test("Chromium recognizes the app as installable", async ({ baseURL }) => {
  const context = await chromium.launchPersistentContext("", { channel: process.env.PLAYWRIGHT_CHANNEL || undefined, headless: true });
  try {
    const page = context.pages()[0] ?? await context.newPage();
    await page.goto(new URL("/dashboard", baseURL).href);
    await page.evaluate(async () => { await navigator.serviceWorker.ready; });
    const cdp = await context.newCDPSession(page);
    const { installabilityErrors } = await cdp.send("Page.getInstallabilityErrors");
    expect(installabilityErrors).toEqual([]);
  } finally {
    await context.close();
  }
});
