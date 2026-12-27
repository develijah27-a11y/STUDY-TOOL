import { test, expect } from "@playwright/test";

test.use({ channel: "chrome" });

test.describe("Educate PWA Offline Shell & Student Experience E2E", () => {
  test("Public routes, manifest, and service worker load cleanly", async ({ page, request }) => {
    const manifestRes = await request.get("/manifest.json");
    expect(manifestRes.ok()).toBeTruthy();
    const manifest = await manifestRes.json();
    expect(manifest.name).toBeTruthy();

    const swRes = await request.get("/sw.js");
    expect(swRes.ok()).toBeTruthy();

    await page.goto("/");
    await expect(page.locator("body")).toBeVisible();

    await page.goto("/catalogue");
    await expect(page.getByPlaceholder(/search/i).first()).toBeVisible();
  });

  test("Service Worker caches /student/offline and reloads cleanly while offline", async ({
    page,
    context,
  }) => {
    // 1. Visit /student/offline online so SW registers and caches the shell
    await page.goto("/student/offline", { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { name: /Offline Library/i })).toBeVisible();

    // Wait for service worker controller to become ready
    await page.evaluate(async () => {
      if ("serviceWorker" in navigator) {
        await navigator.serviceWorker.ready;
      }
    });

    // Reload once online so SW controls the page
    await page.reload({ waitUntil: "networkidle" });

    // 2. Switch browser context offline (simulates airplane mode)
    await context.setOffline(true);

    // 3. Reload /student/offline while offline — must NOT redirect to /sign-in or hang
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: /Offline Library/i })).toBeVisible({
      timeout: 15_000,
    });
    expect(page.url()).toContain("/student/offline");

    await context.setOffline(false);
  });
});
