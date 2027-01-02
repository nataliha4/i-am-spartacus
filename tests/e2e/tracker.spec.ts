import { test, expect, type Locator, type Page } from "@playwright/test";
import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { connect } from "../../src/db/connection";
import { createOperatorAuth } from "../../src/server/operator-auth";
import { relativeLegacyFixture } from "../fixtures/legacy";
import { toKg, formatWeight } from "../../src/shared/units";

// My recurring pills, activities and meals: the 🔁 Recurring card on Plan,
// opened at one tab.
async function openRecurring(
  page: Page,
  tab: "Pills" | "Activities" | "Meals",
) {
  await page
    .getByRole("button", { name: "Plan for Today", exact: true })
    .click();
  const card = page.locator("#recurring-card");
  await expect(card).toBeVisible();
  if (await card.getByText("▼", { exact: true }).isVisible())
    await card.locator("span").first().click();
  await card.getByRole("tab", { name: new RegExp(`^${tab} \\(`) }).click();
}

// Settings › Home cards: tick or untick Track for a category, and let the
// save finish.
async function setTracked(page: Page, name: string, track: boolean) {
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const cards = page.locator("#home-cards-card");
  const box = cards.getByRole("checkbox", { name: `Track ${name}` });
  if (!(await box.isVisible()))
    await cards.getByText("🏠 Home cards", { exact: true }).click();
  await box.setChecked(track);
  await expect(box).toBeChecked({ checked: track });
  await expect(page.locator("fieldset.tracker-fieldset")).toBeEnabled({
    timeout: 15000,
  });
}

// Fold the Recurring card, so its list doesn't repeat Plan for today's.
async function foldRecurring(page: Page) {
  const card = page.locator("#recurring-card");
  if (await card.getByText("▲", { exact: true }).isVisible())
    await card.getByText("🔁 Recurring", { exact: true }).click();
  await expect(card.getByText("▼", { exact: true })).toBeVisible();
}

// The Day Timeline starts folded; open it (when it isn't) before using it.
async function openTimeline(page: Page) {
  // Let any save in flight finish first (the app disables its form while
  // saving), so a just-logged entry is on the card before it's opened.
  await expect(page.locator("fieldset.tracker-fieldset")).toBeEnabled({
    timeout: 15000,
  });
  const card = page.locator("#day-timeline-card");
  await expect(card).toBeVisible();
  const folded = card.getByText("▼", { exact: true });
  // Right after a save the card can still be empty for a moment; an empty
  // day has no ▼/▲ at all.
  try {
    await expect(folded.or(card.getByText("▲", { exact: true }))).toBeVisible({
      timeout: 3000,
    });
  } catch {
    return;
  }
  if (await folded.isVisible())
    await card.getByText("🧾 Day Timeline", { exact: true }).click();
}

// The Add Entry card starts folded; open it (when it isn't) before using
// its tiles.
/** Opens a folded Timeline entry and taps its Edit button. */
async function editEntry(
  timeline: Locator,
  text: string | RegExp,
  options?: { exact?: boolean },
) {
  await timeline.getByText(text, options).click();
  await timeline.getByRole("button", { name: "Edit", exact: true }).click();
}

async function openAddEntry(page: Page) {
  // Dad's shared Timeline still has its own Add Entry card; mine opens
  // from "➕ Add entry" inside the Day Timeline card.
  const shared = page.locator("#shared-add-entry-card");
  const timeline = page.locator("#day-timeline-card");
  await expect(shared.or(timeline).first()).toBeVisible();
  if (await shared.isVisible()) {
    // While a form is still open (e.g. a save in flight) there's no ▼/▲.
    const folded = shared.getByText("▼", { exact: true });
    await expect(
      folded.or(shared.getByText("▲", { exact: true })),
    ).toBeVisible();
    if (await folded.isVisible())
      await shared.getByText("➕ Add Entry", { exact: true }).click();
    return;
  }
  // Wait out a save still in flight (its form stays until it's done):
  // then either the tiles are already open (with Close) or the link is back.
  const link = timeline.getByRole("button", {
    name: "➕ Add entry",
    exact: true,
  });
  const close = page
    .locator("#add-entry-card")
    .getByRole("button", { name: "Close", exact: true });
  await expect(link.or(close).first()).toBeVisible({ timeout: 15000 });
  if (await link.isVisible()) await link.click();
  await expect(close).toBeVisible();
}

const url = process.env.TEST_DATABASE_URL;
if (!url || !new URL(url).pathname.endsWith("_test"))
  throw new Error(
    "E2E requires a disposable TEST_DATABASE_URL ending in _test",
  );
const database = connect(url);
const operator = createOperatorAuth(database);
const userIds: string[] = [];
test.beforeAll(async () => {
  await database.client`DELETE FROM auth_rate_limit`;
});
test.beforeEach(async ({ context }, testInfo) => {
  // Each independent account journey gets an independent client IP budget.
  const hash = createHash("sha256").update(testInfo.testId).digest();
  await context.setExtraHTTPHeaders({
    "x-forwarded-for": `198.18.${hash[0]}.${hash[1]}`,
  });
});
test.afterAll(async () => {
  for (const id of userIds)
    await database.client`DELETE FROM auth_user WHERE id=${id}`;
  await database.client.end();
});
async function createAccount() {
  const email = `${crypto.randomUUID()}@example.test`;
  const { user } = await operator.api.createUser({
    body: { email, name: "Browser test", password: "browser-test-password" },
  });
  userIds.push(user.id);
  return email;
}
async function login(page: Page, email: string) {
  const response = await page.request.post("/api/auth/sign-in/email", {
    headers: { origin: "http://localhost:4173" },
    data: { email, password: "browser-test-password" },
  });
  expect(response.status()).toBe(200);
  await page.goto("/");
}
// Stop Fast ends a fast at once past its goal, but asks first before it
// (how long a test's fast has run depends on the time of day): either way,
// end it.
async function stopFastNow(page: Page) {
  await page.getByRole("button", { name: "Stop Fast", exact: true }).click();
  const stopEarly = page.getByRole("button", {
    name: "Stop the fast",
    exact: true,
  });
  const ended = page.getByRole("button", { name: "Start Fast", exact: true });
  await expect(stopEarly.or(ended)).toBeVisible();
  if (await stopEarly.isVisible()) await stopEarly.click();
  await expect(ended).toBeVisible();
}

test("familiar tracker: login, import, every screen, confirmed save, restart and offline", async ({
  page,
  context,
}, testInfo) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const email = await createAccount();
  await login(page, email);
  await expect(
    page.getByRole("button", { name: "Dashboard", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByText("👤 Account", { exact: true }).click();
  await page.getByLabel("Tracker timezone").fill("America/New_York");
  await page.getByLabel("Choose export JSON").setInputFiles({
    name: "legacy.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify(relativeLegacyFixture("America/New_York")),
    ),
  });
  await page
    .getByRole("button", { name: "Confirm import into this account" })
    .click();
  await expect(
    page.getByText("Import complete. Your original file is unchanged."),
  ).toBeVisible();
  const trackerDate = page.getByLabel("Tracker date");
  const selectedDate = await trackerDate.inputValue();
  await trackerDate.fill("");
  await expect(trackerDate).toHaveValue(selectedDate);
  for (const name of [
    "Stats and History",
    "Plan for Today",
    "Settings",
    "Dashboard",
  ]) {
    await page.getByRole("button", { name, exact: true }).click();
    await expect(page.locator("h1")).toContainText("I AM SPARTACUS");
  }
  await page
    .getByRole("button", { name: "Stats and History", exact: true })
    .click();
  await page.getByRole("button", { name: /Charts/ }).click();
  await expect(page.locator("canvas").first()).toBeVisible();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const targetWeightCard = page.locator("#weight-height-card");
  await targetWeightCard.getByText("⚖️ Weight & Height").click();
  await page.getByPlaceholder("e.g., 70").fill("69");
  await targetWeightCard
    .getByRole("button", { name: "Save", exact: true })
    .click();
  await expect(page.getByText("✓ Saved", { exact: true })).toBeVisible();
  await targetWeightCard.getByText("Target: 69").click();
  await page.getByPlaceholder("e.g., 70").fill("68");
  await targetWeightCard
    .getByRole("button", { name: "Save", exact: true })
    .click();
  await expect(page.getByText("✓ Saved", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  await openAddEntry(page);
  await page.getByRole("button", { name: /Food/ }).click();
  await page.getByPlaceholder("What did you eat?").fill("Browser test lunch");
  await page.getByRole("button", { name: "Log Food" }).click();
  await openTimeline(page);
  await expect(
    page
      .locator("#day-timeline-card")
      .getByText("Browser test lunch", { exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: testInfo.outputPath("tracker.png"),
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
  });
  await page.reload();
  // Reload selects today in the imported timezone, which may differ from
  // the browser's original day. Reopen the day where this entry was saved.
  await page.getByLabel("Tracker date").fill(selectedDate);
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  await openTimeline(page);
  await expect(
    page
      .locator("#day-timeline-card")
      .getByText("Browser test lunch", { exact: true }),
  ).toBeVisible();
  // Open Add Entry first: offline, taps are ignored.
  await openAddEntry(page);
  await context.setOffline(true);
  await expect(
    page.getByText("Offline — connect to save changes."),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /Food/ })).toBeDisabled();
  await context.setOffline(false);
  await expect(
    page.getByText("Offline — connect to save changes."),
  ).not.toBeVisible();
  expect(errors).toEqual([]);
});

test("a fresh account shows collapsed cards and empty states, not blank screens or auto-opened forms", async ({
  page,
}) => {
  const email = await createAccount();
  await login(page, email);
  // The account's email lives in Settings, next to Sign out.
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(page.getByText(email, { exact: true })).toBeVisible();

  await page
    .getByRole("button", { name: "Plan for Today", exact: true })
    .click();
  await expect(
    page.getByText("No recurring activities scheduled for today."),
  ).toBeVisible();
  await openRecurring(page, "Pills");
  await expect(page.getByText("No recurring pills yet.")).toBeVisible();
  await expect(page.locator("#add-recurring-pills-card")).toHaveCount(0);
  await openRecurring(page, "Activities");
  await expect(page.getByText("No physical activities yet.")).toBeVisible();

  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(
    page.locator("#weight-height-card").getByText("Not set"),
  ).toBeVisible();
  await expect(
    page.getByText(
      "Used automatically when you log your weight, and shown on the Dashboard.",
    ),
  ).toHaveCount(0);

  // The Account card is collapsed behind its heading by default.
  await expect(page.getByLabel("Tracker timezone")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Sign out", exact: true }),
  ).toHaveCount(0);
  await page.getByText("👤 Account", { exact: true }).click();
  await expect(page.getByLabel("Tracker timezone")).toBeVisible();
});

test("symptoms save, edit, and move dates without duplicating date in their data", async ({
  page,
}) => {
  await login(page, await createAccount());
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  await openAddEntry(page);
  await page.getByRole("button", { name: /Symptom/ }).click();
  await page.getByLabel("Symptom", { exact: true }).fill("Symptom regression");
  await page.getByRole("button", { name: "Log Symptom" }).click();
  const timeline = page.locator("#day-timeline-card");
  await openTimeline(page);
  await expect(timeline.getByText(/Symptom regression/)).toBeVisible();
  const initial = await (await page.request.get("/api/v1/state")).json();
  const symptom = initial.rows.find(
    (row: { category: string }) => row.category === "symptoms",
  );
  expect(symptom.data).not.toHaveProperty("date");
  await page.reload();
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  await openTimeline(page);
  await editEntry(timeline, /Symptom regression/);
  await openTimeline(page);
  await expect(timeline.locator('input[type="date"]')).toHaveValue(
    symptom.date,
  );
  await openTimeline(page);
  await timeline.locator('input[type="text"]').fill("Edited symptom");
  await openTimeline(page);
  await timeline.getByRole("button", { name: "Save", exact: true }).click();
  await openTimeline(page);
  await expect(timeline.getByText(/Edited symptom/)).toBeVisible();
  await openTimeline(page);
  await editEntry(timeline, /Edited symptom/);
  await openTimeline(page);
  await timeline.locator('input[type="date"]').fill("");
  await openTimeline(page);
  await timeline.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await page.getByRole("button", { name: "Dismiss", exact: true }).click();
  await openTimeline(page);
  await timeline.locator('input[type="date"]').fill("2020-01-02");
  await openTimeline(page);
  await timeline.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator('input[type="date"]').first()).toHaveValue(
    "2020-01-02",
  );
  await page.reload();
  const saved = await (await page.request.get("/api/v1/state")).json();
  const symptoms = saved.rows.filter(
    (row: { category: string }) => row.category === "symptoms",
  );
  expect(symptoms).toHaveLength(1);
  expect(symptoms[0]).toMatchObject({
    id: symptom.id,
    date: "2020-01-02",
    data: { symptom: "Edited symptom", level: 3, notes: "" },
  });
  expect(symptoms[0].data).not.toHaveProperty("date");
});

for (const entry of [
  {
    category: "food",
    button: "Food",
    placeholder: "What did you eat?",
    submit: "Log Food",
    field: "note",
  },
  {
    category: "supplements",
    button: "Pills",
    placeholder: "e.g., Magnesium",
    submit: "Log Pills",
    field: "name",
  },
  {
    category: "gym",
    button: "Activity",
    placeholder: "e.g., Planet Fitness — Chest & Triceps",
    submit: "Log Activity",
    field: "activity",
  },
  {
    category: "medical",
    button: "Visits",
    placeholder: "e.g., Doctor visit, blood test, vaccination",
    submit: "Log Visit",
    field: "event",
  },
]) {
  test(`${entry.category} form creates, edits, reloads and deletes valid records`, async ({
    page,
  }) => {
    await login(page, await createAccount());
    await page.getByRole("button", { name: "Dashboard", exact: true }).click();
    await openAddEntry(page);
    await page.getByRole("button", { name: new RegExp(entry.button) }).click();
    const name = `${entry.category} regression`;
    await page.getByPlaceholder(entry.placeholder).fill(name);
    await page.getByRole("button", { name: entry.submit, exact: true }).click();
    const timeline = page.locator("#day-timeline-card");
    await openTimeline(page);
    await editEntry(timeline, name, { exact: true });
    await timeline
      .locator('input[type="text"], textarea')
      .first()
      .fill(`${name} edited`);
    await openTimeline(page);
    await timeline.locator('input[type="time"]').first().fill("12:34");
    // The edit shows at once, before the server has it; wait for the save
    // itself so the reload can't race ahead of it.
    const saved = page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/v1/commit") &&
        response.request().method() === "POST" &&
        (response.request().postData() ?? "").includes(`${name} edited`),
    );
    await openTimeline(page);
    await timeline.getByRole("button", { name: "Save", exact: true }).click();
    expect((await saved).status()).toBe(200);
    await openTimeline(page);
    await expect(
      timeline.getByText(`${name} edited`, { exact: true }),
    ).toBeVisible();
    await page.reload();
    const snapshot = await (await page.request.get("/api/v1/state")).json();
    expect(
      snapshot.rows.filter(
        (row: { category: string }) => row.category === entry.category,
      ),
    ).toEqual([
      expect.objectContaining({
        data: expect.objectContaining({
          [entry.field]: `${name} edited`,
          time: "12:34",
        }),
      }),
    ]);
    await page.getByRole("button", { name: "Dashboard", exact: true }).click();

    // The Date field — now on every entry type, not just a few — moves the
    // entry to a different day, and the view follows it there.
    await openTimeline(page);
    await editEntry(timeline, `${name} edited`, { exact: true });
    await openTimeline(page);
    await timeline.locator('input[type="date"]').fill("2020-01-02");
    await openTimeline(page);
    await timeline.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByLabel("Tracker date")).toHaveValue("2020-01-02");
    await openTimeline(page);
    await expect(
      timeline.getByText(`${name} edited`, { exact: true }),
    ).toBeVisible();

    await openTimeline(page);
    await editEntry(timeline, `${name} edited`, { exact: true });
    const deleted = page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/v1/commit") &&
        response.request().method() === "POST",
    );
    await openTimeline(page);
    await timeline.getByRole("button", { name: "Delete", exact: true }).click();
    expect((await deleted).status()).toBe(200);
    await openTimeline(page);
    await expect(
      timeline.getByText(`${name} edited`, { exact: true }),
    ).toHaveCount(0);
    expect(
      (await (await page.request.get("/api/v1/state")).json()).rows.filter(
        (row: { kind: string }) => row.kind === "entry",
      ),
    ).toHaveLength(0);
    await expect(page.getByRole("alert")).toHaveCount(0);
  });
}

test("weight forms, timezone and fasting actions persist schema-valid data", async ({
  page,
}) => {
  await login(page, await createAccount());
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByText("👤 Account", { exact: true }).click();
  await page.getByLabel("Tracker timezone").fill("UTC");
  await page
    .getByRole("button", { name: "Save timezone", exact: true })
    .click();
  await expect(
    page.getByText("Timezone saved. Existing dates are preserved."),
  ).toBeVisible();
  // Changing timezone preserves the selected date. Select today in the new
  // timezone before exercising live fasting actions, including around midnight.
  const todayKey = new Date().toISOString().slice(0, 10);
  await page.getByLabel("Tracker date").fill(todayKey);
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const targetWeightCard = page.locator("#weight-height-card");
  await targetWeightCard.getByText("⚖️ Weight & Height").click();
  await page.getByPlaceholder("e.g., 70").fill("65");
  await targetWeightCard
    .getByRole("button", { name: "Save", exact: true })
    .click();
  await expect(page.getByText("✓ Saved", { exact: true })).toBeVisible();
  const fastingGoalCard = page.locator("#fasting-goal-card");
  await fastingGoalCard.getByText("⏳ Fasting Goal").click();
  await fastingGoalCard.locator('input[type="number"]').fill("14");
  await fastingGoalCard.locator('input[type="time"]').fill("18:30");
  await fastingGoalCard
    .getByRole("button", { name: "Save", exact: true })
    .click();
  await expect(page.getByText("✓ Saved", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  // A weigh-in can be skipped, which persists, and undone. Once skipped,
  // the Weight card lives on Stats rather than the Dashboard.
  const openStats = () =>
    page
      .getByRole("button", { name: "Stats and History", exact: true })
      .click();
  await page.getByText("Mark as Skipped", { exact: true }).click();
  await expect(page.getByPlaceholder("e.g., 75.5")).toHaveCount(0);
  await openStats();
  const skipped = page.getByText("Today's weigh-in", { exact: true });
  await expect(skipped).toBeVisible();
  await page.reload();
  await openStats();
  await expect(skipped).toBeVisible();
  await skipped.click();
  await expect(skipped).toHaveCount(0);
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  for (const weight of ["70", "71"]) {
    // The second one is logged from the card's new home on Stats.
    if (weight === "71")
      await page.getByText("+ Log another entry", { exact: true }).click();
    await page.getByPlaceholder("e.g., 75.5").fill(weight);
    await page.getByRole("button", { name: "Log", exact: true }).click();
    // Logging a weight lands on the Charts so the new entry is seen in context.
    await expect(page.locator("canvas").first()).toBeVisible();
  }
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  const timeline = page.locator("#day-timeline-card");
  await openTimeline(page);
  await editEntry(timeline, "Weight: 71 kg", { exact: true });
  await openTimeline(page);
  await timeline.locator('input[type="number"]').first().fill("72");
  await openTimeline(page);
  await timeline.getByRole("button", { name: "Save", exact: true }).click();
  // The Date field also works for weight entries, and the view follows
  // the entry to its new date.
  await openTimeline(page);
  await editEntry(timeline, "Weight: 72 kg", { exact: true });
  await openTimeline(page);
  await timeline.locator('input[type="date"]').fill("2020-01-02");
  await openTimeline(page);
  await timeline.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByLabel("Tracker date")).toHaveValue("2020-01-02");
  await openTimeline(page);
  await expect(
    timeline.getByText("Weight: 72 kg", { exact: true }),
  ).toBeVisible();

  await openTimeline(page);
  await editEntry(timeline, "Weight: 72 kg", { exact: true });
  await openTimeline(page);
  await timeline.getByRole("button", { name: "Delete", exact: true }).click();
  await openTimeline(page);
  await expect(
    timeline.getByText("Weight: 72 kg", { exact: true }),
  ).toHaveCount(0);
  await page.getByLabel("Tracker date").fill(todayKey);
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  await page.getByRole("button", { name: "Start Fast", exact: true }).click();
  await openTimeline(page);
  await editEntry(timeline, /Fast started/);
  await openTimeline(page);
  await timeline.locator('input[type="time"]').fill("00:00");
  await openTimeline(page);
  await timeline.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  await openTimeline(page);
  await expect(timeline.getByText(/Fast started/)).toBeVisible();
  await stopFastNow(page);
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  await openTimeline(page);
  await editEntry(timeline, /Fast ended/);
  await openTimeline(page);
  await timeline.locator('input[type="time"]').first().fill("00:00");
  await openTimeline(page);
  await timeline.getByRole("button", { name: "Save", exact: true }).click();
  await openTimeline(page);
  await editEntry(timeline, /Fast ended/);
  const deletedFast = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/v1/commit") &&
      response.request().method() === "POST",
  );
  await openTimeline(page);
  await timeline.getByRole("button", { name: "Delete", exact: true }).click();
  expect((await deletedFast).status()).toBe(200);
  await openTimeline(page);
  await expect(timeline.getByText(/Fast ended/)).toHaveCount(0);
  await page.reload();
  const snapshot = await (await page.request.get("/api/v1/state")).json();
  expect(
    snapshot.rows.find((row: { kind: string }) => row.kind === "settings").data,
  ).toMatchObject({
    targetWeight: 65,
    fastingGoalHours: 14,
    fastingStartTime: "18:30",
    timezone: "UTC",
  });
  expect(
    snapshot.rows.filter((row: { kind: string }) => row.kind === "fast"),
  ).toHaveLength(0);
  expect(
    snapshot.rows.filter(
      (row: { category: string }) => row.category === "weight",
    ),
  ).toEqual([
    expect.objectContaining({
      data: expect.objectContaining({ weight: 70 }),
    }),
  ]);
  expect(
    snapshot.rows.find((row: { category: string }) => row.category === "weight")
      .data,
  ).not.toHaveProperty("target");
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("blood pressure readings save with an optional pulse, chart, edit, move dates and delete", async ({
  page,
}) => {
  await login(page, await createAccount());
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  await openAddEntry(page);
  await page
    .locator("#add-entry-card")
    .getByRole("button", { name: /Blood Pressure/ })
    .click();
  await page.getByPlaceholder("e.g., 120").fill("134");
  await page.getByPlaceholder("e.g., 80").fill("81");
  await page.getByPlaceholder("e.g., 72").fill("74");
  await page
    .getByRole("button", { name: "Log Blood Pressure", exact: true })
    .click();
  const timeline = page.locator("#day-timeline-card");
  await openTimeline(page);
  await expect(
    timeline.getByText("BP: 134/81 · Pulse 74", { exact: true }),
  ).toBeVisible();

  // A reading without a pulse is also valid and omits the "Pulse" suffix.
  await openAddEntry(page);
  await page
    .locator("#add-entry-card")
    .getByRole("button", { name: /Blood Pressure/ })
    .click();
  await page.getByPlaceholder("e.g., 120").fill("120");
  await page.getByPlaceholder("e.g., 80").fill("80");
  await page
    .getByRole("button", { name: "Log Blood Pressure", exact: true })
    .click();
  await openTimeline(page);
  await expect(timeline.getByText("BP: 120/80", { exact: true })).toBeVisible();

  await page
    .getByRole("button", { name: "Stats and History", exact: true })
    .click();
  await page.getByRole("button", { name: /Charts/ }).click();
  await expect(
    page.getByText("🩺 Blood Pressure Trend", { exact: true }),
  ).toBeVisible();
  await expect(page.locator("canvas").first()).toBeVisible();
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();

  await openTimeline(page);
  await editEntry(timeline, "BP: 120/80", { exact: true });
  await openTimeline(page);
  await timeline.locator('input[type="number"]').nth(1).fill("82");
  await openTimeline(page);
  await timeline.getByRole("button", { name: "Save", exact: true }).click();
  await openTimeline(page);
  await expect(timeline.getByText("BP: 120/82", { exact: true })).toBeVisible();

  // The Date field moves a blood pressure entry to a different day too.
  await openTimeline(page);
  await editEntry(timeline, "BP: 120/82", { exact: true });
  await openTimeline(page);
  await timeline.locator('input[type="date"]').fill("2020-01-02");
  await openTimeline(page);
  await timeline.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByLabel("Tracker date")).toHaveValue("2020-01-02");
  await openTimeline(page);
  await expect(timeline.getByText("BP: 120/82", { exact: true })).toBeVisible();

  await openTimeline(page);
  await editEntry(timeline, "BP: 120/82", { exact: true });
  // Reloading before the delete reaches the server would cancel it.
  const deleted = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/v1/commit") &&
      response.request().method() === "POST" &&
      (response.request().postData() ?? "").includes('"action":"delete"'),
  );
  await openTimeline(page);
  await timeline.getByRole("button", { name: "Delete", exact: true }).click();
  expect((await deleted).status()).toBe(200);
  await openTimeline(page);
  await expect(timeline.getByText("BP: 120/82", { exact: true })).toHaveCount(
    0,
  );

  await page.reload();
  const snapshot = await (await page.request.get("/api/v1/state")).json();
  const vitals = snapshot.rows.filter(
    (row: { category: string }) => row.category === "vitals",
  );
  expect(vitals).toEqual([
    expect.objectContaining({
      data: expect.objectContaining({
        systolic: 134,
        diastolic: 81,
        pulse: 74,
      }),
    }),
  ]);
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("sleep readings save with optional deep/REM, chart, edit, move dates and delete", async ({
  page,
}) => {
  await login(page, await createAccount());
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  await openAddEntry(page);
  await page
    .locator("#add-entry-card")
    .getByRole("button", { name: /Sleep/ })
    .click();
  await page.getByPlaceholder("e.g., 7", { exact: true }).fill("7");
  await page.getByPlaceholder("e.g., 30", { exact: true }).fill("30");
  await page.getByPlaceholder("e.g., 0", { exact: true }).fill("1");
  await page.getByPlaceholder("e.g., 56", { exact: true }).fill("12");
  await page.getByPlaceholder("e.g., 1", { exact: true }).fill("1");
  await page.getByPlaceholder("e.g., 9", { exact: true }).fill("36");
  await page.getByRole("button", { name: "Log Sleep", exact: true }).click();
  const timeline = page.locator("#day-timeline-card");
  await openTimeline(page);
  await expect(
    timeline.getByText("Sleep: 7.5h · Deep 1.2h · REM 1.6h", { exact: true }),
  ).toBeVisible();

  // A nap with no deep/REM breakdown is also valid, and multiple sleep
  // readings in one day (a nap alongside the night's sleep) both show up.
  await openAddEntry(page);
  await page
    .locator("#add-entry-card")
    .getByRole("button", { name: /Sleep/ })
    .click();
  await page.getByPlaceholder("e.g., 7", { exact: true }).fill("1");
  await page.getByPlaceholder("e.g., 30", { exact: true }).fill("12");
  await page.getByRole("button", { name: "Log Sleep", exact: true }).click();
  await openTimeline(page);
  await expect(
    timeline.getByText("Sleep: 1.2h", { exact: true }),
  ).toBeVisible();

  await page
    .getByRole("button", { name: "Stats and History", exact: true })
    .click();
  await page.getByRole("button", { name: /Charts/ }).click();
  await expect(
    page.getByText("😴 Sleep Duration", { exact: true }),
  ).toBeVisible();
  await expect(page.locator("canvas").first()).toBeVisible();
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();

  await openTimeline(page);
  await editEntry(timeline, "Sleep: 1.2h", { exact: true });
  await openTimeline(page);
  await timeline.locator('input[type="number"]').nth(0).fill("1");
  await openTimeline(page);
  await timeline.locator('input[type="number"]').nth(1).fill("30");
  await openTimeline(page);
  await timeline.getByRole("button", { name: "Save", exact: true }).click();
  await openTimeline(page);
  await expect(
    timeline.getByText("Sleep: 1.5h", { exact: true }),
  ).toBeVisible();

  // The Date field moves a sleep entry to a different day too.
  await openTimeline(page);
  await editEntry(timeline, "Sleep: 1.5h", { exact: true });
  await openTimeline(page);
  await timeline.locator('input[type="date"]').fill("2020-01-02");
  await openTimeline(page);
  await timeline.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByLabel("Tracker date")).toHaveValue("2020-01-02");
  await openTimeline(page);
  await expect(
    timeline.getByText("Sleep: 1.5h", { exact: true }),
  ).toBeVisible();

  await openTimeline(page);
  await editEntry(timeline, "Sleep: 1.5h", { exact: true });
  // Reloading before the delete reaches the server would cancel it.
  const deleted = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/v1/commit") &&
      response.request().method() === "POST" &&
      (response.request().postData() ?? "").includes('"action":"delete"'),
  );
  await openTimeline(page);
  await timeline.getByRole("button", { name: "Delete", exact: true }).click();
  expect((await deleted).status()).toBe(200);
  await openTimeline(page);
  await expect(timeline.getByText("Sleep: 1.5h", { exact: true })).toHaveCount(
    0,
  );

  await page.reload();
  const snapshot = await (await page.request.get("/api/v1/state")).json();
  const sleep = snapshot.rows.filter(
    (row: { category: string }) => row.category === "sleep",
  );
  expect(sleep).toEqual([
    expect.objectContaining({
      data: expect.objectContaining({
        totalHours: 7.5,
        deepHours: 1.2,
        remHours: 1.6,
      }),
    }),
  ]);
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("adding an entry while viewing a non-today date shows a clear warning", async ({
  page,
}) => {
  await login(page, await createAccount());
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  await expect(page.getByText(/not today\./)).toHaveCount(0);

  await page.getByLabel("Tracker date").fill("2020-01-02");
  // The Weight card shows it; the folded Add Entry card shows it once opened.
  await expect(
    page.getByText("This will be added to Jan 2, 2020, not today."),
  ).toHaveCount(1);
  await openAddEntry(page);
  await expect(
    page.getByText("This will be added to Jan 2, 2020, not today."),
  ).toHaveCount(2);

  await page
    .getByRole("button", { name: "Back to today", exact: true })
    .click();
  await expect(page.getByText(/not today\./)).toHaveCount(0);
});

test("switching to lbs converts target and logged weight for storage and back for display", async ({
  page,
}) => {
  await login(page, await createAccount());
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const targetWeightCard = page.locator("#weight-height-card");
  await targetWeightCard.getByText("⚖️ Weight & Height").click();
  await page.getByRole("button", { name: "lbs · ft/in" }).click();
  await page.getByPlaceholder("e.g., 70").fill("150");
  await targetWeightCard
    .getByRole("button", { name: "Save", exact: true })
    .click();
  await expect(page.getByText("✓ Saved", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  await expect(page.getByText("Weight (lbs)", { exact: true })).toBeVisible();
  await page.getByPlaceholder("e.g., 75.5").fill("160");
  await page.getByRole("button", { name: "Log", exact: true }).click();
  // Logging a weight lands on the Charts so the new entry is seen in context.
  // ...where the Weight card now sits, today's weigh-in being done.
  await expect(page.locator("canvas").first()).toBeVisible();
  await expect(
    page.getByText(formatWeight(toKg(160, "lbs"), "lbs"), { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText(formatWeight(toKg(150, "lbs"), "lbs"), { exact: true }),
  ).toBeVisible();
  // The History list shows weights in the account's unit too.
  await page
    .getByRole("button", { name: "Stats and History", exact: true })
    .click();
  await page.getByRole("button", { name: /List/ }).click();
  await expect(
    page.getByText(`Weight: ${formatWeight(toKg(160, "lbs"), "lbs")}`, {
      exact: true,
    }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();

  const snapshot = await (await page.request.get("/api/v1/state")).json();
  expect(
    snapshot.rows.find((row: { kind: string }) => row.kind === "settings").data,
  ).toMatchObject({ targetWeight: toKg(150, "lbs"), weightUnit: "lbs" });
  expect(
    snapshot.rows.find((row: { category: string }) => row.category === "weight")
      .data,
  ).toMatchObject({ weight: toKg(160, "lbs") });

  // Switching back to kg shows the same physical weight, converted.
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await targetWeightCard.getByText("⚖️ Weight & Height").click();
  await page.getByRole("button", { name: "kg · cm" }).click();
  await targetWeightCard
    .getByRole("button", { name: "Save", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Stats and History", exact: true })
    .click();
  // The Weight card sits with the Charts (the List was picked above).
  await page.getByRole("button", { name: /Charts/ }).click();
  await expect(
    page.getByText(formatWeight(toKg(160, "lbs"), "kg"), { exact: true }),
  ).toBeVisible();
});

for (const target of [
  {
    name: "Fasting",
    dashboardText: "🍽️ You're Eating!",
    historyFilterName: /Fasting/,
    chartTitle: "⏳ Fasting Duration",
  },
  {
    name: "Weight",
    dashboardText: "⚖️ Weight",
    historyFilterName: /Weight/,
    chartTitle: "⚖️ Weight Trend",
  },
]) {
  test(`Not tracking ${target.name} removes ${target.dashboardText} from the Dashboard, History filter and chart until tracked again`, async ({
    page,
  }) => {
    await login(page, await createAccount());
    await page.getByRole("button", { name: "Dashboard", exact: true }).click();
    await expect(
      page.getByText(target.dashboardText, { exact: true }),
    ).toBeVisible();

    await setTracked(page, target.name, false);

    await page.getByRole("button", { name: "Dashboard", exact: true }).click();
    await expect(
      page.getByText(target.dashboardText, { exact: true }),
    ).toHaveCount(0);
    // Not tracked still means it can be logged by hand.
    if (target.name === "Weight") {
      await openAddEntry(page);
      await expect(page.getByRole("button", { name: /Weight/ })).toBeVisible();
    }

    await page
      .getByRole("button", { name: "Stats and History", exact: true })
      .click();
    await page.getByRole("button", { name: /^🔍/ }).click();
    await expect(
      page.getByRole("button", { name: target.historyFilterName }),
    ).toHaveCount(0);
    await page.getByRole("button", { name: /Charts/ }).click();
    await expect(
      page.getByText(target.chartTitle, { exact: true }),
    ).toHaveCount(0);

    await page.reload();
    await expect(
      page.getByText(target.dashboardText, { exact: true }),
    ).toHaveCount(0);

    await setTracked(page, target.name, true);
    await page.getByRole("button", { name: "Dashboard", exact: true }).click();
    await expect(
      page.getByText(target.dashboardText, { exact: true }),
    ).toBeVisible();
  });
}

for (const target of [
  {
    name: "Blood Pressure",
    historyFilterName: /BP/,
    chartTitle: "🩺 Blood Pressure Trend",
  },
  {
    name: "Sleep",
    historyFilterName: /Sleep/,
    chartTitle: "😴 Sleep Duration",
  },
]) {
  test(`Not tracking ${target.name} removes it from the History filter and chart until tracked again`, async ({
    page,
  }) => {
    await login(page, await createAccount());
    await setTracked(page, target.name, false);

    await page
      .getByRole("button", { name: "Stats and History", exact: true })
      .click();
    await page.getByRole("button", { name: /^🔍/ }).click();
    await expect(
      page.getByRole("button", { name: target.historyFilterName }),
    ).toHaveCount(0);
    await page.getByRole("button", { name: /Charts/ }).click();
    await expect(
      page.getByText(target.chartTitle, { exact: true }),
    ).toHaveCount(0);

    await page.reload();
    await setTracked(page, target.name, true);
    await page
      .getByRole("button", { name: "Stats and History", exact: true })
      .click();
    await page.getByRole("button", { name: /List/ }).click();
    await page.getByRole("button", { name: /^🔍/ }).click();
    await expect(
      page.getByRole("button", { name: target.historyFilterName }),
    ).toBeVisible();
    await page.getByRole("button", { name: /Charts/ }).click();
    await expect(
      page.getByText(target.chartTitle, { exact: true }),
    ).toBeVisible();
  });
}

for (const schedule of [
  {
    category: "supplements",
    label: "Recurring Pills",
    tab: "Pills" as const,
    placeholder: "e.g., Magnesium",
  },
  {
    category: "gym",
    label: "Physical Activity",
    tab: "Activities" as const,
    placeholder: "e.g., Planet Fitness — Leg Day",
  },
]) {
  test(`${schedule.category} schedules and checklist actions save valid records`, async ({
    page,
  }) => {
    await login(page, await createAccount());
    await openRecurring(page, schedule.tab);
    if (!(await page.getByPlaceholder(schedule.placeholder).isVisible()))
      await page.getByText(`+ Add ${schedule.label}`, { exact: true }).click();
    const name = `${schedule.category} schedule`;
    const form = page
      .locator("div")
      .filter({
        has: page.getByRole("button", {
          name: `Add ${schedule.label}`,
          exact: true,
        }),
      })
      .filter({ has: page.getByPlaceholder(schedule.placeholder) })
      .last();
    await page.getByPlaceholder(schedule.placeholder).fill(name);
    await form.locator('input[type="time"]').fill("00:00");
    await form.locator("select").first().selectOption("weekly");
    await form.locator("select").nth(1).selectOption("1");
    await page
      .getByRole("button", { name: `Add ${schedule.label}`, exact: true })
      .click();
    const scheduleName = page.getByText(name, { exact: true });
    await expect(scheduleName).toBeVisible();
    await expect
      .poll(async () => (await scheduleName.boundingBox())?.width ?? 0)
      .toBeGreaterThan(50);
    await scheduleName.click();
    const editor = page
      .locator("div")
      .filter({ has: page.getByRole("button", { name: "Save", exact: true }) })
      .filter({ has: page.locator('input[type="text"]') })
      .last();
    await editor.locator('input[type="text"]').fill(`${name} edited`);
    await editor.locator("select").first().selectOption("daily");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await page
      .getByRole("button", { name: "Plan for Today", exact: true })
      .click();
    await foldRecurring(page);
    await page.getByText(`${name} edited`, { exact: true }).click();
    await page.getByText("Mark as Skipped", { exact: true }).click();
    await expect(page.getByText("Skipped", { exact: true })).toBeVisible();
    await page.getByText(`${name} edited`, { exact: true }).click();
    await expect(page.getByText("Skipped", { exact: true })).toHaveCount(0);
    await page.getByText(`${name} edited`, { exact: true }).click();
    await page.getByRole("button", { name: "Confirm", exact: true }).click();
    await page.getByText(`${name} edited`, { exact: true }).click();
    await page
      .getByRole("button", { name: "Yes, Unmark", exact: true })
      .click();
    // Dashboard has a separate confirmation form; exercise that path too.
    // The earlier unmark deliberately leaves the entry in the Day Timeline
    // log below, so scope to the Upcoming checklist card to disambiguate.
    await page.getByRole("button", { name: "Dashboard", exact: true }).click();
    const upcoming = page.locator("#upcoming-card");
    await upcoming.getByText(`${name} edited`, { exact: true }).click();
    await page.getByRole("button", { name: "Confirm", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Confirm", exact: true }),
    ).toHaveCount(0);
    await page.reload();
    const snapshot = await (await page.request.get("/api/v1/state")).json();
    expect(
      snapshot.rows.find((row: { kind: string }) => row.kind === "schedule")
        .data,
    ).toEqual({
      name: `${name} edited`,
      time: "00:00",
      frequency: "daily",
      createdDate: new Date().toISOString().slice(0, 10),
    });
    expect(
      snapshot.rows.filter((row: { kind: string }) => row.kind === "entry"),
    ).toHaveLength(2);
    await openRecurring(page, schedule.tab);
    await page
      .locator("#recurring-card")
      .getByText(`${name} edited`, { exact: true })
      .click();
    const removed = page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/v1/commit") &&
        response.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    expect((await removed).status()).toBe(200);
    expect(
      (await (await page.request.get("/api/v1/state")).json()).rows.filter(
        (row: { kind: string }) => row.kind === "schedule",
      ),
    ).toHaveLength(0);
    await expect(page.getByText(`${name} edited`, { exact: true })).toHaveCount(
      0,
    );
    await expect(page.getByRole("alert")).toHaveCount(0);
  });
}

test("confirming a recurring pill on another date logs it there but ticks off the scheduled day", async ({
  page,
}) => {
  await login(page, await createAccount());
  await openRecurring(page, "Pills");
  await page.getByText("+ Add Recurring Pills", { exact: true }).click();
  const addCard = page.locator("#add-recurring-pills-card");
  await addCard.getByPlaceholder("e.g., Magnesium").fill("Vit D + K");
  await addCard.locator('input[type="time"]').fill("00:00");
  await page
    .getByRole("button", { name: "Add Recurring Pills", exact: true })
    .click();

  await page
    .getByRole("button", { name: "Plan for Today", exact: true })
    .click();
  await foldRecurring(page);
  await page.getByText("Vit D + K", { exact: true }).click();
  const panel = page
    .locator("div")
    .filter({ has: page.getByRole("button", { name: "Confirm", exact: true }) })
    .filter({ has: page.locator('input[type="date"]') })
    .last();
  const today = new Date().toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 86_400_000)
    .toISOString()
    .slice(0, 10);
  const dateField = panel.locator('input[type="date"]');
  await expect(dateField).toHaveValue(today);
  await expect(dateField).toHaveAttribute("max", today);
  await dateField.fill(yesterday);
  await page.getByRole("button", { name: "Confirm", exact: true }).click();

  // Today's scheduled instance is ticked off: clicking it now offers unmark.
  await page.getByText("Vit D + K", { exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Yes, Unmark", exact: true }),
  ).toBeVisible();

  const snapshot = await (await page.request.get("/api/v1/state")).json();
  const logs = snapshot.rows.filter(
    (row: { kind: string; category: string }) =>
      row.kind === "entry" && row.category === "supplements",
  );
  expect(logs).toHaveLength(1);
  expect(logs[0]).toMatchObject({
    date: yesterday,
    data: expect.objectContaining({ name: "Vit D + K" }),
  });
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("History list: search by name, and edit an older entry in place without leaving the list", async ({
  page,
}) => {
  await login(page, await createAccount());
  const today = new Date().toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 86_400_000)
    .toISOString()
    .slice(0, 10);
  const logFood = async (date: string, note: string) => {
    await page.getByLabel("Tracker date").fill(date);
    await page.getByRole("button", { name: "Dashboard", exact: true }).click();
    await openAddEntry(page);
    await page.getByRole("button", { name: /Food/ }).click();
    await page.getByPlaceholder("What did you eat?").fill(note);
    await page.getByRole("button", { name: "Log Food" }).click();
    await openTimeline(page);
    await expect(
      page.locator("#day-timeline-card").getByText(note, { exact: true }),
    ).toBeVisible();
  };
  await logFood(yesterday, "Oatmeal with berries");
  await logFood(today, "Grilled salmon");

  await page
    .getByRole("button", { name: "Stats and History", exact: true })
    .click();
  await page.getByRole("button", { name: /List/ }).click();
  const search = page.getByLabel("Search");
  await search.fill("OAT");
  await expect(
    page.getByText("Oatmeal with berries", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Grilled salmon", { exact: true })).toHaveCount(
    0,
  );

  // Tapping an entry opens it; ✏️ Edit then opens the editor in place.
  await page.getByText("Oatmeal with berries", { exact: true }).click();
  await expect(page.getByRole("button", { name: "Save" })).toHaveCount(0);
  await page.getByRole("button", { name: "✏️ Edit" }).click();
  await page.locator("textarea").first().fill("Oatmeal with blueberries");
  await page.getByRole("button", { name: "Save", exact: true }).click();

  // Still on the list, with the search kept and the change shown in place.
  await expect(search).toHaveValue("OAT");
  await expect(
    page.getByText("Oatmeal with blueberries", { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Save" })).toHaveCount(0);

  // Editing from History keeps the entry on its own day.
  const snapshot = await (await page.request.get("/api/v1/state")).json();
  expect(
    snapshot.rows.find(
      (row: { category: string; data: { note?: string } }) =>
        row.category === "food" && row.data.note === "Oatmeal with blueberries",
    ),
  ).toMatchObject({ date: yesterday });
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("History list shows entries compact or in full, and one entry can be opened to read it all", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, await createAccount());
  const long =
    "Oat milk cappuccino, sourdough bread with olive oil and za'atar, two boiled eggs";
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  await openAddEntry(page);
  await page.getByRole("button", { name: /Food/ }).click();
  await page.getByPlaceholder("What did you eat?").fill(long);
  await page.getByRole("button", { name: "Log Food" }).click();
  await page
    .getByRole("button", { name: "Stats and History", exact: true })
    .click();
  await page.getByRole("button", { name: /List/ }).click();

  const label = page.getByText(long, { exact: true });
  const cutOff = () =>
    label.evaluate((el) => el.scrollWidth > el.clientWidth + 1);
  const compact = page.getByRole("button", { name: "Compact" });
  const full = page.getByRole("button", { name: "Full" });
  const edit = page.getByRole("button", { name: "✏️ Edit" });

  // Compact by default: one line, cut off, no Edit link.
  await expect(compact).toHaveAttribute("aria-pressed", "true");
  expect(await cutOff()).toBe(true);
  await expect(edit).toHaveCount(0);

  // Tapping one entry shows it all, with an Edit link but no editor.
  await label.click();
  expect(await cutOff()).toBe(false);
  await expect(label).toHaveCSS("white-space", "pre-line");
  await expect(edit).toBeVisible();
  await expect(page.getByRole("button", { name: "Save" })).toHaveCount(0);
  await label.click();
  expect(await cutOff()).toBe(true);
  await expect(edit).toHaveCount(0);

  // Full wraps every entry without Edit links, and is remembered.
  await full.click();
  expect(await cutOff()).toBe(false);
  await expect(edit).toHaveCount(0);
  await page.reload();
  await page
    .getByRole("button", { name: "Stats and History", exact: true })
    .click();
  await page.getByRole("button", { name: /List/ }).click();
  await expect(full).toHaveAttribute("aria-pressed", "true");
  expect(await cutOff()).toBe(false);
  await compact.click();
  expect(await cutOff()).toBe(true);
});

test("Weight Trend switches between mornings, evenings and both, and remembers the pick", async ({
  page,
}) => {
  await login(page, await createAccount());
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  await page.getByPlaceholder("e.g., 75.5").fill("70");
  await page.getByRole("button", { name: "Log", exact: true }).click();
  // A morning weigh-in only: set its time to 8:00 AM.
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  const timeline = page.locator("#day-timeline-card");
  await openTimeline(page);
  await editEntry(timeline, "Weight: 70 kg", { exact: true });
  await openTimeline(page);
  await timeline.locator('input[type="time"]').fill("08:00");
  await openTimeline(page);
  await timeline.getByRole("button", { name: "Save", exact: true }).click();

  await page
    .getByRole("button", { name: "Stats and History", exact: true })
    .click();
  await page.getByRole("button", { name: /Charts/ }).click();
  const mornings = page.getByRole("button", { name: "Mornings" });
  const evenings = page.getByRole("button", { name: "Evenings" });
  const both = page.getByRole("button", { name: "Both" });
  await expect(mornings).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("canvas").first()).toBeVisible();

  await evenings.click();
  await expect(evenings).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByText("No evening weigh-ins (noon or later) in this date range."),
  ).toBeVisible();

  await both.click();
  await expect(
    page.getByText("No evening weigh-ins (noon or later) in this date range."),
  ).toHaveCount(0);

  await page.reload();
  await page
    .getByRole("button", { name: "Stats and History", exact: true })
    .click();
  await page.getByRole("button", { name: /Charts/ }).click();
  await expect(both).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("logging an evening weight shows it on the chart without changing the saved Mornings pick", async ({
  page,
}) => {
  const now = new Date();
  now.setHours(20, 30, 0, 0);
  await page.clock.setFixedTime(now);
  await login(page, await createAccount());
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  await page.getByPlaceholder("e.g., 75.5").fill("71");
  await page.getByRole("button", { name: "Log", exact: true }).click();

  const mornings = page.getByRole("button", { name: "Mornings" });
  const evenings = page.getByRole("button", { name: "Evenings" });
  await expect(evenings).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("canvas").first()).toBeVisible();

  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  await page
    .getByRole("button", { name: "Stats and History", exact: true })
    .click();
  await page.getByRole("button", { name: /Charts/ }).click();
  await expect(mornings).toHaveAttribute("aria-pressed", "true");
});

test("Add Entry has a Weight tile that logs at a chosen time and opens the chart on that half", async ({
  page,
}) => {
  await login(page, await createAccount());
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  await openAddEntry(page);
  await page.getByRole("button", { name: /Weight/ }).click();
  await page.getByLabel("Weight (kg)").fill("72.4");
  await page.getByLabel("Time", { exact: true }).fill("21:15");
  await page.getByRole("button", { name: "Log Weight", exact: true }).click();

  await expect(page.getByRole("button", { name: "Evenings" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator("canvas").first()).toBeVisible();

  const snapshot = await (await page.request.get("/api/v1/state")).json();
  expect(
    snapshot.rows.find((row: { category: string }) => row.category === "weight")
      .data,
  ).toMatchObject({ weight: 72.4, time: "21:15" });
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("on a phone, a slim top bar shows whose Spartacus and the day, and the tabs sit at the bottom", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, await createAccount());
  const bar = page.getByTestId("top-bar");
  const calendar = bar.getByTestId("day-calendar");
  // "Me" on the name chip, today's day on the little calendar.
  await expect(page.getByTestId("person-chip")).toHaveText("👩 Me ▾");
  const today = await page.getByLabel("Tracker date").inputValue();
  await expect(calendar).toContainText(String(Number(today.slice(8, 10))));
  await expect(bar).toHaveCSS("background-color", "rgb(107, 70, 193)");
  await expect(
    page.getByRole("button", { name: "Back to today", exact: true }),
  ).toHaveCount(0);
  const top = await bar.boundingBox();
  expect(top!.height).toBeLessThan(80);

  // The tabs stay fixed at the bottom of the screen, with short labels.
  const tabs = page.getByRole("navigation", { name: "Tabs" });
  for (const label of ["Home", "Stats", "Plan", "Settings"])
    await expect(tabs).toContainText(label);
  const tabsBox = await tabs.boundingBox();
  expect(Math.round(tabsBox!.y + tabsBox!.height)).toBe(844);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  expect(Math.round((await tabs.boundingBox())!.y)).toBe(
    Math.round(tabsBox!.y),
  );
  await tabs.getByRole("button", { name: "Plan for Today" }).click();
  await expect(
    tabs.getByRole("button", { name: "Plan for Today" }),
  ).toHaveAttribute("aria-current", "page");

  // Another day: its date beside the chip, and a way back to today.
  await page.getByRole("button", { name: "Previous day" }).click();
  await expect(bar).toContainText("Back to today");
  await expect(page.getByLabel("Tracker date")).not.toHaveValue(today);
  await page
    .getByRole("button", { name: "Back to today", exact: true })
    .click();
  await expect(page.getByLabel("Tracker date")).toHaveValue(today);
  await expect(bar).not.toContainText("Back to today");
  // 💪 goes back Home.
  await page.getByRole("heading", { level: 1 }).click();
  await expect(tabs.getByRole("button", { name: "Dashboard" })).toHaveAttribute(
    "aria-current",
    "page",
  );
});

test("Timeline entries are folded to name and time, and open on tap for reading", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, await createAccount());
  await openAddEntry(page);
  await page.getByRole("button", { name: /Food/ }).click();
  const meal =
    "Coffee with half and half, baby red and green leaf lettuce, blue cheese, roasted almonds";
  await page.getByPlaceholder("What did you eat?").fill(meal);
  // Details start folded.
  await page.getByRole("button", { name: "+ Add details" }).click();
  await page
    .getByPlaceholder("e.g., Felt bloated after")
    .fill("blue cheese, possibly gorgonzola");
  await page.getByRole("button", { name: "Log Food", exact: true }).click();

  await openTimeline(page);
  const timeline = page.locator("#day-timeline-card");
  const name = timeline.getByText(meal, { exact: true });
  const notes = timeline.getByText("blue cheese, possibly gorgonzola");
  // Folded: the name stops after two lines, notes and Edit stay hidden.
  const folded = (await name.boundingBox())!.height;
  expect(folded).toBeLessThan(60);
  await expect(notes).toHaveCount(0);
  await expect(
    timeline.getByRole("button", { name: "Edit", exact: true }),
  ).toHaveCount(0);

  // Tapped: the whole name, its notes and an Edit button.
  await name.click();
  await expect(notes).toBeVisible();
  expect((await name.boundingBox())!.height).toBeGreaterThan(folded + 10);
  await expect(
    timeline.getByRole("button", { name: "Edit", exact: true }),
  ).toBeVisible();
  // Tapped again: folded.
  await name.click();
  await expect(notes).toHaveCount(0);

  await editEntry(timeline, meal, { exact: true });
  await expect(timeline.locator("textarea").first()).toHaveValue(meal);
});

test("on a phone, an entry's Date and Time fields stay inside the edit form", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, await createAccount());
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  await openAddEntry(page);
  await page.getByRole("button", { name: /Food/ }).click();
  await page.getByPlaceholder("What did you eat?").fill("Toast");
  await page.getByRole("button", { name: "Log Food" }).click();
  const timeline = page.locator("#day-timeline-card");
  await openTimeline(page);
  await editEntry(timeline, "Toast");
  const date = timeline.locator('input[type="date"]');
  const time = timeline.locator('input[type="time"]');
  const save = timeline.getByRole("button", { name: "Save", exact: true });
  const form = save.locator("xpath=ancestor::div[2]");
  const formBox = (await form.boundingBox())!;
  // Time and the meal's Until field both have to fit.
  for (const field of [date, ...(await time.all())]) {
    const box = (await field.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(formBox.x);
    expect(box.x + box.width).toBeLessThanOrEqual(formBox.x + formBox.width);
  }
  // Too narrow for both side by side, Time wraps below Date.
  expect((await time.first().boundingBox())!.y).toBeGreaterThan(
    (await date.boundingBox())!.y,
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test("Today's Plan Completion sits at the top of the Plan screen, not on the Dashboard", async ({
  page,
}) => {
  await login(page, await createAccount());
  await openRecurring(page, "Pills");
  await page.getByText("+ Add Recurring Pills", { exact: true }).click();
  const addCard = page.locator("#add-recurring-pills-card");
  await addCard.getByPlaceholder("e.g., Magnesium").fill("Magnesium");
  await addCard.locator('input[type="time"]').fill("00:00");
  await page
    .getByRole("button", { name: "Add Recurring Pills", exact: true })
    .click();
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  await openAddEntry(page);
  await page.getByRole("button", { name: /Food/ }).click();
  await page.getByPlaceholder("What did you eat?").fill("Toast");
  await page.getByRole("button", { name: "Log Food" }).click();

  // Not on the Dashboard any more.
  await expect(page.locator("#plan-completion-card")).toHaveCount(0);

  // At the top of Plan, open: the percentage and the counts.
  await page
    .getByRole("button", { name: "Plan for Today", exact: true })
    .click();
  const card = page.locator("#plan-completion-card");
  await expect(card).toContainText("🎯 Today's Plan Completion");
  await expect(card.getByText("0%", { exact: true })).toBeVisible();
  await expect(card).toContainText("0 done · 0 skipped · 1 pending");
  const cardFirst = await card.evaluate(
    (node) =>
      node.parentElement!.firstElementChild === node ||
      node.parentElement!.firstElementChild!.contains(node),
  );
  expect(cardFirst).toBe(true);
  // Tapping the title folds it to one line.
  await card.getByText("🎯 Today's Plan Completion", { exact: true }).click();
  await expect(card.getByText("0%", { exact: true })).toHaveCount(0);
  await expect(card).toContainText("0% · 0 done · 0 skipped · 1 pending");
  // Another day: just "Plan Completion".
  await page.getByRole("button", { name: "Next day" }).click();
  await expect(card).not.toContainText("Today's");
});

test("while eating, each meal shows as an apple on the eating bar, with the time since the last one", async ({
  page,
}) => {
  await login(page, await createAccount());
  await page.getByRole("button", { name: "Start Fast", exact: true }).click();
  await stopFastNow(page);
  await expect(page.getByTestId("meal-marks")).toHaveCount(0);
  // The middle of the times row says how long since the last meal.
  const since = page.getByTestId("eating-since-last-meal");
  await expect(since).toHaveText("No meal yet");
  await openAddEntry(page);
  await page.getByRole("button", { name: /Food/ }).click();
  await page.getByPlaceholder("What did you eat?").fill("Matcha latte");
  await page.getByRole("button", { name: "Log Food", exact: true }).click();
  await expect(since).toHaveText(/^(\d+h )?\d+m ago$/);
  const marks = page.getByTestId("meal-marks");
  const apple = marks.getByRole("button", { name: /^Meal: Matcha latte · / });
  await expect(apple).toBeVisible();
  // Tapping it shows what and when; tapping elsewhere hides it again.
  await apple.click();
  await expect(marks.getByRole("status")).toContainText("Matcha latte · ");
  await page.getByTestId("top-bar").click({ position: { x: 200, y: 10 } });
  await expect(marks.getByRole("status")).toHaveCount(0);
});

test("Upcoming links to the Plan screen, and stays as one line once everything's handled", async ({
  page,
}) => {
  await login(page, await createAccount());
  await openRecurring(page, "Pills");
  await page.getByText("+ Add Recurring Pills", { exact: true }).click();
  const addCard = page.locator("#add-recurring-pills-card");
  await addCard.getByPlaceholder("e.g., Magnesium").fill("Magnesium");
  await addCard.locator('input[type="time"]').fill("00:00");
  await page
    .getByRole("button", { name: "Add Recurring Pills", exact: true })
    .click();
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  const upcoming = page.locator("#upcoming-card");
  const planTab = page.getByRole("button", {
    name: "Plan for Today",
    exact: true,
  });
  await upcoming
    .getByRole("button", { name: "See plan for today ›", exact: true })
    .click();
  await expect(planTab).toHaveAttribute("aria-current", "page");

  // Skipped: Upcoming shrinks to one line that still leads to the plan.
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  await upcoming.getByText("Magnesium", { exact: true }).click();
  await upcoming.getByText("Mark as Skipped", { exact: true }).click();
  await expect(upcoming).toContainText("Nothing else planned today");
  await upcoming
    .getByRole("button", { name: "See plan ›", exact: true })
    .click();
  await expect(planTab).toHaveAttribute("aria-current", "page");
});

test("while fasting, the details show the last eating window with its meals", async ({
  page,
}) => {
  await login(page, await createAccount());
  await page.getByRole("button", { name: "Start Fast", exact: true }).click();
  await stopFastNow(page);
  await openAddEntry(page);
  await page.getByRole("button", { name: /Food/ }).click();
  await page.getByPlaceholder("What did you eat?").fill("Matcha latte");
  await page.getByRole("button", { name: "Log Food", exact: true }).click();
  await expect(page.getByTestId("meal-marks")).toBeVisible();
  await page.getByRole("button", { name: "Start Fast", exact: true }).click();

  // Folded away until the details are opened.
  const fasting = page.locator("#fasting-card");
  const window = fasting.getByTestId("last-eating-window");
  await expect(window).toHaveCount(0);
  await fasting.getByRole("button", { name: /You're Fasting!/ }).click();
  await expect(window).toContainText(/Eating window .+ – .+ · 1 meal/);
  const apple = window.getByRole("button", { name: /^Meal: Matcha latte · / });
  await apple.click();
  await expect(window.getByRole("status")).toContainText("Matcha latte · ");
  // Closing the details hides it again.
  await fasting.getByRole("button", { name: /You're Fasting!/ }).click();
  await expect(window).toHaveCount(0);
});

test("Skip all remaining skips everything still open, can be undone, and one can be un-skipped", async ({
  page,
}) => {
  await login(page, await createAccount());
  const seeded = await page.request.post("/api/v1/commit", {
    headers: {
      origin: "http://localhost:4173",
      "idempotency-key": crypto.randomUUID(),
    },
    data: {
      operations: ["Magnesium", "Vitamin D", "Zinc"].map((name, i) => ({
        action: "put",
        row: {
          id: crypto.randomUUID(),
          kind: "schedule",
          date: null,
          category: "supplements",
          revision: 0,
          data: { name, time: `0${i + 7}:00`, frequency: "daily" },
        },
      })),
    },
  });
  expect(seeded.status()).toBe(200);
  await page.reload();
  await page
    .getByRole("button", { name: "Plan for Today", exact: true })
    .click();
  const skipped = (name: string) =>
    expect(page.getByText(name, { exact: true })).toHaveCSS(
      "text-decoration-line",
      "line-through",
    );
  const notSkipped = (name: string) =>
    expect(page.getByText(name, { exact: true })).not.toHaveCSS(
      "text-decoration-line",
      "line-through",
    );

  // Asked first; Cancel leaves everything as it was.
  await page.getByRole("button", { name: "Skip all remaining" }).click();
  const confirm = page.locator("#skip-all-confirm");
  await expect(confirm).toContainText("Skip the 3 items left today?");
  await confirm.getByRole("button", { name: "Cancel", exact: true }).click();
  await notSkipped("Magnesium");

  await page.getByRole("button", { name: "Skip all remaining" }).click();
  await confirm.getByRole("button", { name: "Skip all", exact: true }).click();
  await expect(page.getByText("Skipped 3 items")).toBeVisible();
  for (const name of ["Magnesium", "Vitamin D", "Zinc"]) await skipped(name);

  // Undo puts them all back.
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  for (const name of ["Magnesium", "Vitamin D", "Zinc"]) await notSkipped(name);

  // Skip all again, then un-skip one by tapping it.
  await page.getByRole("button", { name: "Skip all remaining" }).click();
  await confirm.getByRole("button", { name: "Skip all", exact: true }).click();
  await skipped("Zinc");
  await page.getByText("Zinc", { exact: true }).click();
  await notSkipped("Zinc");
  await skipped("Magnesium");
});

test("a timezone change shows on the Timeline in slate grey, not fasting green", async ({
  page,
}) => {
  await login(page, await createAccount());
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByText("👤 Account", { exact: true }).click();
  await page.getByLabel("Tracker timezone").fill("Pacific/Chatham");
  await page.getByRole("button", { name: "Save timezone" }).click();
  // The device's own zone differs, so the app logs the change and adopts
  // the device's zone again; wait until that's stored, then start afresh.
  await expect
    .poll(
      async () =>
        (await (await page.request.get("/api/v1/state")).json()).rows.some(
          (row: { category: string }) => row.category === "timezone",
        ),
      { timeout: 15000 },
    )
    .toBe(true);
  await page.reload();
  await openTimeline(page);
  const card = page
    .locator("#day-timeline-card")
    .locator("[data-open]")
    .filter({ hasText: "Timezone changed" });
  await expect(card).toHaveCSS("background-color", "rgb(241, 243, 246)");
  // Edit opens the timezone change's own form, not the fast-start editor.
  await card.click();
  await page
    .locator("#day-timeline-card")
    .getByRole("button", { name: "Edit", exact: true })
    .click();
  const timeline = page.locator("#day-timeline-card");
  await expect(timeline.getByText("From", { exact: true })).toBeVisible();
  await expect(timeline.locator('input[type="text"]').first()).toHaveValue(
    "Pacific/Chatham",
  );
  await expect(timeline.getByText("Actual fast start time")).toHaveCount(0);
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("the Fasting card edits a running fast's start time in place", async ({
  page,
}) => {
  const email = await createAccount();
  await login(page, email);
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  await page.getByRole("button", { name: "Start Fast", exact: true }).click();
  const fasting = page.locator("#fasting-card");
  const yesterday = new Date(Date.now() - 86_400_000)
    .toISOString()
    .slice(0, 10);

  // The status is the card's title; tapping it opens the stats and the
  // Edit start time link.
  const header = fasting.getByRole("button", { name: /You're Fasting!/ });
  await expect(header).toHaveText(/^⏳ You're Fasting!/);
  // A bar runs from the fast's start to its goal, with an arrow at "now".
  const progress = fasting.locator("#fasting-progress");
  // The elapsed time is the big number beside the status; no "to go" line.
  await expect(fasting.getByTestId("fasting-elapsed")).toHaveText(/^0h \d+m$/);
  await expect(progress).not.toContainText("to go");
  // Stop Fast sits on the title row, to the right of the status.
  const stop = fasting.getByRole("button", { name: "Stop Fast" });
  const [stopBox, headerBox] = await Promise.all(
    [stop, header].map(async (el) => (await el.boundingBox())!),
  );
  expect(
    Math.abs(
      stopBox.y + stopBox.height / 2 - (headerBox.y + headerBox.height / 2),
    ),
  ).toBeLessThan(8);
  expect(stopBox.x).toBeGreaterThan(headerBox.x + headerBox.width);
  // The big elapsed time sits above the bar, between start and goal times.
  const elapsedBox = (await fasting
    .getByTestId("fasting-elapsed")
    .boundingBox())!;
  expect(elapsedBox.y).toBeGreaterThan(headerBox.y + headerBox.height);
  await expect(
    fasting.getByRole("button", { name: "Edit start time" }),
  ).toHaveCount(0);
  await header.click();
  await expect(header).toHaveAttribute("aria-expanded", "true");
  await expect(header).not.toContainText("·");

  // Cancel leaves the start time alone.
  await fasting.getByRole("button", { name: "Edit start time" }).click();
  await expect(fasting.getByRole("button", { name: "Stop Fast" })).toHaveCount(
    0,
  );
  await fasting.getByLabel("Actual fast start time").fill("20:00");
  await fasting.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(progress.getByText("8:00 PM", { exact: true })).toHaveCount(0);

  await fasting.getByRole("button", { name: "Edit start time" }).click();
  await fasting.getByLabel("Actual fast start date").fill(yesterday);
  await fasting.getByLabel("Actual fast start time").fill("20:00");
  const saved = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/v1/commit") &&
      response.request().method() === "POST",
  );
  await fasting.getByRole("button", { name: "Save", exact: true }).click();
  expect((await saved).status()).toBe(200);
  await expect(progress.getByText("8:00 PM", { exact: true })).toBeVisible();
  // Opened, the details show the goal and when the fast ends, not a second
  // copy of the big elapsed time.
  await expect(fasting.getByText("Fast Ends", { exact: true })).toBeVisible();
  await expect(fasting.getByText("Elapsed", { exact: true })).toHaveCount(0);
  await expect(
    fasting.getByRole("button", { name: "Stop Fast" }),
  ).toBeVisible();
  // At least 4 hours have passed since 8 PM yesterday.
  await expect(fasting.getByTestId("fasting-elapsed")).toHaveText(
    /^([4-9]|\d\d)h \d+m$/,
  );

  await page.reload();
  await expect(progress.getByText("8:00 PM", { exact: true })).toBeVisible();
  await expect(fasting.getByText("Fast Ends", { exact: true })).toHaveCount(0);
  await header.click();
  await expect(fasting.getByText("Fast Ends", { exact: true })).toBeVisible();
  await header.click();
  await expect(fasting.getByText("Fast Ends", { exact: true })).toHaveCount(0);
});

test("the Weight card moves to Stats, above Weight Trend, once today's weigh-in is logged or skipped", async ({
  page,
}) => {
  await login(page, await createAccount());
  const dashboardWeight = page.getByText("⚖️ Weight", { exact: true });
  const addEntry = page.getByRole("button", {
    name: "➕ Add entry",
    exact: true,
  });
  const comesBefore = async (first: Locator, second: Locator) =>
    first.evaluate(
      (a, b) =>
        !!(a.compareDocumentPosition(b!) & Node.DOCUMENT_POSITION_FOLLOWING),
      await second.elementHandle(),
    );
  const openStats = () =>
    page
      .getByRole("button", { name: "Stats and History", exact: true })
      .click();
  const openDashboard = () =>
    page.getByRole("button", { name: "Dashboard", exact: true }).click();

  // Pending: a reminder near the top of the Dashboard, not on Stats.
  await expect(dashboardWeight).toBeVisible();
  expect(await comesBefore(dashboardWeight, addEntry)).toBe(true);
  await openStats();
  await expect(page.getByText("⚖️ Weight Trend")).toBeVisible();
  await expect(page.getByText("⚖️ Weight", { exact: true })).toHaveCount(0);

  // Skipped: gone from the Dashboard, on Stats above Weight Trend.
  await openDashboard();
  await page.getByText("Mark as Skipped", { exact: true }).click();
  await expect(dashboardWeight).toHaveCount(0);
  await openStats();
  const statsWeight = page.getByText("⚖️ Weight", { exact: true });
  await expect(statsWeight).toBeVisible();
  expect(
    await comesBefore(statsWeight, page.getByText("⚖️ Weight Trend")),
  ).toBe(true);

  // Undoing the skip from Stats puts the reminder back on the Dashboard.
  await page.getByText("Today's weigh-in", { exact: true }).click();
  await expect(statsWeight).toHaveCount(0);
  await openDashboard();
  await expect(page.getByPlaceholder("e.g., 75.5")).toBeVisible();

  // Logged: the card with today's weight is on Stats, not the Dashboard.
  await page.getByPlaceholder("e.g., 75.5").fill("70");
  await page.getByRole("button", { name: "Log", exact: true }).click();
  await openDashboard();
  await openTimeline(page);
  await expect(page.locator("#day-timeline-card")).toBeVisible();
  await expect(dashboardWeight).toHaveCount(0);
  await openStats();
  await expect(statsWeight).toBeVisible();
  await expect(page.getByText("Today's Weight", { exact: true })).toBeVisible();
  await expect(page.getByText("+ Log another entry")).toBeVisible();
});

test("the eating view of the Fasting card edits when the last fast ended", async ({
  page,
}) => {
  await login(page, await createAccount());
  const start = Date.parse("2026-03-09T20:00:00Z");
  const end = Date.parse("2026-03-10T12:00:00Z");
  const seeded = await page.request.post("/api/v1/commit", {
    headers: {
      origin: "http://localhost:4173",
      "idempotency-key": crypto.randomUUID(),
    },
    data: {
      operations: [
        {
          kind: "settings",
          date: null,
          category: null,
          data: {
            targetWeight: "",
            fastingGoalHours: 16,
            fastingStartTime: "20:00",
            timezone: "UTC",
          },
        },
        {
          // A finished fast lives on the day it ended.
          kind: "fast",
          date: "2026-03-10",
          category: null,
          data: {
            startTimestampMs: start,
            endTimestampMs: end,
            timezone: "UTC",
          },
        },
      ].map((row) => ({
        action: "put",
        row: { ...row, id: crypto.randomUUID(), revision: 0 },
      })),
    },
  });
  expect(seeded.status()).toBe(200);
  await page.clock.setFixedTime(new Date("2026-03-10T15:00:00Z"));
  await page.reload();
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();

  const fasting = page.locator("#fasting-card");
  const startNow = fasting.getByRole("button", { name: "Start Fast" });
  // The status is the title, beside Start Fast; the details are folded.
  const eating = fasting.getByRole("button", { name: /You're Eating!/ });
  await expect(eating).toHaveAttribute("aria-expanded", "false");
  await expect(startNow).toBeVisible();
  await expect(fasting.getByText("12:00 PM", { exact: true })).toBeVisible();
  await expect(fasting.getByText("Last fast 16h")).toHaveCount(0);
  await expect(
    fasting.getByRole("button", { name: "Edit end time" }),
  ).toHaveCount(0);
  await eating.click();
  await expect(fasting.getByText("Last fast 16h")).toBeVisible();
  await expect(fasting.getByText(/0h \d+m in · /)).toHaveCount(0);
  await expect(fasting.getByText(/3h 0m in · /)).toBeVisible();

  await fasting.getByRole("button", { name: "Edit end time" }).click();
  await expect(startNow).toHaveCount(0);
  const date = fasting.getByLabel("Actual fast end date");
  const time = fasting.getByLabel("Actual fast end time");
  await expect(date).toHaveValue("2026-03-10");
  await expect(time).toHaveValue("12:00");

  // Neither in the future nor before the fast started.
  await time.fill("16:00");
  await fasting.getByRole("button", { name: "Save", exact: true }).click();
  await expect(fasting.getByRole("alert")).toHaveText(
    "The end time can't be in the future.",
  );
  await date.fill("2026-03-09");
  await time.fill("19:00");
  await fasting.getByRole("button", { name: "Save", exact: true }).click();
  await expect(fasting.getByRole("alert")).toContainText(
    "it has to end after that",
  );

  // Cancel leaves it alone.
  await fasting.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(startNow).toBeVisible();
  await expect(fasting.getByText("Last fast 16h")).toBeVisible();

  await fasting.getByRole("button", { name: "Edit end time" }).click();
  await time.fill("13:30");
  const saved = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/v1/commit") &&
      response.request().method() === "POST",
  );
  await fasting.getByRole("button", { name: "Save", exact: true }).click();
  expect((await saved).status()).toBe(200);
  await expect(fasting.getByText("Last fast 17.5h")).toBeVisible();
  await expect(fasting.getByText("1:30 PM", { exact: true })).toBeVisible();
  await expect(startNow).toBeVisible();

  await page.reload();
  await eating.click();
  await expect(fasting.getByText("Last fast 17.5h")).toBeVisible();
  const snapshot = await (await page.request.get("/api/v1/state")).json();
  expect(
    snapshot.rows.find((row: { kind: string }) => row.kind === "fast"),
  ).toMatchObject({
    data: {
      startTimestampMs: start,
      endTimestampMs: Date.parse("2026-03-10T13:30:00Z"),
    },
  });
});

test("weight and fasting goals update accurately at completion, across DST, and after reload", async ({
  page,
}) => {
  await login(page, await createAccount());
  const start = Date.parse("2026-03-07T21:00:00Z");
  const end = Date.parse("2026-03-08T13:00:00Z");
  const response = await page.request.post("/api/v1/commit", {
    headers: {
      origin: "http://localhost:4173",
      "idempotency-key": crypto.randomUUID(),
    },
    data: {
      operations: [
        {
          kind: "settings",
          date: null,
          category: null,
          data: {
            targetWeight: 65,
            fastingGoalHours: 16,
            fastingStartTime: "16:00",
            timezone: "America/New_York",
          },
        },
        {
          kind: "fast",
          date: null,
          category: null,
          data: {
            startTimestampMs: start,
            endTimestampMs: null,
            timezone: "America/New_York",
          },
        },
        {
          kind: "entry",
          date: "2026-03-08",
          category: "weight",
          data: { weight: 69, time: "08:00" },
        },
        {
          kind: "entry",
          date: "2026-03-08",
          category: "weight",
          data: { weight: 70, time: "07:00" },
        },
      ].map((row) => ({
        action: "put",
        row: { ...row, id: crypto.randomUUID(), revision: 0 },
      })),
    },
  });
  expect(response.status()).toBe(200);
  await page.clock.setFixedTime(new Date(end - 1000));
  await page.reload();
  // The running fast's stats are folded away until the header is tapped.
  const fastHeader = page.getByRole("button", { name: /You're Fasting!/ });
  await expect(fastHeader).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByText("Fast Ends", { exact: true })).toHaveCount(0);
  const arrow = page.getByTestId("fasting-progress-arrow");
  const arrowLeft = () =>
    arrow.evaluate((el) => parseFloat((el as HTMLElement).style.left));
  const elapsed = page.getByTestId("fasting-elapsed");
  await expect(elapsed).toHaveText("15h 59m");
  await expect(elapsed).toHaveCSS("color", "rgb(51, 51, 51)");
  expect(await arrowLeft()).toBeGreaterThan(99.9);
  expect(await arrowLeft()).toBeLessThan(100);
  await fastHeader.click();
  const goalEnd = page.getByText("Fast Ends", { exact: true }).locator("..");
  await expect(goalEnd.getByText("9:00 AM", { exact: true })).toBeVisible();
  await expect(
    goalEnd.getByText("today · 0h 1m left", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("99%", { exact: true })).toBeVisible();
  await expect(page.getByText("Goal met", { exact: true })).toHaveCount(0);
  // Today's weigh-in is logged, so the Weight card is on Stats.
  await page
    .getByRole("button", { name: "Stats and History", exact: true })
    .click();
  await expect(
    page
      .getByText("Today's Weight", { exact: true })
      .locator("..")
      .getByText("69 kg", { exact: true }),
  ).toBeVisible();
  await expect(
    page
      .getByText("Delta (kg)", { exact: true })
      .locator("..")
      .getByText("+4.0", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  await page.clock.setFixedTime(new Date(end));
  await page.reload();
  await expect(elapsed).toHaveText("16h 0m");
  await expect(elapsed).toHaveCSS("color", "rgb(39, 174, 96)");
  await expect(page.locator("#fasting-progress")).not.toContainText("over");
  expect(await arrowLeft()).toBe(100);
  await fastHeader.click();
  await expect(page.getByText("100%", { exact: true })).toBeVisible();
  await expect(page.getByText("Goal met", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const targetWeightCard = page.locator("#weight-height-card");
  const fastingGoalCard = page.locator("#fasting-goal-card");
  await targetWeightCard
    .getByText("⚖️ Weight & Height", { exact: true })
    .click();
  await page.getByPlaceholder("e.g., 70").fill("70");
  await fastingGoalCard.getByText("⏳ Fasting Goal", { exact: true }).click();
  await fastingGoalCard.locator('input[type="number"]').fill("18");
  await targetWeightCard
    .getByRole("button", { name: "Save", exact: true })
    .click();
  await expect(page.getByText("✓ Saved", { exact: true })).toBeVisible();
  await page.reload();
  await fastHeader.click();
  await expect(goalEnd.getByText("11:00 AM", { exact: true })).toBeVisible();
  await expect(page.getByText("88%", { exact: true })).toBeVisible();
  await expect(page.getByText("Goal met", { exact: true })).toHaveCount(0);
  // Today's weigh-in is logged, so the Weight card is on Stats.
  await page
    .getByRole("button", { name: "Stats and History", exact: true })
    .click();
  await expect(
    page
      .getByText("Delta (kg)", { exact: true })
      .locator("..")
      .getByText("-1.0", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await fastingGoalCard.getByText("⏳ Fasting Goal", { exact: true }).click();
  await fastingGoalCard.locator('input[type="number"]').fill("0");
  await fastingGoalCard
    .getByRole("button", { name: "Save", exact: true })
    .click();
  await expect(page.getByRole("alert")).toBeVisible();
  const snapshot = await (await page.request.get("/api/v1/state")).json();
  expect(
    snapshot.rows.find((row: { kind: string }) => row.kind === "settings").data
      .fastingGoalHours,
  ).toBe(18);
  await page.getByRole("button", { name: "Dismiss", exact: true }).click();
  await targetWeightCard
    .getByText("⚖️ Weight & Height", { exact: true })
    .click();
  await page.getByPlaceholder("e.g., 70").fill("");
  await fastingGoalCard.locator('input[type="number"]').fill("18");
  await targetWeightCard
    .getByRole("button", { name: "Save", exact: true })
    .click();
  await expect(page.getByText("✓ Saved", { exact: true })).toBeVisible();
  await page.reload();
  // Today's weigh-in is logged, so the Weight card is on Stats.
  await page
    .getByRole("button", { name: "Stats and History", exact: true })
    .click();
  await expect(
    page
      .getByText("Target", { exact: true })
      .locator("..")
      .getByText("—", { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("an uncertain save retains the form and retries once, then a stale editor conflicts", async ({
  page,
}) => {
  const email = await createAccount();
  await login(page, email);
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  await openAddEntry(page);
  await page.getByRole("button", { name: /Food/ }).click();
  const note = page.getByPlaceholder("What did you eat?");
  await note.fill("Retry-safe lunch");
  await page.route(
    "**/api/v1/commit",
    async (route) => {
      await route.fetch();
      await route.abort("failed");
    },
    { times: 1 },
  );
  await page.getByRole("button", { name: "Log Food" }).click();
  await expect(note).toHaveValue("Retry-safe lunch");
  await expect(
    page.getByRole("button", { name: "Retry unconfirmed save" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Retry unconfirmed save" }).click();
  await openTimeline(page);
  await expect(
    page
      .locator("#day-timeline-card")
      .getByText("Retry-safe lunch", { exact: true }),
  ).toHaveCount(1);
  await expect(note).not.toBeVisible();
  await openTimeline(page);
  await editEntry(page.locator("#day-timeline-card"), "Retry-safe lunch", {
    exact: true,
  });
  const editor = page.locator("textarea").first();
  await editor.fill("Stale local edit");
  const snapshot = await (await page.request.get("/api/v1/state")).json();
  const row = snapshot.rows.find(
    (r: { kind: string; data: { note?: string } }) =>
      r.kind === "entry" && r.data.note === "Retry-safe lunch",
  );
  const changed = await page.request.post("/api/v1/commit", {
    headers: {
      origin: "http://localhost:4173",
      "idempotency-key": crypto.randomUUID(),
    },
    data: {
      operations: [
        {
          action: "put",
          row: { ...row, data: { ...row.data, note: "Other device edit" } },
        },
      ],
    },
  });
  expect(changed.status()).toBe(200);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Reload latest data and review" }),
  ).toBeVisible();
  await expect(editor).toHaveValue("Stale local edit");
  await page
    .getByRole("button", { name: "Reload latest data and review" })
    .click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Reload latest data and review" }),
  ).toBeVisible();
  const latest = await (await page.request.get("/api/v1/state")).json();
  expect(
    latest.rows.find((r: { id: string }) => r.id === row.id).data.note,
  ).toBe("Other device edit");
});

test("PWA precaches static assets and never authenticated responses", async ({
  page,
  browserName,
}) => {
  test.skip(
    browserName !== "chromium",
    "Chromium provides deterministic service-worker lifecycle testing",
  );
  await page.goto("/");
  await page.evaluate(() => navigator.serviceWorker.ready);
  const manifestResponse = await page.request.get("/manifest.webmanifest");
  const manifest = await manifestResponse.json();
  expect(manifest.display).toBe("standalone");
  expect(manifest.icons).toHaveLength(2);
  await page.reload();
  const cached = await page.evaluate(async () => {
    const keys: string[] = [];
    for (const cacheName of await caches.keys()) {
      const cache = await caches.open(cacheName);
      keys.push(
        ...(await cache.keys()).map((request) => new URL(request.url).pathname),
      );
    }
    return keys;
  });
  expect(cached.length).toBeGreaterThan(0);
  expect(
    cached.some(
      (path) =>
        path.startsWith("/api/") || ["/privacy", "/terms"].includes(path),
    ),
  ).toBe(false);
  const originalWorker = await readFile("dist/client/sw.js", "utf8");
  const originalNotes = await readFile("dist/client/whats-new.json", "utf8");
  try {
    await page.getByText("Install this app", { exact: true }).click();
    // The new version publishes four notes the running build has not seen.
    const builtNotes: { id: number; text: string }[] =
      JSON.parse(originalNotes);
    const latest = Math.max(...builtNotes.map((note) => note.id));
    await writeFile(
      "dist/client/whats-new.json",
      JSON.stringify([
        ...[4, 3, 2, 1].map((n) => ({
          id: latest + n,
          text: `Release note ${n}`,
        })),
        ...builtNotes,
      ]),
    );
    await writeFile(
      "dist/client/sw.js",
      `${originalWorker}\n// lifecycle test ${crypto.randomUUID()}\n`,
    );
    await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.getRegistration();
      await registration!.update();
    });
    await expect(
      page.getByRole("button", { name: "Reload app" }),
    ).toBeVisible();
    const whatsNew = page.getByRole("list", { name: "What's new" });
    await expect(whatsNew.getByRole("listitem")).toHaveText([
      "Release note 4",
      "Release note 3",
      "Release note 2",
      "+1 more",
    ]);
    await expect(whatsNew).not.toContainText(builtNotes[0]!.text);
    await expect(page.getByText(/On Android or desktop Chrome/)).toBeVisible();
    await page.getByRole("button", { name: "Reload app" }).click();
    await expect(
      page.getByRole("button", { name: "Continue with Google" }),
    ).toBeVisible();
    await expect(
      page.getByText(/On Android or desktop Chrome/),
    ).not.toBeVisible();
  } finally {
    await writeFile("dist/client/sw.js", originalWorker);
    await writeFile("dist/client/whats-new.json", originalNotes);
  }
});

test("public policies and permanent deletion return to Google login", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Continue with Google" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Privacy", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Privacy and retention" }),
  ).toBeVisible();
  await expect(
    page.getByText("Inactive accounts are not automatically deleted."),
  ).toBeVisible();
  const requests: string[] = [];
  context.on("request", (request) => {
    if (new URL(request.url()).pathname.startsWith("/api/"))
      requests.push(request.url());
  });
  const email = await createAccount();
  await login(page, email);
  const other = await context.newPage();
  await other.goto("/");
  await expect(
    other.getByRole("button", { name: "Dashboard", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByText("👤 Account", { exact: true }).click();
  await expect(page.getByLabel("Current password")).toHaveCount(0);
  await page.getByText("Delete my account", { exact: true }).click();
  const remove = page.getByRole("button", {
    name: "Permanently delete my account",
  });
  await expect(remove).toBeDisabled();
  await page.getByLabel("Type DELETE to confirm").fill("DELETE");
  requests.length = 0;
  await remove.click();
  await expect(
    page.getByRole("button", { name: "Continue with Google" }),
  ).toBeVisible();
  await expect(
    other.getByRole("button", { name: "Continue with Google" }),
  ).toBeVisible();
  expect((await page.request.get("/api/v1/state")).status()).toBe(401);
  expect(
    await database.client`SELECT id FROM auth_user WHERE email=${email}`,
  ).toHaveLength(0);
  expect(requests.length).toBeLessThan(15); // No session-expiry refetch storm.
  await other.close();
});

test("a planned item moves to a later time for today only, and can go back", async ({
  page,
}) => {
  await login(page, await createAccount());
  const morningId = crypto.randomUUID();
  const seeded = await page.request.post("/api/v1/commit", {
    headers: {
      origin: "http://localhost:4173",
      "idempotency-key": crypto.randomUUID(),
    },
    data: {
      operations: [
        ["Morning pill", "08:00", morningId],
        ["Afternoon pill", "13:00", crypto.randomUUID()],
      ].map(([name, time, id]) => ({
        action: "put",
        row: {
          id,
          kind: "schedule",
          date: null,
          category: "supplements",
          revision: 0,
          data: { name, time, frequency: "daily" },
        },
      })),
    },
  });
  expect(seeded.status()).toBe(200);
  await page.reload();
  await expect(page.locator("#upcoming-card")).toContainText("Morning pill");

  await page
    .getByRole("button", { name: "Plan for Today", exact: true })
    .click();
  await page.getByText("Morning pill", { exact: true }).click();
  await page.getByRole("button", { name: "🕒 Move to later" }).click();
  // Moving swaps out the confirm part, so only one set of buttons shows;
  // Cancel goes back to it.
  await expect(
    page.getByRole("button", { name: "Confirm", exact: true }),
  ).toHaveCount(0);
  await expect(page.getByText("Mark as Skipped", { exact: true })).toHaveCount(
    0,
  );
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Confirm", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "🕒 Move to later" }).click();
  await page.getByLabel("Move to time").fill("14:30");
  await page.getByRole("button", { name: "Move", exact: true }).click();

  // It now stands at 2:30 PM, after the 1:00 PM item, and says where it was.
  await expect(page.getByText("moved from 8:00 AM")).toBeVisible();
  await expect(page.getByText("2:30 PM", { exact: true })).toBeVisible();
  const text = await page.locator("body").innerText();
  expect(text.indexOf("Afternoon pill")).toBeLessThan(
    text.indexOf("Morning pill"),
  );
  const snapshot = await (await page.request.get("/api/v1/state")).json();
  expect(
    snapshot.rows.filter((row: { kind: string }) => row.kind === "checklist"),
  ).toEqual([
    expect.objectContaining({
      data: {
        key: `recurring-${morningId}`,
        done: false,
        failed: false,
        movedTo: "14:30",
      },
    }),
  ]);
  // The recurring schedule itself keeps its usual time.
  expect(
    snapshot.rows.find((row: { id: string }) => row.id === morningId).data.time,
  ).toBe("08:00");

  // Upcoming now leads with the 1:00 PM item.
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  await expect(page.locator("#upcoming-card")).toContainText("Afternoon pill");
  await expect(page.locator("#upcoming-card")).not.toContainText(
    "Morning pill",
  );

  // Back to its usual time: the note and the stored move both go.
  await page
    .getByRole("button", { name: "Plan for Today", exact: true })
    .click();
  await page.getByText("Morning pill", { exact: true }).click();
  await page.getByRole("button", { name: "Back to 8:00 AM" }).click();
  await expect(page.getByText("moved from 8:00 AM")).toHaveCount(0);
  await expect(page.getByText("8:00 AM", { exact: true })).toBeVisible();
  const after = await (await page.request.get("/api/v1/state")).json();
  expect(
    after.rows.filter((row: { kind: string }) => row.kind === "checklist"),
  ).toEqual([]);
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("a recurring meal shows on the Plan and Upcoming, and confirming it logs a Food entry", async ({
  page,
}) => {
  await login(page, await createAccount());
  await openRecurring(page, "Meals");
  await expect(page.getByText("No recurring meals yet.")).toBeVisible();
  await page.getByText("+ Add Recurring Meal", { exact: true }).click();
  const addCard = page.locator("#add-recurring-meal-card");
  await addCard.getByPlaceholder("e.g., Lunch").fill("Lunch");
  await addCard.locator('input[type="time"]').fill("00:00");
  await page
    .getByRole("button", { name: "Add Recurring Meal", exact: true })
    .click();
  await expect(
    page.locator("#recurring-card").getByText("Lunch", { exact: true }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  await expect(page.locator("#upcoming-card")).toContainText("🍽️");
  await expect(page.locator("#upcoming-card")).toContainText("Lunch");

  await page
    .getByRole("button", { name: "Plan for Today", exact: true })
    .click();
  await page.getByText("Lunch", { exact: true }).click();
  await page.getByPlaceholder("e.g., dosage, duration...").fill("soup");
  await page.getByRole("button", { name: "Confirm", exact: true }).click();
  // Ticked off: tapping it now offers to unmark it.
  await page.getByText("Lunch", { exact: true }).click();
  await expect(page.getByText("Unmark 🍽️ Lunch?")).toBeVisible();

  const snapshot = await (await page.request.get("/api/v1/state")).json();
  const meal = snapshot.rows.find(
    (row: { kind: string }) => row.kind === "schedule",
  );
  expect(meal).toMatchObject({
    category: "food",
    data: expect.objectContaining({ name: "Lunch", time: "00:00" }),
  });
  expect(
    snapshot.rows.filter(
      (row: { kind: string; category: string }) =>
        row.kind === "entry" && row.category === "food",
    ),
  ).toEqual([
    expect.objectContaining({
      data: expect.objectContaining({ note: "Lunch", notes: "soup" }),
    }),
  ]);
  expect(
    snapshot.rows.filter((row: { kind: string }) => row.kind === "checklist"),
  ).toEqual([
    expect.objectContaining({
      data: { key: `recurring-meal-${meal.id}`, done: true, failed: false },
    }),
  ]);
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("a planned item moves to tomorrow: today's row says where it went, and tomorrow shows it", async ({
  page,
}) => {
  await login(page, await createAccount());
  const yogaId = crypto.randomUUID();
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const tomorrow = new Date(now.getTime() + 86_400_000)
    .toISOString()
    .slice(0, 10);
  const label = (date: string) =>
    new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    });
  const seeded = await page.request.post("/api/v1/commit", {
    headers: {
      origin: "http://localhost:4173",
      "idempotency-key": crypto.randomUUID(),
    },
    data: {
      operations: [
        {
          action: "put",
          row: {
            id: yogaId,
            kind: "schedule",
            date: null,
            category: "gym",
            revision: 0,
            data: {
              name: "Yoga",
              time: "18:00",
              frequency: "weekly",
              dayOfWeek: now.getUTCDay(),
            },
          },
        },
      ],
    },
  });
  expect(seeded.status()).toBe(200);
  await page.reload();
  await expect(page.locator("#upcoming-card")).toContainText("Yoga");

  await page
    .getByRole("button", { name: "Plan for Today", exact: true })
    .click();
  await page.getByText("Yoga", { exact: true }).click();
  await page.getByRole("button", { name: "🕒 Move to later" }).click();
  await page.getByLabel("Move to date").fill(tomorrow);
  await page.getByLabel("Move to time").fill("09:00");
  await page.getByRole("button", { name: "Move", exact: true }).click();
  await expect(
    page.getByText(`→ moved to ${label(tomorrow)} · 9:00 AM`),
  ).toBeVisible();
  const snapshot = await (await page.request.get("/api/v1/state")).json();
  expect(
    snapshot.rows.filter((row: { kind: string }) => row.kind === "checklist"),
  ).toEqual([
    expect.objectContaining({
      date: today,
      data: {
        key: `recurring-gym-${yogaId}`,
        done: false,
        failed: false,
        movedTo: "09:00",
        movedToDate: tomorrow,
      },
    }),
  ]);

  // Today has nothing left pending (one line); tomorrow has Yoga at 9:00 AM.
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  await expect(page.locator("#upcoming-card")).toContainText(
    "Nothing else planned today",
  );
  await page.getByRole("button", { name: "Next day" }).click();
  await expect(page.getByLabel("Tracker date")).toHaveValue(tomorrow);
  const upcoming = page.locator("#upcoming-card");
  await expect(upcoming).toContainText("Yoga");
  await expect(upcoming).toContainText(`moved from ${label(today)}`);

  // Back to its own day and time, from tomorrow's Upcoming card.
  await upcoming.getByText("Yoga", { exact: true }).click();
  await upcoming
    .getByRole("button", { name: `Back to ${label(today)} · 6:00 PM` })
    .click();
  await expect(page.locator("#upcoming-card")).toHaveCount(0);
  const after = await (await page.request.get("/api/v1/state")).json();
  expect(
    after.rows.filter((row: { kind: string }) => row.kind === "checklist"),
  ).toEqual([]);
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("Stats header is one row: List/Charts switch and a filters chip that opens the options; Search stays visible on the List", async ({
  page,
}) => {
  await login(page, await createAccount());
  await page
    .getByRole("button", { name: "Stats and History", exact: true })
    .click();
  await expect(page.getByText("📊 Stats and History")).toHaveCount(0);
  const filters = page.locator("#history-filters");
  const chip = filters.getByRole("button", { name: /^🔍/ });
  const from = filters.locator('input[type="date"]').first();
  const short = (date: Date) =>
    date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const today = new Date();
  const weekAgo = new Date(today.getTime() - 7 * 86_400_000);
  const range =
    weekAgo.getMonth() === today.getMonth()
      ? `${short(weekAgo)} – ${today.getDate()}`
      : `${short(weekAgo)} – ${short(today)}`;
  await expect(from).toHaveCount(0);
  await expect(chip).toContainText(range);

  // The switch and the chip share one row.
  const switchBox = await page
    .getByRole("button", { name: /Charts/ })
    .boundingBox();
  const chipBox = await chip.boundingBox();
  expect(Math.abs((switchBox?.y ?? 0) - (chipBox?.y ?? 100))).toBeLessThan(20);

  // Tapping the chip shows From / To; tapping it again folds them.
  await chip.click();
  await expect(from).toBeVisible();
  await chip.click();
  await expect(from).toHaveCount(0);

  // On the List, Search is there while folded; picked types show on the chip.
  await page.getByRole("button", { name: /List/ }).click();
  await expect(page.getByLabel("Search")).toBeVisible();
  await expect(filters.getByRole("button", { name: /Food/ })).toHaveCount(0);
  await chip.click();
  await filters.getByRole("button", { name: /Food/ }).click();
  await chip.click();
  await expect(chip).toContainText(`${range} · Food`);
  await expect(page.getByLabel("Search")).toBeVisible();
  await filters.getByText("Reset filters", { exact: true }).click();
  await expect(chip).not.toContainText("Food");
});

test("Add entry opens inside the Day Timeline, and closes after saving with a confirmation", async ({
  page,
}) => {
  await login(page, await createAccount());
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  const timeline = page.locator("#day-timeline-card");
  const add = timeline.getByRole("button", {
    name: "➕ Add entry",
    exact: true,
  });
  const food = timeline.getByRole("button", { name: /Food/ });
  // No separate Add Entry card: the Timeline has the link.
  await expect(page.getByText("➕ Add Entry", { exact: true })).toHaveCount(0);
  await expect(timeline).toContainText("Nothing logged yet");
  await expect(food).toHaveCount(0);

  // The link opens the tiles in the card; Close closes them.
  await add.click();
  await expect(food).toBeVisible();
  await timeline.getByRole("button", { name: "Close", exact: true }).click();
  await expect(food).toHaveCount(0);

  // After logging an entry, the tiles close with "✓ Food logged".
  await add.click();
  await food.click();
  await page.getByPlaceholder("What did you eat?").fill("Toast");
  await page.getByRole("button", { name: "Log Food", exact: true }).click();
  await expect(timeline.getByText("✓ Food logged")).toBeVisible();
  await expect(food).toHaveCount(0);
  await expect(timeline).toContainText("since last meal · 1 entry");
  // Opening it again clears the line.
  await add.click();
  await expect(timeline.getByText("✓ Food logged")).toHaveCount(0);
});

test("the Day Timeline starts folded with a summary, and opens on tap", async ({
  page,
}) => {
  await login(page, await createAccount());
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  const card = page.locator("#day-timeline-card");
  await expect(card.getByText("Nothing logged yet")).toBeVisible();

  await openAddEntry(page);
  await page.getByRole("button", { name: /Food/ }).click();
  await page.getByPlaceholder("What did you eat?").fill("Toast");
  await page
    .locator('#add-entry-card input[type="time"]')
    .first()
    .fill("00:00");
  await page.getByRole("button", { name: "Log Food", exact: true }).click();

  // Still folded. Today, the summary says how long since the last meal.
  await expect(card.getByTestId("since-last-meal")).toHaveText(
    /^🍎 (\d+h )?\d+m since last meal · 1 entry$/,
  );
  await expect(card.getByText("Toast", { exact: true })).toHaveCount(0);

  await card.getByText("🧾 Day Timeline", { exact: true }).click();
  await expect(card.getByText("Toast", { exact: true })).toBeVisible();
  // Open, the time since the last meal still shows.
  await expect(card.getByTestId("since-last-meal")).toBeVisible();
  await card.getByText("🧾 Day Timeline", { exact: true }).click();
  await expect(card.getByText("Toast", { exact: true })).toHaveCount(0);

  // Another day: the summary of what was logged that day instead.
  await page.getByRole("button", { name: "Previous day" }).click();
  await openAddEntry(page);
  await page.getByRole("button", { name: /Food/ }).click();
  await page.getByPlaceholder("What did you eat?").fill("Porridge");
  await page
    .locator('#add-entry-card input[type="time"]')
    .first()
    .fill("10:45");
  await page.getByRole("button", { name: "Log Food", exact: true }).click();
  await expect(
    card.getByText("1 entry · latest: Porridge, 10:45 AM", { exact: true }),
  ).toBeVisible();
  await expect(card.getByTestId("since-last-meal")).toHaveCount(0);

  // Time since a meal is a fasting idea: not shown when Fasting isn't
  // tracked.
  await page.getByRole("button", { name: "Next day" }).click();
  await expect(card.getByTestId("since-last-meal")).toBeVisible();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const homeCards = page.locator("#home-cards-card");
  await homeCards.getByText("🏠 Home cards", { exact: true }).click();
  await homeCards.getByRole("checkbox", { name: "Track Fasting" }).uncheck();
  await expect(homeCards.getByTestId("home-card-fasting")).toHaveAttribute(
    "data-section",
    "hidden",
  );
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  await expect(
    card.getByText("1 entry · latest: Toast, 12:00 AM", { exact: true }),
  ).toBeVisible();
  await expect(card.getByTestId("since-last-meal")).toHaveCount(0);
  await expect(card).not.toContainText("since last meal");
});

test("Saving Target Weight or Fasting Goal keeps a Home cards change made meanwhile", async ({
  page,
}) => {
  await login(page, await createAccount());
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const homeCards = page.locator("#home-cards-card");
  const targetWeightCard = page.locator("#weight-height-card");
  const fastingGoalCard = page.locator("#fasting-goal-card");

  // Start typing a target, untrack Sleep in Home cards, then Save.
  await targetWeightCard
    .getByText("⚖️ Weight & Height", { exact: true })
    .click();
  await page.getByPlaceholder("e.g., 70").fill("70");
  await setTracked(page, "Sleep", false);
  await targetWeightCard
    .getByRole("button", { name: "Save", exact: true })
    .click();
  await expect(targetWeightCard.getByText("✓ Saved")).toBeVisible();

  // Same with the fasting goal, hiding Upcoming from Home meanwhile.
  await fastingGoalCard.getByText("⏳ Fasting Goal", { exact: true }).click();
  await fastingGoalCard.locator('input[type="number"]').fill("18");
  // Shown: Fasting, Weight, Upcoming, Day Timeline, Blood Pressure.
  for (const index of ["3", "4"]) {
    await homeCards.getByRole("button", { name: "Move Upcoming down" }).click();
    await expect(homeCards.getByTestId("home-card-upcoming")).toHaveAttribute(
      "data-home-card-index",
      index,
    );
  }
  await homeCards
    .getByRole("button", { name: "Hide Upcoming from Home" })
    .click();
  await expect(homeCards.getByTestId("home-card-upcoming")).toHaveAttribute(
    "data-section",
    "hidden",
  );
  await expect(page.locator("fieldset.tracker-fieldset")).toBeEnabled();
  await fastingGoalCard
    .getByRole("button", { name: "Save", exact: true })
    .click();
  await expect(fastingGoalCard.getByText("✓ Saved")).toBeVisible();

  // After a reload, all of it stuck.
  await page.reload();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(targetWeightCard).toContainText("Target: 70");
  await expect(fastingGoalCard).toContainText("Goal: 18h");
  await expect(homeCards).toContainText("not tracking Sleep");
  await homeCards.getByText("🏠 Home cards", { exact: true }).click();
  await expect(homeCards.getByTestId("home-card-sleep")).toContainText(
    "not tracked",
  );
  await expect(homeCards.getByTestId("home-card-upcoming")).toHaveAttribute(
    "data-section",
    "hidden",
  );
});

test("Weight & Height: one units switch for both, one Save", async ({
  page,
}) => {
  await login(page, await createAccount());
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const card = page.locator("#weight-height-card");
  await expect(card).toContainText("Not set");
  await card.getByText("⚖️ Weight & Height", { exact: true }).click();
  await expect(card.getByRole("button", { name: "kg · cm" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await card.getByPlaceholder("e.g., 70").fill("56");
  await card.getByLabel("Height in cm").fill("165");
  await card.getByRole("button", { name: "Save", exact: true }).click();
  await expect(card.getByText("✓ Saved")).toBeVisible();
  await expect(card).toContainText("Target: 56 kg · Height: 165 cm");

  // Switching units shows both in the new units, and Save keeps them.
  await card.getByText("⚖️ Weight & Height", { exact: true }).click();
  await card.getByRole("button", { name: "lbs · ft/in" }).click();
  await expect(card.getByPlaceholder("e.g., 70")).toHaveValue("123.5");
  await expect(card.getByLabel("Height, feet")).toHaveValue("5");
  await expect(card.getByLabel("Height, inches")).toHaveValue("5");
  await card.getByRole("button", { name: "Save", exact: true }).click();
  await expect(card).toContainText("Target: 123.5 lbs · Height: 5′ 5″");
  const saved = async () =>
    (await (await page.request.get("/api/v1/state")).json()).rows.find(
      (row: { kind: string }) => row.kind === "settings",
    )?.data;
  // The height wasn't touched, so it stays exactly as saved.
  await expect.poll(async () => (await saved())?.heightCm).toBe(165);
  await expect.poll(async () => (await saved())?.weightUnit).toBe("lbs");

  // A new height in feet and inches; an impossible one can't be saved.
  await card.getByText("⚖️ Weight & Height", { exact: true }).click();
  await card.getByLabel("Height, feet").fill("15");
  await expect(card.getByRole("alert")).toContainText(
    "That height doesn't look right.",
  );
  await expect(
    card.getByRole("button", { name: "Save", exact: true }),
  ).toBeDisabled();
  await card.getByLabel("Height, feet").fill("5");
  await card.getByLabel("Height, inches").fill("7");
  await card.getByRole("button", { name: "Save", exact: true }).click();
  await expect(card).toContainText("Height: 5′ 7″");
  await expect.poll(async () => (await saved())?.heightCm).toBe(170.2);
});

test("Settings cards start folded with a one-line summary each", async ({
  page,
}) => {
  await login(page, await createAccount());
  const seeded = await page.request.post("/api/v1/commit", {
    headers: {
      origin: "http://localhost:4173",
      "idempotency-key": crypto.randomUUID(),
    },
    data: {
      operations: ["Magnesium", "Vitamin D", "Zinc"].map((name, i) => ({
        action: "put",
        row: {
          id: crypto.randomUUID(),
          kind: "schedule",
          date: null,
          category: "supplements",
          revision: 0,
          data: { name, time: `0${i + 7}:00`, frequency: "daily" },
        },
      })),
    },
  });
  expect(seeded.status()).toBe(200);
  await page.reload();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const homeCards = page.locator("#home-cards-card");
  await expect(
    homeCards.getByText("All cards, in the usual order", { exact: true }),
  ).toBeVisible();
  // Tracking is set in Home cards only, and recurring things live on Plan.
  await expect(page.locator("#tracked-categories-card")).toHaveCount(0);
  await expect(page.getByLabel("Do not track Sleep")).toHaveCount(0);
  await expect(page.getByText("+ Add Recurring Pills")).toHaveCount(0);

  // Tapping a card opens it; tapping the title again folds it.
  await homeCards.getByText("🏠 Home cards", { exact: true }).click();
  await expect(homeCards.getByText("Shown on Home")).toBeVisible();
  await homeCards.getByText("🏠 Home cards", { exact: true }).click();
  await expect(homeCards.getByText("Shown on Home")).toHaveCount(0);

  // Plan: one 🔁 Recurring card, folded to its counts, a tab per kind.
  await page
    .getByRole("button", { name: "Plan for Today", exact: true })
    .click();
  const recurring = page.locator("#recurring-card");
  await expect(recurring.getByText("3 pills", { exact: true })).toBeVisible();
  await expect(recurring.getByText("Zinc", { exact: true })).toHaveCount(0);
  await recurring.getByText("🔁 Recurring", { exact: true }).click();
  await expect(
    recurring.getByRole("tab", { name: "Pills (3)" }),
  ).toHaveAttribute("aria-selected", "true");
  await expect(recurring.getByText("Zinc", { exact: true })).toBeVisible();
  await expect(recurring.getByText("+ Add Recurring Pills")).toBeVisible();
  await recurring.getByRole("tab", { name: "Meals (0)" }).click();
  await expect(recurring.getByText("No recurring meals yet.")).toBeVisible();
  await expect(recurring.getByText("Zinc", { exact: true })).toHaveCount(0);
  await recurring.getByRole("tab", { name: "Activities (0)" }).click();
  await expect(
    recurring.getByText("+ Add Physical Activity", { exact: true }),
  ).toBeVisible();
  await recurring.getByText("🔁 Recurring", { exact: true }).click();
  await expect(recurring.getByText("3 pills", { exact: true })).toBeVisible();
});

test("a journal entry and a meal can span a time range, and until must be after the start", async ({
  page,
}) => {
  await login(page, await createAccount());
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();

  // A journal entry with an until that's too early is refused, then fixed.
  await openAddEntry(page);
  await page.getByRole("button", { name: /Journal/ }).click();
  await page.getByLabel("What happened?").fill("Took a nap");
  await page.locator("#add-journal-time").fill("16:00");
  await page.getByLabel("Until (optional)").fill("15:00");
  await page
    .getByRole("button", { name: "Log Journal Entry", exact: true })
    .click();
  await expect(
    page.getByText("The until time has to be after the start time."),
  ).toBeVisible();
  await page.getByLabel("Until (optional)").fill("17:00");
  await expect(page.getByLabel("Until (optional)")).toHaveValue("17:00");
  await page
    .getByRole("button", { name: "Log Journal Entry", exact: true })
    .click();
  // Saved before moving on, so a refused save fails here, not later.
  await expect(
    page.locator("#day-timeline-card").getByText("✓ Journal entry logged"),
  ).toBeVisible();

  // A meal that took a while.
  await openAddEntry(page);
  await page.getByRole("button", { name: /Food/ }).click();
  await page.getByPlaceholder("What did you eat?").fill("Oatmeal");
  await page
    .locator('#add-entry-card input[type="time"]')
    .first()
    .fill("08:10");
  await page.getByLabel("Until (optional)").fill("08:35");
  await page.getByRole("button", { name: "Log Food", exact: true }).click();

  await openTimeline(page);
  const timeline = page.locator("#day-timeline-card");
  await expect(timeline.getByText("Took a nap", { exact: true })).toBeVisible();
  await expect(timeline.getByText("4:00 PM – 5:00 PM")).toBeVisible();
  await expect(timeline.getByText("8:10 AM – 8:35 AM")).toBeVisible();

  const snapshot = await (await page.request.get("/api/v1/state")).json();
  const data = (category: string) =>
    snapshot.rows.find((row: { category: string }) => row.category === category)
      .data;
  expect(data("journal")).toMatchObject({
    text: "Took a nap",
    time: "16:00",
    until: "17:00",
  });
  expect(data("food")).toMatchObject({
    note: "Oatmeal",
    time: "08:10",
    until: "08:35",
  });

  // Editing can change or clear the until time.
  await editEntry(timeline, "Took a nap", { exact: true });
  await page.getByLabel("Until (optional)").fill("");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(timeline.getByText("4:00 PM – 5:00 PM")).toHaveCount(0);

  // History filters and searches journal entries.
  await page
    .getByRole("button", { name: "Stats and History", exact: true })
    .click();
  await page.getByRole("button", { name: /List/ }).click();
  await page.getByLabel("Search").fill("nap");
  await expect(page.getByText("Took a nap", { exact: true })).toBeVisible();
  await expect(page.getByText("Oatmeal", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("a symptom notes what it relates to: activity for knee pain, not meals", async ({
  page,
}) => {
  await login(page, await createAccount());
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const card = page.locator("#typical-symptoms-card");
  await card.getByText("🤒 Typical Symptoms", { exact: true }).click();
  await card.getByLabel("New typical symptom").fill("Knee pain");
  await card.getByRole("button", { name: "Add", exact: true }).click();
  // Food by default; knee pain is set to Activity instead.
  const food = card.getByRole("button", { name: "Knee pain: Food" });
  await expect(food).toHaveAttribute("aria-pressed", "true");
  await food.click();
  await expect(food).toHaveAttribute("aria-pressed", "false");
  const activity = card.getByRole("button", { name: "Knee pain: Activity" });
  await activity.click();
  await expect(activity).toHaveAttribute("aria-pressed", "true");
  const journal = card.getByRole("button", { name: "Knee pain: Journal" });
  await journal.click();
  await expect(journal).toHaveAttribute("aria-pressed", "true");

  // A meal and a gym session today.
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  await openAddEntry(page);
  await page.getByRole("button", { name: /Food/ }).click();
  await page.getByPlaceholder("What did you eat?").fill("Oatmeal");
  await page
    .locator('#add-entry-card input[type="time"]')
    .first()
    .fill("00:00");
  await page.getByRole("button", { name: "Log Food", exact: true }).click();
  await openAddEntry(page);
  await page.getByRole("button", { name: /Activity/ }).click();
  await page
    .getByPlaceholder("e.g., Planet Fitness — Chest & Triceps")
    .fill("Planet fitness");
  await page
    .locator('#add-entry-card input[type="time"]')
    .first()
    .fill("00:00");
  await page.getByRole("button", { name: "Log Activity", exact: true }).click();
  await openAddEntry(page);
  await page.getByRole("button", { name: /Journal/ }).click();
  await page.getByLabel("What happened?").fill("Walked lots of stairs");
  await page.locator("#add-journal-time").fill("00:00");
  await page
    .getByRole("button", { name: "Log Journal Entry", exact: true })
    .click();

  // Knee pain: Activity is preset, and only the activity is noted.
  await openAddEntry(page);
  await page.getByRole("button", { name: /Symptom/ }).click();
  await page
    .getByRole("group", { name: "Typical symptoms" })
    .getByRole("button", { name: "Knee pain", exact: true })
    .click();
  // Folded: Time, Related to and Notes (with the automatic lines under it)
  // stay behind one link until it's opened.
  const form = page.locator("#add-entry-card");
  const more = form.getByRole("button", { name: /Time, related to, notes/ });
  await expect(more).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByTestId("symptom-related")).toHaveCount(0);
  await expect(form.getByLabel("Time", { exact: true })).toHaveCount(0);
  await expect(form.getByTestId("symptom-auto-lines")).toHaveCount(0);
  await expect(form).not.toContainText("ago (Planet fitness)");
  await more.click();
  await expect(form.getByLabel("Time", { exact: true })).toBeVisible();
  await expect(form.getByTestId("symptom-auto-lines")).toContainText(
    "Also added to the notes.",
  );
  const related = page.getByTestId("symptom-related");
  await expect(
    related.getByRole("button", { name: "🤸 Activity" }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    related.getByRole("button", { name: "🍎 Food" }),
  ).toHaveAttribute("aria-pressed", "false");
  await expect(
    related.getByRole("button", { name: "📔 Journal" }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(form).toContainText("ago (Planet fitness)");
  await expect(form).toContainText("ago (Walked lots of stairs)");
  await expect(form).not.toContainText("Oatmeal");
  await page.getByRole("button", { name: "Log Symptom", exact: true }).click();
  await expect(page.locator("#add-entry-card")).toHaveCount(0);

  const snapshot = await (await page.request.get("/api/v1/state")).json();
  const knee = snapshot.rows.find(
    (row: { category: string }) => row.category === "symptoms",
  ).data;
  expect(knee.notes).toMatch(
    /^🤸 (\d+(\.\d+)? hrs|\d+m) ago \(Planet fitness\)\n📔 (\d+(\.\d+)? hrs|\d+m) ago \(Walked lots of stairs\)$/,
  );
  expect(
    snapshot.rows.find((row: { kind: string }) => row.kind === "settings").data
      .symptomLinks,
  ).toEqual({ "knee pain": ["activity", "journal"] });
});

test("typical symptoms are one-tap choices when logging a symptom", async ({
  page,
}) => {
  await login(page, await createAccount());
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const card = page.locator("#typical-symptoms-card");
  await expect(
    card.getByText("No typical symptoms yet", { exact: true }),
  ).toBeVisible();
  await card.getByText("🤒 Typical Symptoms", { exact: true }).click();
  await card.getByLabel("New typical symptom").fill("Bloating");
  await card.getByRole("button", { name: "Add", exact: true }).click();
  await expect(card.getByText("🤒 Bloating")).toBeVisible();

  // The Symptom form offers it; one tap fills the name.
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  await openAddEntry(page);
  await page.getByRole("button", { name: /Symptom/ }).click();
  const picker = page.getByRole("group", { name: "Typical symptoms" });
  await picker.getByRole("button", { name: "Bloating", exact: true }).click();
  // Compact: severity is five taps; Notes stay folded until asked for.
  const severity = page.getByRole("group", { name: /Severity/ });
  await severity.getByRole("button", { name: "Severity 4" }).click();
  await expect(
    severity.getByRole("button", { name: "Severity 4" }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("Notes", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: /Time, related to, notes/ }).click();
  await page.getByLabel("Notes", { exact: true }).fill("After coffee");
  await page.getByRole("button", { name: "Log Symptom", exact: true }).click();
  await expect
    .poll(async () => {
      const snapshot = await (await page.request.get("/api/v1/state")).json();
      const row = snapshot.rows.find(
        (item: { category: string }) => item.category === "symptoms",
      );
      return row && { level: row.data.level, notes: row.data.notes };
    })
    .toEqual({ level: 4, notes: "After coffee" });
  await openTimeline(page);
  await expect(
    page.locator("#day-timeline-card").getByText(/^Bloating — Level 4\/5/),
  ).toBeVisible();

  // Something else: free-form, and it can join the list.
  await openAddEntry(page);
  await page.getByRole("button", { name: /Symptom/ }).click();
  await page
    .getByRole("group", { name: "Typical symptoms" })
    .getByRole("button", { name: "Something else", exact: true })
    .click();
  await page.getByLabel("Symptom", { exact: true }).fill("Heartburn");
  await page.getByRole("button", { name: "☆ Add to typical symptoms" }).click();
  await expect(page.getByText("★ Added to typical symptoms")).toBeVisible();
  await page.getByRole("button", { name: "Log Symptom", exact: true }).click();
  // The form closes once the entry is saved.
  await expect(page.getByLabel("Symptom", { exact: true })).toHaveCount(0);

  const snapshot = await (await page.request.get("/api/v1/state")).json();
  expect(
    snapshot.rows.find((row: { kind: string }) => row.kind === "settings").data
      .typicalSymptoms,
  ).toEqual(["Bloating", "Heartburn"]);
  expect(
    snapshot.rows
      .filter((row: { category: string }) => row.category === "symptoms")
      .map((row: { data: { symptom: string } }) => row.data.symptom)
      .sort(),
  ).toEqual(["Bloating", "Heartburn"]);
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("a photo fills in the Food form, and is kept with the meal", async ({
  page,
}) => {
  await login(page, await createAccount());
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  await openAddEntry(page);
  await page.getByRole("button", { name: /Food/ }).click();
  // A 1×1 PNG stands in for the meal photo; the test server answers with a
  // canned food reading instead of calling the model.
  const lunch = {
    name: "lunch.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64",
    ),
  };
  // Camera opens the camera (one shot); Gallery picks one or more.
  const form = page.locator("#add-entry-card");
  // Photo first: Camera and Gallery on top, then "or type it".
  await expect(form).toContainText("— or type it —");
  await expect(form.getByText("+ Add details")).toBeVisible();
  const camera = form.getByLabel("Take a photo to add");
  await expect(camera).toHaveAttribute("capture", "environment");
  await expect(camera).not.toHaveAttribute("multiple");
  const gallery = form.getByLabel("Add from a photo");
  await expect(gallery).toHaveAttribute("multiple");
  const sent = page.waitForRequest((request) =>
    request.url().endsWith("/api/v1/screenshot"),
  );
  await gallery.setInputFiles([lunch, { ...lunch, name: "lunch2.png" }]);
  expect((await sent).postDataJSON().images).toHaveLength(2);
  // The photo's result replaces the typing fields; the meal is logged as
  // usual. ✏️ Edit opens the fields with what was filled in.
  const result = form.locator("#photo-result");
  await expect(result).toContainText("Grilled salmon, rice, broccoli");
  await expect(page.getByPlaceholder("What did you eat?")).toHaveCount(0);
  await expect(form.getByText("+ Add details")).toHaveCount(0);
  await result.getByRole("button", { name: "✏️ Edit" }).click();
  await expect(page.getByPlaceholder("What did you eat?")).toHaveValue(
    "Grilled salmon, rice, broccoli",
  );
  await expect(form.locator("#photo-result")).toHaveCount(0);
  const kept = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/v1/photos") && response.status() === 200,
  );
  await page.getByRole("button", { name: "Log Food", exact: true }).click();
  await kept;
  const timeline = page.locator("#day-timeline-card");
  await expect(timeline.getByText("✓ Food logged")).toBeVisible();
  await expect(page.locator("#add-entry-card")).toHaveCount(0);

  const snapshot = await (await page.request.get("/api/v1/state")).json();
  const food = snapshot.rows.filter(
    (row: { category: string }) => row.category === "food",
  );
  expect(food).toEqual([
    expect.objectContaining({
      data: expect.objectContaining({
        note: "Grilled salmon, rice, broccoli",
        time: expect.stringMatching(/^\d{2}:\d{2}$/),
      }),
    }),
  ]);
  await openTimeline(page);
  const meal = timeline.getByText("Grilled salmon, rice, broccoli", {
    exact: true,
  });
  await expect(meal).toBeVisible();
  // Opened, the meal shows both photos it was read from; one opens full
  // screen and closes again.
  await meal.click();
  const photos = timeline.getByTestId("entry-photos");
  await expect(photos.getByRole("img")).toHaveCount(2);
  await photos.getByRole("button", { name: "Open photo 1" }).click();
  const viewer = page.getByRole("dialog", { name: "Meal photo" });
  await expect(viewer.getByRole("img")).toBeVisible();
  await viewer.getByRole("button", { name: "✕ Close" }).click();
  await expect(viewer).toHaveCount(0);
  // Still open: the tap on the photo didn't fold the entry.
  await expect(photos.getByRole("img")).toHaveCount(2);
});

test("food from a photo can be added to a meal already logged", async ({
  page,
}) => {
  await login(page, await createAccount());
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  await openAddEntry(page);
  await page.getByRole("button", { name: /Food/ }).click();
  await page.getByPlaceholder("What did you eat?").fill("Oatmeal");
  await page
    .locator('#add-entry-card input[type="time"]')
    .first()
    .fill("00:00");
  await page.getByRole("button", { name: "Log Food", exact: true }).click();

  await openTimeline(page);
  const timeline = page.locator("#day-timeline-card");
  await editEntry(timeline, "Oatmeal", { exact: true });
  await expect(timeline.getByLabel("Take a photo to add")).toHaveAttribute(
    "capture",
    "environment",
  );
  const photo = {
    name: "berries.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64",
    ),
  };
  const description = timeline.locator("textarea").first();
  const added = page.locator("#add-photo-to-meal");
  // The food goes straight into the form, with an Undo.
  await timeline.getByLabel("Add from a photo").setInputFiles(photo);
  await expect(added).toContainText("Added: Grilled salmon, rice, broccoli");
  await expect(description).toHaveValue(
    "Oatmeal, grilled salmon, rice, broccoli",
  );
  await added.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(description).toHaveValue("Oatmeal");
  await expect(added).toHaveCount(0);

  await timeline.getByLabel("Add from a photo").setInputFiles(photo);
  await expect(description).toHaveValue(
    "Oatmeal, grilled salmon, rice, broccoli",
  );
  // Only the entry's own buttons: no second Add/Cancel pair.
  await expect(timeline.getByRole("button", { name: "Cancel" })).toHaveCount(1);
  // Saving keeps the photo first, then the meal.
  const saved = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/v1/commit") && response.status() === 200,
  );
  await timeline.getByRole("button", { name: "Save", exact: true }).click();
  await saved;
  await expect(
    timeline.getByText("Oatmeal, grilled salmon, rice, broccoli", {
      exact: true,
    }),
  ).toBeVisible();

  const snapshot = await (await page.request.get("/api/v1/state")).json();
  const meal = snapshot.rows.find(
    (row: { category: string }) => row.category === "food",
  ).data;
  expect(meal).toMatchObject({
    note: "Oatmeal, grilled salmon, rice, broccoli",
    time: "00:00",
    until: expect.stringMatching(/^\d{2}:\d{2}$/),
  });
  await expect(page.getByRole("alert")).toHaveCount(0);

  // The photo is kept with the meal (the undone one isn't), and can be
  // removed from the edit form.
  await timeline
    .getByText("Oatmeal, grilled salmon, rice, broccoli", { exact: true })
    .click();
  const photos = timeline.getByTestId("entry-photos");
  await expect(photos.getByRole("img")).toHaveCount(1);
  await timeline.getByRole("button", { name: "Edit", exact: true }).click();
  page.once("dialog", (dialog) => void dialog.accept());
  await photos.getByRole("button", { name: "Remove photo 1" }).click();
  await expect(timeline.getByTestId("entry-photos")).toHaveCount(0);
  const kept = await (
    await page.request.get(
      `/api/v1/photos?entryId=${snapshot.rows.find((row: { category: string }) => row.category === "food").id}`,
    )
  ).json();
  expect(kept.photos).toEqual([]);
});

test("Edit plan opens the Recurring card further down Plan", async ({
  page,
}) => {
  await login(page, await createAccount());
  await page
    .getByRole("button", { name: "Plan for Today", exact: true })
    .click();
  const recurring = page.locator("#recurring-card");
  await expect(recurring.getByText("Nothing recurring yet")).toBeVisible();
  await page.getByRole("button", { name: "Edit plan ›" }).click();
  // Still on Plan, with the card open at Pills and in view.
  await expect(
    page.getByRole("button", { name: "Plan for Today", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await expect(
    recurring.getByRole("tab", { name: "Pills (0)" }),
  ).toHaveAttribute("aria-selected", "true");
  await expect(recurring.getByText("+ Add Recurring Pills")).toBeInViewport();
});

test("Upcoming folds to one line while the next item is more than an hour away, and opens within the hour", async ({
  page,
}) => {
  const early = new Date();
  early.setHours(6, 0, 0, 0);
  await page.clock.setFixedTime(early);
  await login(page, await createAccount());
  const seeded = await page.request.post("/api/v1/commit", {
    headers: {
      origin: "http://localhost:4173",
      "idempotency-key": crypto.randomUUID(),
    },
    data: {
      operations: ["Vitamin D", "Zinc"].map((name) => ({
        action: "put",
        row: {
          id: crypto.randomUUID(),
          kind: "schedule",
          date: null,
          category: "supplements",
          revision: 0,
          data: { name, time: "09:00", frequency: "daily" },
        },
      })),
    },
  });
  expect(seeded.status()).toBe(200);
  await page.reload();
  const upcoming = page.locator("#upcoming-card");

  // 3 hours ahead: one line, tap to open, ▲ folds it again.
  await expect(upcoming).toHaveText(
    /🔔 Next at 9:00 AM\s·\s(Vitamin D|Zinc)\s\+1 more/,
  );
  await expect(upcoming.getByText("See plan for today ›")).toHaveCount(0);
  await upcoming.click();
  await expect(upcoming.getByText("Vitamin D", { exact: true })).toBeVisible();
  await expect(upcoming.getByText("Zinc", { exact: true })).toBeVisible();
  await upcoming.getByText("▲", { exact: true }).click();
  await expect(upcoming.getByText("▼", { exact: true })).toBeVisible();
  await expect(upcoming.getByText("See plan for today ›")).toHaveCount(0);
  await expect(upcoming).toContainText("Next at 9:00 AM");

  // Within the hour: open on its own, with no fold.
  const soon = new Date(early);
  soon.setHours(8, 15, 0, 0);
  await page.clock.setFixedTime(soon);
  await page.reload();
  await expect(upcoming.getByText("Vitamin D", { exact: true })).toBeVisible();
  await expect(upcoming.getByText("See plan for today ›")).toBeVisible();
  await expect(upcoming.getByText("▲", { exact: true })).toHaveCount(0);
});

test("Medical Visits: booked and to-schedule visits on Plan, Home shows the next week, Done logs a Visit and a yearly one comes back", async ({
  page,
}) => {
  const now = new Date();
  now.setHours(8, 0, 0, 0);
  await page.clock.setFixedTime(now);
  const ymd = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const ym = (d: Date) => ymd(d).slice(0, 7);
  const monthName = (d: Date) =>
    d.toLocaleDateString("en-US", { month: "short" });
  const today = ymd(now);
  const tomorrow = ymd(new Date(now.getTime() + 86_400_000));
  const from = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const to = new Date(now.getFullYear(), now.getMonth() + 2, 1);
  const nextFrom = new Date(from.getFullYear() + 1, from.getMonth(), 1);
  const nextTo = new Date(to.getFullYear() + 1, to.getMonth(), 1);
  const nextWindow =
    nextFrom.getFullYear() === nextTo.getFullYear()
      ? `${monthName(nextFrom)} – ${monthName(nextTo)} ${nextTo.getFullYear()}`
      : `${monthName(nextFrom)} ${nextFrom.getFullYear()} – ${monthName(nextTo)} ${nextTo.getFullYear()}`;

  await login(page, await createAccount());
  await page
    .getByRole("button", { name: "Plan for Today", exact: true })
    .click();
  const card = page.locator("#medical-visits-card");
  await expect(card).toContainText("No visits planned yet");

  // A booked visit for tomorrow.
  await card.getByRole("button", { name: "+ Add visit" }).click();
  await card.getByLabel("What").fill("Knee appointment");
  await card.getByLabel("Date").fill(tomorrow);
  await card.getByLabel("Time (optional)").fill("10:30");
  await card.getByLabel("Notes (optional)").fill("Dr. Patel");
  await card.getByRole("button", { name: "Add visit", exact: true }).click();
  await expect(
    card.getByRole("button", { name: /Knee appointment/ }),
  ).toContainText("Tomorrow · 10:30 AM · Dr. Patel");

  // A yearly one that isn't booked yet, due over the next two months.
  await card.getByRole("button", { name: "+ Add visit" }).click();
  await card.getByLabel("What").fill("Annual primary care");
  await card.getByRole("button", { name: "🗓️ Not booked yet" }).click();
  await card.getByLabel("Due from").fill(ym(from));
  await card.getByLabel("Until (optional)").fill(ym(to));
  await card.getByLabel("🔁 Repeats yearly").check();
  await card.getByRole("button", { name: "Add visit", exact: true }).click();
  const annualRow = card.getByRole("button", { name: /Annual primary care/ });
  await expect(card.getByText("To schedule", { exact: true })).toBeVisible();
  await expect(annualRow).toContainText("🔁 yearly");
  await expect(annualRow).toContainText("Set date");

  // Home: tomorrow's visit is in Upcoming; tapping it opens it on Plan.
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  const upcoming = page.locator("#upcoming-card");
  await expect(upcoming).toContainText("Knee appointment");
  await expect(upcoming).toContainText("⛑️ Tomorrow · 10:30 AM");
  await expect(upcoming).not.toContainText("Annual primary care");
  await upcoming.getByRole("button", { name: /Knee appointment/ }).click();
  await expect(card.getByRole("button", { name: "📅 New date" })).toBeVisible();
  // Not yet: Done only shows on the day.
  await expect(card.getByRole("button", { name: "✓ Done" })).toHaveCount(0);

  // Booking the annual visit for today moves it to Scheduled.
  await annualRow.click();
  await expect(card.getByLabel("Date")).toBeVisible();
  await card.getByLabel("Date").fill(today);
  await card.getByRole("button", { name: "Save", exact: true }).click();
  const booked = card.getByRole("button", { name: /Annual primary care/ });
  await expect(booked).toContainText("Today");
  await expect(booked).not.toContainText("Set date");

  // Done: a Visit on today's Timeline, and next year's back on To schedule.
  await booked.click();
  await card.getByLabel("How did it go? (optional)").fill("All good");
  await card.getByRole("button", { name: "✓ Done" }).click();
  await expect(card.getByRole("status")).toContainText(
    `✓ Annual primary care logged on your Timeline. 🔁 Next one added to To schedule: ${nextWindow}.`,
  );
  await expect(
    card.getByRole("button", { name: /Annual primary care/ }),
  ).toContainText("Set date");
  let state = await (await page.request.get("/api/v1/state")).json();
  type Row = {
    kind: string;
    category: string | null;
    date: string | null;
    data: Record<string, unknown>;
  };
  const visitEntry = (rows: Row[]) =>
    rows.find(
      (row) =>
        row.kind === "entry" &&
        row.category === "medical" &&
        row.data.event === "Annual primary care",
    );
  expect(visitEntry(state.rows)).toMatchObject({
    date: today,
    data: { event: "Annual primary care", notes: "All good" },
  });
  expect(
    state.rows.find(
      (row: Row) =>
        row.kind === "schedule" && row.data.name === "Annual primary care",
    ).data,
  ).toEqual({
    name: "Annual primary care",
    yearly: true,
    dueFrom: ym(nextFrom),
    dueTo: ym(nextTo),
  });

  // Undo puts it back, booked for today, and takes the Visit off.
  await card.getByRole("button", { name: "Undo" }).click();
  await expect(
    card.getByRole("button", { name: /Annual primary care/ }),
  ).toContainText("Today");
  state = await (await page.request.get("/api/v1/state")).json();
  expect(visitEntry(state.rows)).toBeUndefined();

  // Cancelling a visit takes it off the list.
  await card.getByRole("button", { name: /Knee appointment/ }).click();
  await card.getByRole("button", { name: "Cancel visit" }).click();
  await expect(card.getByRole("status")).toContainText(
    "Knee appointment cancelled",
  );
  await expect(
    card.getByRole("button", { name: /Knee appointment/ }),
  ).toHaveCount(0);
});

test("photo reading notes in Settings go with every food photo, and a folded note goes with one", async ({
  page,
}) => {
  await login(page, await createAccount());
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const card = page.locator("#photo-notes-card");
  await expect(card).toContainText("None yet");
  await card.getByText("📷 Photo reading notes").click();
  await card
    .getByLabel("Photo reading notes")
    .fill("A milky coffee with latte art is my oat milk cappuccino.");
  await card.getByRole("button", { name: "Save", exact: true }).click();
  await expect(card).toContainText("Saved");
  await expect
    .poll(async () => {
      const snapshot = await (await page.request.get("/api/v1/state")).json();
      return snapshot.rows.find(
        (row: { kind: string }) => row.kind === "settings",
      )?.data.photoNotes;
    })
    .toBe("A milky coffee with latte art is my oat milk cappuccino.");

  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  await openAddEntry(page);
  await page.getByRole("button", { name: /Food/ }).click();
  const form = page.locator("#add-entry-card");
  // The one-off note starts folded.
  await expect(form.getByLabel("Hint for the photo")).toHaveCount(0);
  await form
    .getByRole("button", { name: "💬 Add a hint for the photo ▼" })
    .click();
  await form
    .getByLabel("Hint for the photo")
    .fill("almond milk, not oat milk this time");
  const sent = page.waitForRequest((request) =>
    request.url().endsWith("/api/v1/screenshot"),
  );
  await form.getByLabel("Add from a photo").setInputFiles({
    name: "coffee.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64",
    ),
  });
  expect((await sent).postDataJSON().note).toBe(
    "almond milk, not oat milk this time",
  );
  const result = form.locator("#photo-result");
  await expect(result).toContainText("Grilled salmon, rice, broccoli");
  await expect(result).toContainText("Read with your photo notes");
  // Undo takes the photo back, and the typing fields return.
  await form.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(form.locator("#photo-result")).toHaveCount(0);
  await expect(page.getByPlaceholder("What did you eat?")).toHaveValue("");
});

test("height, pill photos and the For the doctor box", async ({ page }) => {
  await login(page, await createAccount());
  const pixel = (name: string) => ({
    name,
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64",
    ),
  });
  const seeded = await page.request.post("/api/v1/commit", {
    headers: {
      origin: "http://localhost:4173",
      "idempotency-key": crypto.randomUUID(),
    },
    data: {
      operations: [
        {
          action: "put",
          row: {
            id: crypto.randomUUID(),
            kind: "schedule",
            date: null,
            category: "supplements",
            revision: 0,
            data: {
              name: "Osteo Bi-Flex Ease",
              time: "09:00",
              frequency: "daily",
            },
          },
        },
        {
          action: "put",
          row: {
            id: crypto.randomUUID(),
            kind: "entry",
            date: "2025-06-15",
            category: "weight",
            revision: 0,
            data: { weight: 64.5, time: "07:30" },
          },
        },
      ],
    },
  });
  expect(seeded.status()).toBe(200);
  await page.reload();

  // Height, once, in Settings (cm, as the weight unit is kg).
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const heightCard = page.locator("#weight-height-card");
  await expect(heightCard).toContainText("Not set");
  await heightCard.getByText("⚖️ Weight & Height").click();
  await heightCard.getByLabel("Height in cm").fill("168");
  await heightCard.getByRole("button", { name: "Save", exact: true }).click();
  await expect(heightCard).toContainText("✓ Saved");
  await expect
    .poll(async () => {
      const snapshot = await (await page.request.get("/api/v1/state")).json();
      return snapshot.rows.find(
        (row: { kind: string }) => row.kind === "settings",
      )?.data.heightCm;
    })
    .toBe(168);

  // Photos of a recurring pill: add two, remove one, open the other.
  await openRecurring(page, "Pills");
  const pills = page.locator("#recurring-card");
  await pills.getByText("Osteo Bi-Flex Ease", { exact: true }).click();
  const photos = pills.getByTestId("pill-photos");
  await photos
    .getByLabel("Add a photo of the pill")
    .setInputFiles([pixel("bottle.png"), pixel("label.png")]);
  await expect(
    photos.getByRole("button", { name: "Open pill photo 2" }),
  ).toBeVisible();
  page.once("dialog", (dialog) => void dialog.accept());
  await photos.getByRole("button", { name: "Remove pill photo 2" }).click();
  await expect(
    photos.getByRole("button", { name: "Open pill photo 2" }),
  ).toHaveCount(0);
  await photos.getByRole("button", { name: "Open pill photo 1" }).click();
  const viewer = page.getByRole("dialog", {
    name: "Photos of Osteo Bi-Flex Ease",
  });
  await expect(viewer.getByRole("img")).toBeVisible();
  await viewer.getByRole("button", { name: "✕ Close" }).click();
  await expect(viewer).toHaveCount(0);
  await pills.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(
    pills.getByRole("button", { name: "Show photos of Osteo Bi-Flex Ease" }),
  ).toBeVisible();

  // For the doctor, from the Medical Visits card on Plan.
  await page
    .getByRole("button", { name: "Plan for Today", exact: true })
    .click();
  const visits = page.locator("#medical-visits-card");
  await visits.getByRole("button", { name: "🩺 For the doctor ▼" }).click();
  const box = visits.getByTestId("for-the-doctor");
  await expect(box).toContainText("Height168 cm");
  await expect(box).toContainText("Weight · Jun 15, 202564.5 kg");
  await expect(box).toContainText("💊 Osteo Bi-Flex Ease");
  await box
    .getByRole("button", { name: "Show photos of Osteo Bi-Flex Ease" })
    .click();
  await expect(viewer.getByRole("img")).toBeVisible();
  await viewer.getByRole("button", { name: "✕ Close" }).click();
  await visits.getByRole("button", { name: "🩺 For the doctor ▲" }).click();
  await expect(box).toHaveCount(0);

  // A visit opened on its day shows the same box.
  const today = await page.evaluate(() => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  });
  await visits.getByRole("button", { name: "+ Add visit" }).click();
  await visits.getByLabel("What").fill("Knee appointment");
  await visits.getByLabel("Date").fill(today);
  await visits.getByRole("button", { name: "Add visit", exact: true }).click();
  await visits.getByRole("button", { name: /Knee appointment/ }).click();
  await expect(box).toContainText("Height168 cm");
  await expect(box).toContainText("💊 Osteo Bi-Flex Ease");
});

test("a visit keeps its papers: when it's done, on its entry, and in Past visits", async ({
  page,
}) => {
  await login(page, await createAccount());
  const pixel = (name: string) => ({
    name,
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64",
    ),
  });
  const today = await page.evaluate(() => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  });

  // A booked visit, marked Done with a photo of the paper from it.
  await page
    .getByRole("button", { name: "Plan for Today", exact: true })
    .click();
  const visits = page.locator("#medical-visits-card");
  await visits.getByRole("button", { name: "+ Add visit" }).click();
  await visits.getByLabel("What").fill("Knee appointment");
  await visits.getByLabel("Date").fill(today);
  await visits.getByRole("button", { name: "Add visit", exact: true }).click();
  await visits.getByRole("button", { name: /Knee appointment/ }).click();
  await visits.getByLabel("How did it go? (optional)").fill("PT referral");
  await visits
    .getByLabel("Add a photo for the visit")
    .setInputFiles([pixel("referral.png"), pixel("page2.png")]);
  await expect(visits.getByAltText("Visit photo 2 to keep")).toBeVisible();
  // The thumbnail really shows (not blocked by the page's image policy).
  await expect
    .poll(() =>
      visits
        .getByAltText("Visit photo 1 to keep")
        .evaluate((img: HTMLImageElement) => img.naturalWidth),
    )
    .toBeGreaterThan(0);
  await visits.getByRole("button", { name: "Don't keep photo 2" }).click();
  await expect(visits.getByAltText("Visit photo 2 to keep")).toHaveCount(0);
  await expect(visits).toContainText("Timeline, with its photos.");
  await visits.getByRole("button", { name: "✓ Done" }).click();
  await expect(visits).toContainText("📷 Photo kept with it.");

  // Past visits lists it, and its 📷 opens the paper.
  await visits.getByRole("button", { name: "🗂️ Past visits (1) ▼" }).click();
  const past = visits.getByTestId("past-visit");
  await expect(past).toContainText("Knee appointment");
  await expect(past).toContainText("PT referral");
  await past
    .getByRole("button", { name: "Show photos of Knee appointment" })
    .click();
  const viewer = page.getByRole("dialog", {
    name: "Photos of Knee appointment",
  });
  await expect(viewer.getByRole("img")).toBeVisible();
  await viewer.getByRole("button", { name: "✕ Close" }).click();

  // Later, on the Visit entry: add another page.
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  const timeline = page.locator("#day-timeline-card");
  await openTimeline(page);
  await editEntry(timeline, "Knee appointment", { exact: true });
  const kept = timeline.getByTestId("visit-photos");
  await expect(
    kept.getByRole("button", { name: "Open visit photo 1" }),
  ).toBeVisible();
  await kept
    .getByLabel("Add a photo of the visit")
    .setInputFiles(pixel("page2.png"));
  await expect(
    kept.getByRole("button", { name: "Open visit photo 2" }),
  ).toBeVisible();
  await timeline.getByRole("button", { name: "Cancel", exact: true }).click();

  // A visit logged from Add entry keeps its photo too.
  await openAddEntry(page);
  await page.getByRole("button", { name: /Visits/ }).click();
  await page
    .getByPlaceholder("e.g., Doctor visit, blood test, vaccination")
    .fill("Blood test");
  await page
    .getByLabel("Add a photo for the visit")
    .setInputFiles(pixel("results.png"));
  await page.getByRole("button", { name: "Log Visit", exact: true }).click();
  await expect(timeline.getByText("✓ Visit logged")).toBeVisible();
  await page
    .getByRole("button", { name: "Plan for Today", exact: true })
    .click();
  await visits.getByRole("button", { name: "🗂️ Past visits (2) ▼" }).click();
  await expect(
    visits.getByRole("button", { name: "Show photos of Blood test" }),
  ).toBeVisible();
});

test("next steps are read from a visit's papers, kept when edited, and can be read on demand", async ({
  page,
}) => {
  await login(page, await createAccount());
  const pixel = (name: string) => ({
    name,
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64",
    ),
  });
  const today = await page.evaluate(() => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  });

  // Done with a photo: its next steps are read on their own.
  await page
    .getByRole("button", { name: "Plan for Today", exact: true })
    .click();
  const visits = page.locator("#medical-visits-card");
  await visits.getByRole("button", { name: "+ Add visit" }).click();
  await visits.getByLabel("What").fill("Knee appointment");
  await visits.getByLabel("Date").fill(today);
  await visits.getByRole("button", { name: "Add visit", exact: true }).click();
  await visits.getByRole("button", { name: /Knee appointment/ }).click();
  await visits
    .getByLabel("Add a photo for the visit")
    .setInputFiles(pixel("referral.png"));
  await visits.getByRole("button", { name: "✓ Done" }).click();
  await expect(visits.getByTestId("next-steps-status")).toContainText(
    "📋 2 next steps added to Knee appointment",
  );
  await visits.getByRole("button", { name: "🗂️ Past visits (1) ▼" }).click();
  const steps = visits.getByTestId("past-visit").getByTestId("next-steps");
  await expect(steps).toContainText(
    "Start physical therapy for the right knee",
  );
  await expect(steps).toContainText("Check with your insurance");

  // Edited by hand, then another page: the new step goes below.
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  const timeline = page.locator("#day-timeline-card");
  await openTimeline(page);
  await editEntry(timeline, "Knee appointment", { exact: true });
  const box = timeline.getByLabel("📋 Next steps (one per line)");
  await expect(box).toHaveValue(/Start physical therapy/);
  await box.fill("My own step\nStart physical therapy twice a week");
  await timeline.getByRole("button", { name: "Save", exact: true }).click();
  await openTimeline(page);
  await editEntry(timeline, "Knee appointment", { exact: true });
  await timeline
    .getByTestId("visit-photos")
    .getByLabel("Add a photo of the visit")
    .setInputFiles(pixel("page2.png"));
  await expect(box).toHaveValue(
    "My own step\nStart physical therapy twice a week\nStart physical therapy for the right knee: 2–3 visits a week for 6–8 weeks\nCheck with your insurance that physical therapy is covered\nBook a follow-up visit in 8 weeks",
  );
  await timeline.getByRole("button", { name: "Cancel", exact: true }).click();

  // A visit that already had photos: 📋 Read next steps in Past visits.
  const visitId = crypto.randomUUID();
  const headers = {
    origin: "http://localhost:4173",
    "idempotency-key": crypto.randomUUID(),
  };
  expect(
    (
      await page.request.post("/api/v1/commit", {
        headers,
        data: {
          operations: [
            {
              action: "put",
              row: {
                id: visitId,
                kind: "entry",
                date: "2026-11-02",
                category: "medical",
                revision: 0,
                data: { event: "Dermatology", time: "09:00" },
              },
            },
          ],
        },
      })
    ).status(),
  ).toBe(200);
  expect(
    (
      await page.request.post("/api/v1/photos", {
        headers: { ...headers, "idempotency-key": crypto.randomUUID() },
        data: {
          entryIds: [visitId],
          images: [
            {
              image:
                "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
              mediaType: "image/png",
            },
          ],
        },
      })
    ).status(),
  ).toBe(200);
  await page.reload();
  await page
    .getByRole("button", { name: "Plan for Today", exact: true })
    .click();
  await visits.getByRole("button", { name: "🗂️ Past visits (2) ▼" }).click();
  const derm = visits
    .getByTestId("past-visit")
    .filter({ hasText: "Dermatology" });
  await derm.getByRole("button", { name: "📋 Read next steps" }).click();
  await expect(derm.getByTestId("next-steps")).toContainText(
    "Start physical therapy for the right knee",
  );
  await expect(
    derm.getByRole("button", { name: "📋 Read next steps" }),
  ).toHaveCount(0);

  // ✏️ Edit in Past visits: the visit's Notes and Next steps, in place.
  await derm.getByRole("button", { name: "Edit Dermatology" }).click();
  await derm.getByLabel("Notes").fill("Mole check, all fine");
  await derm
    .getByLabel("📋 Next steps (one per line)")
    .fill("Recheck in a year\n\n- Use sunscreen daily");
  await derm.getByRole("button", { name: "Save", exact: true }).click();
  await expect(derm.getByTestId("past-visit-edit")).toHaveCount(0);
  await expect(derm).toContainText("Mole check, all fine");
  await expect(derm.getByTestId("next-steps")).toContainText(
    "Recheck in a year",
  );
  await expect(derm.getByTestId("next-steps").locator("li")).toHaveCount(2);
  await expect
    .poll(async () => {
      const snapshot = await (await page.request.get("/api/v1/state")).json();
      return snapshot.rows.find((row: { id: string }) => row.id === visitId)
        ?.data;
    })
    .toMatchObject({
      notes: "Mole check, all fine",
      nextSteps: ["Recheck in a year", "Use sunscreen daily"],
      nextStepsEdited: true,
    });
});

test("a running fast can be deleted, after a confirm, from the Timeline or the Fasting card", async ({
  page,
}) => {
  await login(page, await createAccount());
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  const fasting = page.locator("#fasting-card");
  const fasts = async () =>
    (await (await page.request.get("/api/v1/state")).json()).rows.filter(
      (row: { kind: string }) => row.kind === "fast",
    ).length;

  // From the Day Timeline's "Fast started": declining the confirm keeps it.
  await page.getByRole("button", { name: "Start Fast", exact: true }).click();
  await expect(
    fasting.getByRole("button", { name: "Stop Fast" }),
  ).toBeVisible();
  await openTimeline(page);
  const timeline = page.locator("#day-timeline-card");
  await timeline
    .locator("[data-open]")
    .filter({ hasText: "Fast started" })
    .click();
  await timeline.getByRole("button", { name: "Edit", exact: true }).click();
  page.once("dialog", (dialog) => {
    expect(dialog.message()).toBe("Delete this fast? It won't be saved.");
    void dialog.dismiss();
  });
  await timeline.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(timeline.getByText("Actual fast start time")).toBeVisible();
  expect(await fasts()).toBe(1);
  page.once("dialog", (dialog) => void dialog.accept());
  await timeline.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(
    fasting.getByRole("button", { name: "Start Fast", exact: true }),
  ).toBeVisible();
  await expect.poll(fasts).toBe(0);

  // From the Fasting card's Edit start time.
  await fasting
    .getByRole("button", { name: "Start Fast", exact: true })
    .click();
  await fasting.getByRole("button", { name: /You're Fasting!/ }).click();
  await fasting.getByRole("button", { name: "Edit start time" }).click();
  page.once("dialog", (dialog) => void dialog.accept());
  await fasting.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(
    fasting.getByRole("button", { name: "Start Fast", exact: true }),
  ).toBeVisible();
  await expect.poll(fasts).toBe(0);
});

test("stopping a fast before its goal asks first: start over from now, stop, or keep fasting", async ({
  page,
}) => {
  await login(page, await createAccount());
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  const fasting = page.locator("#fasting-card");
  const fastRows = async () =>
    (await (await page.request.get("/api/v1/state")).json()).rows.filter(
      (row: { kind: string }) => row.kind === "fast",
    ) as {
      data: { startTimestampMs: number; endTimestampMs: number | null };
    }[];
  await fasting
    .getByRole("button", { name: "Start Fast", exact: true })
    .click();
  await expect.poll(async () => (await fastRows()).length).toBe(1);

  // Move the start back 3 hours, so the fast is well short of its goal.
  await fasting.getByRole("button", { name: /You're Fasting!/ }).click();
  await fasting.getByRole("button", { name: "Edit start time" }).click();
  const threeHoursAgo = await page.evaluate(() => {
    const at = new Date(Date.now() - 3 * 3_600_000);
    const pad = (n: number) => String(n).padStart(2, "0");
    return {
      date: `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`,
      time: `${pad(at.getHours())}:${pad(at.getMinutes())}`,
    };
  });
  await fasting.getByLabel("Actual fast start date").fill(threeHoursAgo.date);
  await fasting.getByLabel("Actual fast start time").fill(threeHoursAgo.time);
  await fasting.getByRole("button", { name: "Save", exact: true }).click();
  await expect(fasting.getByTestId("fasting-elapsed")).toHaveText(
    /^[23]h \d+m$/,
  );

  // Keep fasting closes the question and changes nothing.
  await fasting.getByRole("button", { name: "Stop Fast", exact: true }).click();
  const ask = fasting.getByTestId("stop-fast-ask");
  await expect(ask).toContainText(/Stop after only [23]h \d+m\?/);
  await ask.getByRole("button", { name: "Keep fasting" }).click();
  await expect(ask).toHaveCount(0);
  await expect(fasting.getByTestId("fasting-elapsed")).toHaveText(
    /^[23]h \d+m$/,
  );

  // Start over from now: the same fast, its start moved to now.
  const before = Date.now();
  await fasting.getByRole("button", { name: "Stop Fast", exact: true }).click();
  await ask.getByRole("button", { name: "🔄 Start over from now" }).click();
  await expect(ask).toHaveCount(0);
  await expect(fasting.getByTestId("fasting-elapsed")).toHaveText(/^0h \d+m$/);
  await expect
    .poll(async () => {
      const rows = await fastRows();
      return (
        rows.length === 1 &&
        rows[0]!.data.endTimestampMs === null &&
        rows[0]!.data.startTimestampMs >= before - 1000
      );
    })
    .toBe(true);

  // Stop the fast ends it, as before.
  await fasting.getByRole("button", { name: "Stop Fast", exact: true }).click();
  await ask.getByRole("button", { name: "Stop the fast", exact: true }).click();
  await expect(
    fasting.getByRole("button", { name: "Start Fast", exact: true }),
  ).toBeVisible();
  await expect
    .poll(async () => (await fastRows())[0]?.data.endTimestampMs !== null)
    .toBe(true);
});

test("Home cards: pick and order them, revert, and quick-add Blood Pressure and Sleep from their own cards", async ({
  page,
}) => {
  await login(page, await createAccount());
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  const top = async (selector: string) =>
    (await page.locator(selector).boundingBox())!.y;

  // The chip menu lists just "Me" until someone shares with me.
  await page.getByTestId("person-chip").click();
  const menu = page.getByRole("menu", { name: "Whose Spartacus" });
  await expect(menu.getByRole("menuitemradio")).toHaveCount(1);
  await expect(menu.getByRole("menuitemradio", { name: /Me/ })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await expect(menu).toContainText("When someone shares their Spartacus");
  await menu.getByRole("menuitemradio", { name: /Me/ }).click();
  await expect(menu).toHaveCount(0);

  // Blood Pressure and Sleep have their own cards: last reading, and +.
  const bp = page.locator("#vitals-home-card");
  await expect(bp.getByTestId("vitals-last-reading")).toHaveText(
    "Nothing logged yet",
  );
  await bp
    .getByRole("button", { name: "Add a Blood Pressure reading" })
    .click();
  await bp.getByPlaceholder("e.g., 120").fill("128");
  await bp.getByPlaceholder("e.g., 80").fill("82");
  await bp.getByPlaceholder("e.g., 72").fill("64");
  await bp
    .getByRole("button", { name: "Log Blood Pressure", exact: true })
    .click();
  await expect(bp.getByTestId("vitals-last-reading")).toContainText(
    "128/82, pulse 64 · today",
  );
  const sleep = page.locator("#sleep-home-card");
  await sleep.getByRole("button", { name: "Add a Sleep reading" }).click();
  await sleep.getByPlaceholder("e.g., 7", { exact: true }).fill("6");
  await sleep.getByPlaceholder("e.g., 30", { exact: true }).fill("45");
  await sleep.getByRole("button", { name: "Log Sleep", exact: true }).click();
  await expect(sleep.getByTestId("sleep-last-reading")).toContainText(
    "6h 45m · today",
  );
  // By default Fasting leads and Blood Pressure sits further down.
  expect(await top("#fasting-card")).toBeLessThan(
    await top("#vitals-home-card"),
  );

  // Settings › Home cards: two lists, "Shown on Home" and "Not shown".
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const cards = page.locator("#home-cards-card");
  await expect(cards).toContainText("All cards, in the usual order");
  await cards.getByText("🏠 Home cards", { exact: true }).click();
  const row = (id: string) => cards.getByTestId(`home-card-${id}`);
  const bpRow = row("vitals");
  await expect(bpRow).toHaveAttribute("data-section", "shown");
  await expect(
    cards.getByText("Drag a card here to hide it from Home"),
  ).toBeVisible();
  // ▲ moves Blood Pressure to the top of Shown, one step at a time.
  await expect(bpRow).toHaveAttribute("data-home-card-index", "4");
  for (const index of ["3", "2", "1", "0"]) {
    await cards.getByRole("button", { name: "Move Blood Pressure up" }).click();
    await expect(bpRow).toHaveAttribute("data-home-card-index", index);
  }
  await expect(
    cards.getByRole("button", { name: "Move Blood Pressure up" }),
  ).toBeDisabled();
  // ▼ on the last shown card crosses the divider and hides it.
  await cards.getByRole("button", { name: "Hide Sleep from Home" }).click();
  await expect(row("sleep")).toHaveAttribute("data-section", "hidden");
  await expect(row("sleep").getByRole("checkbox")).toBeChecked();
  // Dragging ⠿ onto "Not shown" hides a card too.
  const grip = row("weight").getByText("⠿", { exact: true });
  const target = cards.getByText("Not shown", { exact: true });
  const from = (await grip.boundingBox())!;
  const to = (await target.boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + 20, to.y + to.height / 2, { steps: 8 });
  await page.mouse.up();
  await expect(row("weight")).toHaveAttribute("data-section", "hidden");
  // Back with ▲ on the first hidden card.
  await cards.getByRole("button", { name: "Show Weight on Home" }).click();
  await expect(row("weight")).toHaveAttribute("data-section", "shown");

  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  await expect(page.locator("#sleep-home-card")).toHaveCount(0);
  expect(await top("#vitals-home-card")).toBeLessThan(
    await top("#fasting-card"),
  );
  // It stays that way after a reload.
  await page.reload();
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  await expect(page.locator("#vitals-home-card")).toBeVisible();
  await expect(page.locator("#sleep-home-card")).toHaveCount(0);
  expect(await top("#vitals-home-card")).toBeLessThan(
    await top("#fasting-card"),
  );

  // Untracking takes the card off Home, and the folded card says so.
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await cards.getByText("🏠 Home cards", { exact: true }).click();
  await cards.getByRole("checkbox", { name: "Track Blood Pressure" }).uncheck();
  await expect(bpRow).toHaveAttribute("data-section", "hidden");
  await expect(bpRow).toContainText("not tracked");
  await cards.getByText("🏠 Home cards", { exact: true }).click();
  await expect(cards).toContainText(/, \+1 more · not tracking Blood Pressure/);
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  await expect(page.locator("#vitals-home-card")).toHaveCount(0);

  // Tracking it again brings it back at the bottom of Shown.
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await cards.getByText("🏠 Home cards", { exact: true }).click();
  await cards.getByRole("checkbox", { name: "Track Blood Pressure" }).check();
  await expect(bpRow).toHaveAttribute("data-section", "shown");
  await expect(
    cards.getByRole("list", { name: "Shown on Home" }),
  ).toContainText(/Day Timeline.*Blood Pressure/);
  // Upcoming and Day Timeline aren't something to track: no box.
  await expect(row("upcoming").getByRole("checkbox")).toHaveCount(0);

  // Revert to default brings back every card, in the usual order.
  await cards.getByRole("button", { name: "↺ Revert to default" }).click();
  await expect(row("sleep")).toHaveAttribute("data-section", "shown");
  await expect(bpRow).toHaveAttribute("data-home-card-index", "4");
  await expect(
    cards.getByRole("button", { name: "↺ Revert to default" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  await expect(page.locator("#sleep-home-card")).toBeVisible();
  expect(await top("#fasting-card")).toBeLessThan(
    await top("#vitals-home-card"),
  );
});

test("📸 Photo or screenshot on my own Add entry reads any kind of entry", async ({
  page,
}) => {
  await login(page, await createAccount());
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  await openAddEntry(page);
  const png = {
    name: "scale.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64",
    ),
  };
  await page.getByLabel("Pick photos or screenshots").setInputFiles([png]);
  const sent = page.waitForRequest((request) =>
    request.url().endsWith("/api/v1/screenshot"),
  );
  await page
    .locator("#screenshot-picked")
    .getByRole("button", { name: "Read 1 picture", exact: true })
    .click();
  // Not just food: the whole reader, for one's own Spartacus.
  expect((await sent).postDataJSON().all).toBe(true);
  const review = page.locator("#screenshot-review");
  await expect(review.getByText(/Found \d+ entr/)).toBeVisible();
  await expect(
    review.getByTestId("screenshot-reading").filter({ hasText: "134/81" }),
  ).toHaveCount(1);
});

test("a picture naming a pill twice ticks it off once, and a tick made meanwhile doesn't block the save", async ({
  page,
}) => {
  await login(page, await createAccount());
  const headers = {
    origin: "http://localhost:4173",
    "idempotency-key": crypto.randomUUID(),
  };
  const commit = (operations: unknown[]) =>
    page.request.post("/api/v1/commit", {
      headers: { ...headers, "idempotency-key": crypto.randomUUID() },
      data: { operations },
    });
  const ids = {
    aspirin: crypto.randomUUID(),
    mirtazapine: crypto.randomUUID(),
    melatonin: crypto.randomUUID(),
  };
  const schedule = (id: string, name: string, time: string) => ({
    action: "put",
    row: {
      id,
      kind: "schedule",
      date: null,
      category: "supplements",
      revision: 0,
      data: { name, time, frequency: "daily" },
    },
  });
  expect(
    (
      await commit([
        schedule(ids.aspirin, "Aspirin", "21:30"),
        schedule(ids.mirtazapine, "Mirtazapine", "21:00"),
        schedule(ids.melatonin, "Melatonin", "22:00"),
      ])
    ).status(),
  ).toBe(200);
  await page.reload();
  const today = await page.evaluate(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  });
  const tick = (key: string) => ({
    action: "put",
    row: {
      id: crypto.randomUUID(),
      kind: "checklist",
      date: today,
      category: null,
      revision: 0,
      data: { key: `recurring-${key}`, done: true, failed: false },
    },
  });

  // The reader finds Aspirin twice (say, two photos of the same box).
  let names = ["Aspirin", "Aspirin", "Mirtazapine"];
  await page.route("**/api/v1/screenshot", (route) =>
    route.fulfill({
      json: {
        readings: names.map((name) => ({
          category: "supplements",
          date: null,
          timeFrom: "reading",
          data: { time: "21:40", name },
        })),
      },
    }),
  );
  const png = {
    name: "pills.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64",
    ),
  };
  const read = async () => {
    await page.getByRole("button", { name: "Dashboard", exact: true }).click();
    await openAddEntry(page);
    await page.getByLabel("Pick photos or screenshots").setInputFiles([png]);
    await page
      .locator("#screenshot-picked")
      .getByRole("button", { name: "Read 1 picture", exact: true })
      .click();
    const review = page.locator("#screenshot-review");
    await expect(review.getByTestId("screenshot-reading")).toHaveCount(
      names.length,
    );
    return review;
  };
  let review = await read();
  const readings = review.getByTestId("screenshot-reading");
  await expect(readings.nth(0)).toContainText(
    "Also ticks off “Aspirin” (9:30 PM) on the Plan.",
  );
  await expect(readings.nth(1)).not.toContainText("Also ticks off");
  await expect(readings.nth(2)).toContainText(
    "Also ticks off “Mirtazapine” (9:00 PM) on the Plan.",
  );
  // The second one can't pick Aspirin by hand either.
  await readings.nth(1).getByRole("button", { name: "✏️ Edit" }).click();
  const picker = review.getByLabel("Tick off on the Plan");
  await expect(
    picker.locator("option", { hasText: "Aspirin" }),
  ).toHaveAttribute("disabled", "");
  await expect(picker.locator("option", { hasText: "Aspirin" })).toContainText(
    "another entry ticks it off",
  );
  await expect(picker).toHaveValue("");
  await review
    .getByRole("button", { name: "Cancel", exact: true })
    .first()
    .click();

  // Meanwhile Mirtazapine is ticked off on another phone.
  expect((await commit([tick(ids.mirtazapine)])).status()).toBe(200);
  const added = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/v1/commit") &&
      response.request().method() === "POST",
  );
  await review.getByRole("button", { name: "Add 3 entries" }).click();
  expect((await added).status()).toBe(200);
  await expect(page.locator("#screenshot-review")).toHaveCount(0);
  let state = await (await page.request.get("/api/v1/state")).json();
  const ticks = () =>
    state.rows
      .filter((row: { kind: string }) => row.kind === "checklist")
      .map((row: { data: { key: string } }) => row.data.key)
      .sort();
  expect(
    state.rows.filter((row: { kind: string }) => row.kind === "entry"),
  ).toHaveLength(3);
  expect(ticks()).toEqual(
    [`recurring-${ids.aspirin}`, `recurring-${ids.mirtazapine}`].sort(),
  );

  // If a save is still refused, it says which pill changed, and nothing is
  // lost: Add again goes through.
  names = ["Melatonin"];
  review = await read();
  await page.route(
    "**/api/v1/commit",
    async (route) => {
      expect((await commit([tick(ids.melatonin)])).status()).toBe(200);
      await route.fulfill({
        status: 409,
        json: {
          error: {
            code: "CONFLICT",
            message:
              "A conflicting record already exists. Reload and review your changes.",
          },
        },
      });
    },
    { times: 1 },
  );
  await review.getByRole("button", { name: "Add 1 entry" }).click();
  await expect(
    review.getByText(
      "Nothing was saved: “Melatonin” was just ticked off or changed on the Plan, maybe on another phone. Tap Add 1 entry to try again.",
    ),
  ).toBeVisible();
  await review.getByRole("button", { name: "Add 1 entry" }).click();
  await expect(page.locator("#screenshot-review")).toHaveCount(0);
  state = await (await page.request.get("/api/v1/state")).json();
  expect(
    state.rows.filter((row: { kind: string }) => row.kind === "entry"),
  ).toHaveLength(4);
  expect(ticks()).toHaveLength(3);
});
