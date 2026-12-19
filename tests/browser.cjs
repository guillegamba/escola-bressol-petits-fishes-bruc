const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const artifacts = process.env.ARTIFACT_DIR || "test-results";
fs.mkdirSync(artifacts, { recursive: true });
const base = process.env.BASE_URL || "http://127.0.0.1:8000/";
(async () => {
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROME_PATH
      ? { executablePath: process.env.CHROME_PATH }
      : {}),
  });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    timezoneId: "Europe/Madrid",
    reducedMotion: "reduce",
    serviceWorkers: "block",
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/_vercel/**", (r) =>
    r.fulfill({ status: 200, body: "" }),
  );
  await page.clock.install({ time: new Date("2026-09-06T12:00:00+02:00") });
  await page.goto(base + "");
  await page.locator(".empty-day").waitFor();
  assert.equal(await page.locator(".card-mascot").count(), 0);
  assert.match(
    await page.locator("#date-title").textContent(),
    /6 de setembre/,
  );
  await page.locator("#next-day-btn").click();
  await page.locator(".menu-card").waitFor();
  assert.match(
    await page.locator(".menu-card").textContent(),
    /Patata estofada amb verdures/,
  );
  assert.match(
    await page.locator(".day-flag.is-special").textContent(),
    /Inici de curs/,
  );
  assert.equal(await page.locator("#schedule-status").textContent(), "");
  await page.locator("#weekly-btn").click();
  assert.equal(await page.locator(".week-row").count(), 5);
  assert.equal(await page.locator(".card-mascot").count(), 0);
  assert.equal(await page.locator(".week-row.kind-weekend").count(), 0);
  assert.equal(
    await page
      .locator(".week-row")
      .filter({ hasText: "Programació pendent" })
      .count(),
    0,
  );
  assert.equal(
    await page
      .locator(".week-row")
      .filter({ hasText: "Diada Nacional de Catalunya" })
      .count(),
    1,
  );
  assert.equal(await page.locator(".week-row.kind-closed").count(), 1);
  await page.locator('[data-week-date="2026-09-07"]').click();
  assert.equal(
    await page.locator("#daily-btn").getAttribute("aria-pressed"),
    "true",
  );
  await page.locator("#monthly-btn").click();
  assert.equal(await page.locator(".month-view").count(), 1);
  assert.equal(await page.locator("#week-strip").isVisible(), false);
  assert.match(await page.locator("#date-title").textContent(), /Setembre/);
  assert.equal(await page.locator(".calendar-legend > span").count(), 3);
  // Closures read as blocks, special days as dots, weekends greyed and inert.
  assert.equal(await page.locator(".calendar-day.kind-closed").count(), 3);
  assert.equal(await page.locator(".calendar-day.kind-special").count(), 7);
  assert.equal(
    await page.locator('.calendar-day[aria-disabled="true"]').count(),
    8,
  );
  // Playwright refuses a normal click on an inert cell, so force one through
  // and confirm the view did not move.
  await page
    .locator('.calendar-day[data-date="2026-09-05"]')
    .dispatchEvent("click");
  assert.equal(
    await page.locator("#monthly-btn").getAttribute("aria-pressed"),
    "true",
  );
  // Arrow keys still cross the weekend, and pull in the neighbouring month.
  await page.locator('.calendar-day[data-date="2026-09-01"]').focus();
  await page.keyboard.press("ArrowLeft");
  assert.equal(
    await page.evaluate(() => document.activeElement.dataset.date),
    "2026-08-31",
  );
  assert.match(await page.locator("#date-title").textContent(), /Agost/);
  await page.locator("#prev-day-btn").click();
  assert.match(await page.locator("#date-title").textContent(), /Juliol/);
  // A month-view URL opens on that month, not on today's.
  await page.goto(base + "?date=2026-07-31&view=month");
  await page.locator(".month-view").waitFor();
  assert.match(await page.locator("#date-title").textContent(), /Juliol/);
  assert.match(
    await page.locator("#schedule-status").textContent(),
    /juliol del 2026|^$/,
  );
  await page.locator('.calendar-day[data-date="2026-07-31"]').click();
  assert.match(await page.locator("#date-title").textContent(), /31 de juliol/);
  assert.equal(
    await page.locator("#daily-btn").getAttribute("aria-pressed"),
    "true",
  );
  await page.goto(base + "?date=2026-09-18");
  await page.locator(".menu-card").waitFor();
  await page.locator("#next-day-btn").click();
  assert.match(
    await page.locator("#date-title").textContent(),
    /21 de setembre/,
  );
  await page.locator("#prev-day-btn").click();
  assert.match(
    await page.locator("#date-title").textContent(),
    /18 de setembre/,
  );
  // January holds course-calendar rows (closures, a casal, the library, the
  // pool kit on Mondays) but no programme, so the month still reads as pending.
  await page.goto(base + "?date=2027-01-13&view=week");
  await page.locator("#schedule-status .schedule-notice").waitFor();
  assert.match(
    await page.locator("#schedule-status").textContent(),
    /gener del 2027/,
  );
  assert.equal(
    await page
      .locator(".week-row")
      .filter({ hasText: "Programació pendent" })
      .count(),
    3,
  );
  await page.locator('[data-action="archive"]').click();
  assert.match(
    await page.locator("#date-title").textContent(),
    /31 de desembre/,
  );
  assert.match(
    await page.locator(".menu-card").textContent(),
    /Truita al forn/,
  );
  await page.goto(base + "?date=2026-11-27");
  await page.locator(".menu-card").waitFor();
  assert.equal(await page.locator("#bag-content").isVisible(), false);
  assert.equal(await page.locator("#checklist").textContent(), "");
  await page.evaluate(() =>
    localStorage.setItem(
      "fishes-bag-v1",
      JSON.stringify([{ id: "old", text: "Roba de recanvi", done: false }]),
    ),
  );
  await page.reload();
  await page.locator(".menu-card").waitFor();
  assert.equal(await page.locator("#checklist").textContent(), "");
  const fixture =
    "Date,Type,Label,Activities,Menu,Supplies,SupplySource\n2026-09-07,school,,Pintura,Arròs,Davantal|Tovallola,fixture.pdf p.2\n2026-09-08,school,,Piscina,Sopa,Tovallola,fixture.pdf p.3\n";
  await page.route("**/calendar.csv", (route) =>
    route.fulfill({ status: 200, body: fixture }),
  );
  await page.goto(base + "?date=2026-09-07");
  await page.locator(".menu-card").waitFor();
  assert.equal(await page.locator("#bag-content").isVisible(), true);
  assert.match(
    await page.locator("#checklist").textContent(),
    /fixture.pdf p.2/,
  );
  await page.getByLabel("Davantal", { exact: true }).check();
  await page.reload();
  await page.locator(".menu-card").waitFor();
  assert.equal(
    await page.getByLabel("Davantal", { exact: true }).isChecked(),
    true,
  );
  await page.locator("#next-day-btn").click();
  assert.equal(
    await page.getByLabel("Tovallola", { exact: true }).isChecked(),
    false,
  );
  assert.equal(await page.locator(".mascot-swimmer").count(), 1);
  await page.locator("#weekly-btn").click();
  assert.equal(await page.locator(".supplies-day").count(), 2);
  assert.equal(await page.locator("#checklist input").count(), 3);
  await page.locator("#reset-list").click();
  assert.equal(await page.locator("#checklist input:checked").count(), 0);
  await page.locator("#daily-btn").click();
  await page.locator("#next-day-btn").click();
  assert.equal(await page.locator("#bag-content").isVisible(), false);
  await page.unroute("**/calendar.csv");
  await page.goto(base + "?date=2026-05-06");
  await page.locator(".menu-card").waitFor();
  assert.ok(
    (await page.locator(".song-link").first().getAttribute("href")).startsWith(
      "https://www.youtube.com/",
    ),
  );
  await page.goto(base + "?date=2026-10-08");
  await page.locator(".menu-card").waitFor();
  assert.match(
    await page.locator(".song-link").first().getAttribute("href"),
    /list=PLMMEEBLxpWRvd9OllWlKXk20wEjbYsLxD/,
  );
  await page.goto(base + "?date=2026-11-12");
  await page.locator(".menu-card").waitFor();
  assert.match(
    await page.locator(".song-link").first().getAttribute("href"),
    /x03DSOjgJ9g/,
  );
  await page.goto(base + "?date=2026-12-03");
  await page.locator(".menu-card").waitFor();
  assert.match(
    await page.locator(".song-link").first().getAttribute("href"),
    /fHYnmf-WOkU/,
  );
  await page.goto(base + "?date=2026-07-24");
  await page.locator(".menu-card").waitFor();
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
      `overflow at ${width}`,
    );
  }
  await page.screenshot({
    path: path.join(artifacts, "desktop-final.png"),
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await page.locator(".menu-card").waitFor();
  await page.screenshot({
    path: path.join(artifacts, "mobile-final.png"),
    fullPage: true,
  });
  await page.locator("#theme-btn").click();
  await page.screenshot({
    path: path.join(artifacts, "dark-final.png"),
    fullPage: true,
  });
  await page.locator("#monthly-btn").click();
  await page.screenshot({
    path: path.join(artifacts, "calendar-final.png"),
    fullPage: true,
  });
  await page.locator("#daily-btn").click();
  await page.locator("#theme-btn").click();
  await page.locator("#weekly-btn").click();
  await page.screenshot({
    path: path.join(artifacts, "week-final.png"),
    fullPage: true,
  });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto(base + "?date=2026-07-23");
  await page.locator(".menu-card").waitFor();
  assert.equal(await page.locator(".mascot-sporty").count(), 1);
  assert.equal(
    await page
      .locator(".mascot-sporty .mascot-body")
      .evaluate((el) => getComputedStyle(el).animationName),
    "sporty-settle",
  );
  assert.equal(
    await page
      .locator(".mascot-sporty .mascot-idle")
      .evaluate((el) => getComputedStyle(el).animationIterationCount),
    "infinite",
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  assert.equal(
    await page
      .locator(".mascot-sporty .mascot-idle")
      .evaluate((el) => getComputedStyle(el).animationName),
    "none",
  );
  assert.equal(
    await page
      .locator(".mascot-sporty .mascot-body")
      .evaluate((el) => getComputedStyle(el).animationName),
    "none",
  );
  assert.equal(
    await page
      .locator("#motion-btn, .welcome, .family-note, #checklist-form")
      .count(),
    0,
  );
  await page.route("**/calendar.csv", (r) =>
    r.fulfill({ status: 200, body: "<html>not a csv</html>" }),
  );
  await page.reload();
  await page
    .getByRole("heading", { name: "No hem pogut carregar el diari." })
    .waitFor();
  assert.equal(errors.length, 0, JSON.stringify(errors));
  console.log(
    "PASS: current date; published September to December; pending month with calendar-only rows; Mon-Fri week view; month view keyboard and inert weekends; weekend-skipping day arrows; archive; source-backed supplies, empty bag, date-scoped persistence; song links; five viewport widths; malformed CSV error.",
  );
  await context.close();
  // Real service worker: cache installation, immediate fresh data, offline shared URLs.
  const offlineContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
  });
  const offlinePage = await offlineContext.newPage();
  await offlinePage.goto(base + "?date=2026-07-24");
  await offlinePage.locator(".menu-card").waitFor();
  await offlinePage.evaluate(() => navigator.serviceWorker.ready);
  await offlinePage.reload();
  await offlinePage.locator(".menu-card").waitFor();
  await offlineContext.setOffline(true);
  await offlinePage.goto(base + "?date=2026-07-23");
  await offlinePage.locator(".menu-card").waitFor();
  assert.equal(
    await offlinePage.locator("#connection-status").isVisible(),
    true,
  );
  assert.match(
    await offlinePage.locator(".menu-card").textContent(),
    /Remenat/,
  );
  assert.equal(await offlinePage.locator(".card-heading svg").count(), 2);
  assert.equal(
    await offlinePage.evaluate(() => document.fonts.check("800 16px Nunito")),
    true,
  );
  console.log(
    "PASS: installed service worker, offline shared-date reload, cached meals, offline notice, local icons and font.",
  );
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
