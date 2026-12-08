import { expect, test } from "@playwright/test";

test("Google PKCE callback, onboarding, protected routes and sign-out", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
  await page.getByRole("button", { name: "English" }).click();
  await page.getByRole("button", { name: "Sign in with Google" }).click();
  await expect(page).toHaveURL(/\/onboarding$/);
  await expect(page.getByLabel("Full name")).toHaveValue("Google Operator");
  await page.getByLabel("Business name").fill("Test Salon");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Main sterilizer");
  await page.getByLabel("Manufacturer").fill("Test manufacturer");
  await page.getByLabel("Model").fill("Test model");
  await page.getByLabel("Serial number").fill("TEST-001");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: "Tweezers" }).click();
  await page.getByRole("button", { name: "Complete setup" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("heading", { name: "Hello, Google" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Main sterilizer" })).toBeVisible();
  await page.getByRole("link", { name: "Settings", exact: true }).filter({ visible: true }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/history");
  await expect(page).toHaveURL(/\/login$/);
});

test("Google sign-in returns to the hostname the phone opened", async ({ page }) => {
  const origin = "http://localhost:3042";
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(new URL("/login", origin).href);
  await page.getByRole("button", { name: "English" }).click();
  await page.getByRole("button", { name: "Sign in with Google" }).click();
  await expect(page).toHaveURL(url => url.origin === origin && ["/dashboard", "/onboarding"].includes(url.pathname));
  await page.reload();
  await expect(page).toHaveURL(url => url.origin === origin && ["/dashboard", "/onboarding"].includes(url.pathname));
});
