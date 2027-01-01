import { test, expect, type Page } from "@playwright/test";
import { createHash } from "node:crypto";
import { connect } from "../../src/db/connection";
import { createOperatorAuth } from "../../src/server/operator-auth";

// Someone else's recurring pills, activities and meals: the 🔁 Recurring
// card on their Plan, opened at one tab.
async function openSharedRecurring(
  page: Page,
  tab: "Pills" | "Activities" | "Meals",
) {
  const card = page.locator("#shared-recurring-card").last();
  await expect(card).toBeVisible();
  if (await card.getByText("▼", { exact: true }).isVisible())
    await card.locator("span").first().click();
  await card.getByRole("tab", { name: new RegExp(`^${tab} \\(`) }).click();
  return card;
}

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

// The Day Timeline starts folded; open it (when it isn't) before using it.
async function openTimeline(page: Page) {
  // Let any save in flight finish first (the app disables its form while
  // saving), so a just-logged entry is on the card before it's opened.
  // Someone else's Spartacus sits inside one's own, so take the innermost.
  await expect(page.locator("fieldset.tracker-fieldset").last()).toBeEnabled({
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
async function openAddEntry(page: Page) {
  // "➕ Add entry" opens inside the Day Timeline card, on anyone's Home.
  const timeline = page.locator("#day-timeline-card");
  await expect(timeline).toBeVisible();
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

// Family sharing is a folded card in Settings; open it.
async function openFamilySharing(page: Page) {
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const card = page.locator("#family-sharing-card");
  await expect(card).toBeVisible();
  if (await card.getByText("▼", { exact: true }).isVisible())
    await card.getByText("👪 Family sharing", { exact: true }).click();
}

// Switch to the owner's Spartacus with the name chip (every test account
// is called "Browser test"), landing on their Home.
async function openOwner(page: Page) {
  await page.getByTestId("person-chip").click();
  await page.getByRole("menuitemradio", { name: /Browser/ }).click();
  await expect(page.getByTestId("person-chip")).toContainText("Browser");
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
}

const url = process.env.TEST_DATABASE_URL;
if (!url || !new URL(url).pathname.endsWith("_test"))
  throw new Error(
    "E2E requires a disposable TEST_DATABASE_URL ending in _test",
  );
const database = connect(url);
const operator = createOperatorAuth(database);
const userIds: string[] = [];
test.beforeEach(async ({ context }, testInfo) => {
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

test("family read-only sharing: add, view, and revoke", async ({
  page,
  context,
}) => {
  const ownerEmail = await createAccount();
  const viewerEmail = await createAccount();

  // Owner logs food, then shares their tracker with the viewer by email.
  await login(page, ownerEmail);
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  await openAddEntry(page);
  await page.getByRole("button", { name: /Food/ }).click();
  await page.getByPlaceholder("What did you eat?").fill("Oatmeal with berries");
  await page.getByRole("button", { name: "Log Food" }).click();
  await openTimeline(page);
  await expect(
    page.locator("#day-timeline-card").getByText("Oatmeal with berries"),
  ).toBeVisible();

  await openFamilySharing(page);
  // "Share my Timeline" starts collapsed, since it's rarely used.
  await expect(page.getByText("Not shared with anyone yet.")).toBeVisible();
  await expect(page.getByLabel("Add by email")).toHaveCount(0);
  await page.getByText("+ Add someone to share with").click();
  await page.getByLabel("Add by email").fill(viewerEmail);
  await page.getByRole("button", { name: "Share with this person" }).click();
  await expect(page.getByText(viewerEmail, { exact: true })).toBeVisible();
  // Collapses again after sharing, keeping just the compact expand link.
  await expect(page.getByLabel("Add by email")).toHaveCount(0);
  await expect(page.getByText("+ Add more people")).toBeVisible();

  // Viewer, in a separate browser context, finds the owner in the name chip
  // and in Settings › Family sharing, and sees their Home read-only.
  const viewerContext = await context.browser()!.newContext({
    extraHTTPHeaders: {
      "x-forwarded-for": `198.18.${createHash("sha256").update("viewer").digest()[0]}.${createHash("sha256").update("viewer").digest()[1]}`,
    },
  });
  const viewerPage = await viewerContext.newPage();
  await login(viewerPage, viewerEmail);
  // Spartacus opens on one's own, in purple, with four tabs.
  const bar = viewerPage.getByTestId("top-bar");
  await expect(viewerPage.getByTestId("person-chip")).toHaveText("👩 Me ▾");
  await expect(bar).toHaveCSS("background-color", "rgb(107, 70, 193)");
  await expect(
    viewerPage.getByRole("button", { name: "Family Sharing", exact: true }),
  ).toHaveCount(0);
  await openFamilySharing(viewerPage);
  await expect(viewerPage.getByText("👀 Shared with me")).toBeVisible();
  await expect(
    viewerPage.getByText("🧑 Browser", { exact: true }),
  ).toBeVisible();
  await expect(viewerPage.getByText("You can view ›")).toBeVisible();
  // Tapping them there switches to their Spartacus, like the chip does.
  await viewerPage.getByText(ownerEmail, { exact: true }).click();
  await expect(viewerPage.getByTestId("person-chip")).toHaveText(
    "🧑 Browser ▾",
  );
  // Their Home is in their own colour, with their entries.
  await expect(bar).toHaveCSS("background-color", "rgb(15, 124, 128)");
  await openTimeline(viewerPage);
  await expect(viewerPage.getByText("Oatmeal with berries")).toBeVisible();

  // Stats and Plan are visible read-only too, with no add/edit affordances.
  await viewerPage
    .getByRole("button", { name: "Stats and History", exact: true })
    .click();
  await expect(viewerPage.getByText("⚖️ Weight Trend")).toBeVisible();
  await expect(viewerPage.getByText("🩺 Blood Pressure Trend")).toBeVisible();
  await expect(viewerPage.getByText("😴 Sleep Duration")).toBeVisible();
  await viewerPage
    .getByRole("button", { name: "Plan for Today", exact: true })
    .click();
  const viewerRecurring = await openSharedRecurring(viewerPage, "Activities");
  await expect(
    viewerRecurring.getByText("No recurring activities set up yet."),
  ).toBeVisible();
  await expect(viewerPage.getByText("+ Add Recurring Activities")).toHaveCount(
    0,
  );
  await viewerPage
    .getByRole("button", { name: "Dashboard", exact: true })
    .click();
  // Read-only: no Add entry, and an opened entry has no Edit.
  await openTimeline(viewerPage);
  await expect(
    viewerPage.getByRole("button", { name: "➕ Add entry", exact: true }),
  ).toHaveCount(0);
  await viewerPage.getByText("Oatmeal with berries").click();
  await expect(
    viewerPage.getByRole("button", { name: "Edit", exact: true }),
  ).toHaveCount(0);

  // The chip switches back to one's own Spartacus, in purple again.
  await viewerPage.getByTestId("person-chip").click();
  await viewerPage.getByRole("menuitemradio", { name: /Me/ }).click();
  await expect(bar).toHaveCSS("background-color", "rgb(107, 70, 193)");
  await expect(
    viewerPage.getByRole("button", { name: "➕ Add entry", exact: true }),
  ).toBeVisible();

  // Owner revokes access; the viewer can no longer see it.
  await page.getByRole("button", { name: "Remove" }).click();
  await expect(page.getByText(viewerEmail, { exact: true })).toHaveCount(0);
  await viewerPage.reload();
  await openFamilySharing(viewerPage);
  await expect(
    viewerPage.getByText("No one has shared their Spartacus with you yet."),
  ).toBeVisible();

  await viewerContext.close();
});

test("sharing rejects an unregistered email with a clear error", async ({
  page,
}) => {
  await login(page, await createAccount());
  await openFamilySharing(page);
  await page.getByText("+ Add someone to share with").click();
  await page.getByLabel("Add by email").fill("nobody-like-this@example.test");
  await page.getByRole("button", { name: "Share with this person" }).click();
  await expect(
    page.getByText("No account found with that email address"),
  ).toBeVisible();
});

test("editor-role sharing: add, edit, delete an entry, attributed on both sides", async ({
  page,
  context,
}) => {
  const ownerEmail = await createAccount();
  const editorEmail = await createAccount();

  await login(page, ownerEmail);
  await openFamilySharing(page);
  await page.getByText("+ Add someone to share with").click();
  await page.getByLabel("Add by email").fill(editorEmail);
  await page.getByLabel("Also let them add entries to your Timeline").check();
  await page.getByRole("button", { name: "Share with this person" }).click();
  await expect(
    page.getByText("Can add entries", { exact: true }),
  ).toBeVisible();

  const editorContext = await context.browser()!.newContext({
    extraHTTPHeaders: {
      "x-forwarded-for": `198.18.${createHash("sha256").update("editor").digest()[0]}.${createHash("sha256").update("editor").digest()[1]}`,
    },
  });
  const editorPage = await editorContext.newPage();
  await login(editorPage, editorEmail);
  await openOwner(editorPage);

  // The owner's Home, in their colour, with Add entry like one's own.
  await expect(editorPage.getByTestId("top-bar")).toHaveCSS(
    "background-color",
    "rgb(15, 124, 128)",
  );
  const timeline = editorPage.locator("#day-timeline-card");

  // Editor adds a supplement entry on the owner's behalf.
  await openAddEntry(editorPage);
  await editorPage
    .locator("#add-entry-card")
    .getByRole("button", { name: /Pills/ })
    .click();
  await editorPage.getByPlaceholder("e.g., Magnesium").fill("Magnesium");
  await editorPage.getByRole("button", { name: "Log Pills" }).click();
  await expect(
    editorPage.getByText("✓ Saved to Browser's Spartacus"),
  ).toBeVisible();
  await openTimeline(editorPage);
  await expect(timeline.getByText("Magnesium", { exact: true })).toBeVisible();
  // Attribution stays out of the list; it shows once the entry is opened.
  await expect(editorPage.getByText(`Added by ${editorEmail}`)).toHaveCount(0);
  await timeline.getByText("Magnesium", { exact: true }).click();
  await expect(timeline.getByText(`Added by ${editorEmail}`)).toBeVisible();

  // The owner sees it too on their own Dashboard.
  await page.reload();
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  await openTimeline(page);
  await expect(
    page.locator("#day-timeline-card").getByText("Magnesium"),
  ).toBeVisible();

  // Editor edits the entry they added, then deletes it.
  await timeline.getByRole("button", { name: "Edit", exact: true }).click();
  await timeline
    .locator('input[type="text"]')
    .first()
    .fill("Magnesium, edited");
  await timeline.getByRole("button", { name: "Save", exact: true }).click();
  await openTimeline(editorPage);
  await expect(timeline.getByText("Magnesium, edited")).toBeVisible();
  await timeline.getByText("Magnesium, edited").click();
  await timeline.getByRole("button", { name: "Edit", exact: true }).click();
  await timeline.getByRole("button", { name: "Delete", exact: true }).click();
  await openTimeline(editorPage);
  await expect(timeline.getByText("Magnesium, edited")).toHaveCount(0);

  // Blood pressure, from its own Home card's +.
  const bpCard = editorPage.locator("#vitals-home-card");
  await expect(bpCard.getByText("Nothing logged yet")).toBeVisible();
  await bpCard
    .getByRole("button", { name: "Add a Blood Pressure reading" })
    .click();
  await bpCard.getByPlaceholder("e.g., 120").fill("134");
  await bpCard.getByPlaceholder("e.g., 80").fill("81");
  await bpCard.getByRole("button", { name: "Log Blood Pressure" }).click();
  await expect(editorPage.getByTestId("vitals-last-reading")).toContainText(
    "134/81 · today",
  );

  // Sleep, with an optional deep/REM breakdown, from Add entry.
  await openAddEntry(editorPage);
  await editorPage
    .locator("#add-entry-card")
    .getByRole("button", { name: /Sleep/ })
    .click();
  await editorPage.getByPlaceholder("e.g., 7", { exact: true }).fill("7");
  await editorPage.getByPlaceholder("e.g., 30", { exact: true }).fill("30");
  await editorPage.getByPlaceholder("e.g., 0", { exact: true }).fill("1");
  await editorPage.getByPlaceholder("e.g., 56", { exact: true }).fill("12");
  await editorPage.getByRole("button", { name: "Log Sleep" }).click();
  await openTimeline(editorPage);
  await expect(timeline.getByText("Sleep: 7.5h · Deep 1.2h")).toBeVisible();
  await expect(editorPage.getByTestId("sleep-last-reading")).toContainText(
    "7h 30m · today",
  );

  // Stats tab shows the owner's charts.
  await editorPage
    .getByRole("button", { name: "Stats and History", exact: true })
    .click();
  await expect(editorPage.getByText("⚖️ Weight Trend")).toBeVisible();
  await expect(editorPage.getByText("🩺 Blood Pressure Trend")).toBeVisible();
  await expect(editorPage.getByText("😴 Sleep Duration")).toBeVisible();

  // Plan tab: editor can add, edit and delete a recurring pill for the owner.
  await editorPage
    .getByRole("button", { name: "Plan for Today", exact: true })
    .click();
  await openSharedRecurring(editorPage, "Pills");
  const schedulePills = editorPage.locator("#shared-schedule-supplements");
  await expect(
    schedulePills.getByText("No recurring pills set up yet."),
  ).toBeVisible();
  await schedulePills.getByText("+ Add Recurring Pills").click();
  await schedulePills.getByPlaceholder("e.g., Magnesium").fill("Levadopa");
  await schedulePills.locator('input[type="time"]').fill("08:00");
  await editorPage
    .getByRole("button", { name: "Add Recurring Pills", exact: true })
    .click();
  await expect(schedulePills.getByText("Levadopa")).toBeVisible();
  await expect(schedulePills.getByText("Daily at 8:00 AM")).toBeVisible();

  // The owner sees the new recurring pill too, on their own Plan.
  await page.reload();
  await openRecurring(page, "Pills");
  await expect(
    page.locator("#recurring-card").getByText("Levadopa"),
  ).toBeVisible();

  await schedulePills.getByText("Levadopa").click();
  await editorPage.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(
    editorPage.getByText("No recurring pills set up yet."),
  ).toBeVisible();

  // Their Settings: an editor arranges their Home cards, but what's
  // tracked stays theirs to change.
  await editorPage
    .getByRole("button", { name: "Settings", exact: true })
    .click();
  const theirCards = editorPage.locator("#home-cards-card");
  await theirCards.getByText("🏠 Home cards", { exact: true }).click();
  await expect(
    theirCards.getByRole("checkbox", { name: "Track Sleep" }),
  ).toBeDisabled();
  await theirCards
    .getByRole("button", { name: "Hide Sleep from Home" })
    .click();
  await expect(theirCards.getByTestId("home-card-sleep")).toHaveAttribute(
    "data-section",
    "hidden",
  );
  await page.reload();
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  await expect(page.locator("#fasting-card")).toBeVisible();
  await expect(page.locator("#sleep-home-card")).toHaveCount(0);

  // Demoting back to viewer removes the add-entry affordances.
  await openFamilySharing(page);
  await page.getByRole("button", { name: "Make view-only" }).click();
  await expect(page.getByText("Can view", { exact: true })).toBeVisible();
  await editorPage.reload();
  await openOwner(editorPage);
  await expect(editorPage.locator("#day-timeline-card")).toBeVisible();
  await expect(
    editorPage.getByRole("button", { name: "➕ Add entry", exact: true }),
  ).toHaveCount(0);
  await expect(
    editorPage.getByRole("button", { name: "Add a Blood Pressure reading" }),
  ).toHaveCount(0);

  await editorContext.close();
});

test("Added by shows only once an entry is opened, or tapped when view-only", async ({
  page,
  context,
}) => {
  const ownerEmail = await createAccount();
  const editorEmail = await createAccount();
  await login(page, ownerEmail);
  await openFamilySharing(page);
  await page.getByText("+ Add someone to share with").click();
  await page.getByLabel("Add by email").fill(editorEmail);
  await page.getByLabel("Also let them add entries to your Timeline").check();
  await page.getByRole("button", { name: "Share with this person" }).click();
  await expect(
    page.getByText("Can add entries", { exact: true }),
  ).toBeVisible();

  const hash = createHash("sha256").update("added-by-reveal").digest();
  const editorContext = await context.browser()!.newContext({
    extraHTTPHeaders: { "x-forwarded-for": `198.18.${hash[0]}.${hash[1]}` },
  });
  const editorPage = await editorContext.newPage();
  await login(editorPage, editorEmail);
  await openOwner(editorPage);
  await openAddEntry(editorPage);
  await editorPage
    .locator("#add-entry-card")
    .getByRole("button", { name: /Pills/ })
    .click();
  await editorPage.getByPlaceholder("e.g., Magnesium").fill("Magnesium");
  await editorPage.getByRole("button", { name: "Log Pills" }).click();

  // The list stays compact, with no attribution line until opened.
  const timeline = editorPage.locator("#day-timeline-card");
  await openTimeline(editorPage);
  const entry = timeline.getByText("Magnesium", { exact: true });
  await expect(entry).toBeVisible();
  const addedBy = `Added by ${editorEmail}`;
  await expect(editorPage.getByText(addedBy)).toHaveCount(0);
  await entry.click();
  await expect(timeline.getByText(addedBy)).toBeVisible();
  await entry.click();
  await expect(timeline.getByText(addedBy)).toHaveCount(0);

  // The owner's own Day Timeline works the same way.
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  await page.reload();
  const ownerTimeline = page.locator("#day-timeline-card");
  await openTimeline(page);
  await expect(ownerTimeline.getByText("Magnesium")).toBeVisible();
  await expect(ownerTimeline.getByText(addedBy)).toHaveCount(0);
  await ownerTimeline.getByText("Magnesium").click();
  await expect(ownerTimeline.getByText(addedBy)).toBeVisible();

  // View-only, opening an entry shows who added it, with no Edit.
  await openFamilySharing(page);
  await page.getByRole("button", { name: "Make view-only" }).click();
  await expect(page.getByText("Can view", { exact: true })).toBeVisible();
  await editorPage.reload();
  await openOwner(editorPage);
  await openTimeline(editorPage);
  await entry.click();
  await expect(timeline.getByText(addedBy)).toBeVisible();
  await expect(
    editorPage.getByRole("button", { name: "Edit", exact: true }),
  ).toHaveCount(0);

  await editorContext.close();
});

test("Stats hides the Weight/Fasting/BP/Sleep charts when the owner doesn't track them", async ({
  page,
  context,
}) => {
  const ownerEmail = await createAccount();
  const viewerEmail = await createAccount();

  await login(page, ownerEmail);
  for (const name of ["Fasting", "Weight", "Blood Pressure", "Sleep"])
    await setTracked(page, name, false);

  await openFamilySharing(page);
  await page.getByText("+ Add someone to share with").click();
  await page.getByLabel("Add by email").fill(viewerEmail);
  await page.getByRole("button", { name: "Share with this person" }).click();
  await expect(page.getByText(viewerEmail, { exact: true })).toBeVisible();

  const viewerContext = await context.browser()!.newContext({
    extraHTTPHeaders: {
      "x-forwarded-for": `198.18.${createHash("sha256").update("fasting-stats").digest()[0]}.${createHash("sha256").update("fasting-stats").digest()[1]}`,
    },
  });
  const viewerPage = await viewerContext.newPage();
  await login(viewerPage, viewerEmail);
  await openOwner(viewerPage);
  await viewerPage
    .getByRole("button", { name: "Stats and History", exact: true })
    .click();
  await expect(viewerPage.getByText("⚖️ Weight Trend")).toHaveCount(0);
  await expect(viewerPage.getByText("⏳ Fasting Duration")).toHaveCount(0);
  await expect(viewerPage.getByText("🩺 Blood Pressure Trend")).toHaveCount(0);
  await expect(viewerPage.getByText("😴 Sleep Duration")).toHaveCount(0);

  await viewerContext.close();
});

test("shared Timeline shows the owner's Upcoming recurring items, color-coded by urgency", async ({
  page,
  context,
}) => {
  const ownerEmail = await createAccount();
  const viewerEmail = await createAccount();

  await login(page, ownerEmail);
  const now = new Date();
  const dueTime = `${String(now.getHours()).padStart(2, "0")}:${String(
    now.getMinutes(),
  ).padStart(2, "0")}`;
  await openRecurring(page, "Pills");
  await page.getByText("+ Add Recurring Pills", { exact: true }).click();
  const addPillsCard = page.locator("#add-recurring-pills-card");
  await addPillsCard.getByPlaceholder("e.g., Magnesium").fill("Levadopa");
  await addPillsCard.locator('input[type="time"]').fill(dueTime);
  await page
    .getByRole("button", { name: "Add Recurring Pills", exact: true })
    .click();
  await expect(
    page.locator("#recurring-card").getByText("Levadopa"),
  ).toBeVisible();

  await openFamilySharing(page);
  await page.getByText("+ Add someone to share with").click();
  await page.getByLabel("Add by email").fill(viewerEmail);
  await page.getByRole("button", { name: "Share with this person" }).click();
  await expect(page.getByText(viewerEmail, { exact: true })).toBeVisible();

  const viewerContext = await context.browser()!.newContext({
    extraHTTPHeaders: {
      "x-forwarded-for": `198.18.${createHash("sha256").update("upcoming").digest()[0]}.${createHash("sha256").update("upcoming").digest()[1]}`,
    },
  });
  const viewerPage = await viewerContext.newPage();
  await login(viewerPage, viewerEmail);
  await openOwner(viewerPage);
  await expect(viewerPage.getByText("🔔 Upcoming")).toBeVisible();
  await expect(viewerPage.getByText("Levadopa")).toBeVisible();
  await expect(viewerPage.getByText(/Due now/)).toBeVisible();

  // The Upcoming card only makes sense for today; it's gone on a past date.
  await viewerPage.locator('input[type="date"]').fill("2020-01-02");
  await expect(viewerPage.getByText("🔔 Upcoming")).toHaveCount(0);
  // Restore today before the rest of the test continues.
  await viewerPage.reload();
  await openOwner(viewerPage);

  // Once the owner marks it done, it drops off the shared Upcoming card too.
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  await page.getByText("Levadopa").click();
  await page.getByRole("button", { name: "Confirm", exact: true }).click();
  await viewerPage.reload();
  await openOwner(viewerPage);
  await expect(viewerPage.getByText("🔔 Upcoming")).toHaveCount(0);

  await viewerContext.close();
});

test("an editor can complete or skip the owner's Upcoming items from a shared Timeline", async ({
  page,
  context,
}) => {
  const ownerEmail = await createAccount();
  const editorEmail = await createAccount();

  await login(page, ownerEmail);
  const now = new Date();
  const dueTime = `${String(now.getHours()).padStart(2, "0")}:${String(
    now.getMinutes(),
  ).padStart(2, "0")}`;
  await openRecurring(page, "Pills");
  await page.getByText("+ Add Recurring Pills", { exact: true }).click();
  const addPillsCard = page.locator("#add-recurring-pills-card");
  await addPillsCard.getByPlaceholder("e.g., Magnesium").fill("Levadopa");
  await addPillsCard.locator('input[type="time"]').fill(dueTime);
  await page
    .getByRole("button", { name: "Add Recurring Pills", exact: true })
    .click();
  await expect(
    page.locator("#recurring-card").getByText("Levadopa"),
  ).toBeVisible();
  await page.getByText("+ Add Recurring Pills").click();
  await addPillsCard.getByPlaceholder("e.g., Magnesium").fill("Vitamin D");
  await addPillsCard.locator('input[type="time"]').fill(dueTime);
  await page
    .getByRole("button", { name: "Add Recurring Pills", exact: true })
    .click();
  await expect(
    page.locator("#recurring-card").getByText("Vitamin D"),
  ).toBeVisible();

  await openFamilySharing(page);
  await page.getByText("+ Add someone to share with").click();
  await page.getByLabel("Add by email").fill(editorEmail);
  await page.getByLabel("Also let them add entries to your Timeline").check();
  await page.getByRole("button", { name: "Share with this person" }).click();
  await expect(page.getByText(editorEmail, { exact: true })).toBeVisible();

  const editorContext = await context.browser()!.newContext({
    extraHTTPHeaders: {
      "x-forwarded-for": `198.18.${createHash("sha256").update("upcoming-editor").digest()[0]}.${createHash("sha256").update("upcoming-editor").digest()[1]}`,
    },
  });
  const editorPage = await editorContext.newPage();
  await login(editorPage, editorEmail);
  await openOwner(editorPage);
  const upcoming = editorPage.locator("#upcoming-card");
  await expect(upcoming).toBeVisible();
  await expect(upcoming.getByText("Levadopa")).toBeVisible();

  // Confirming logs an actual entry for the owner, not just a checked box.
  await upcoming.getByText("Levadopa").click();
  await editorPage.getByPlaceholder("e.g., dosage, duration...").fill("1 tab");
  await editorPage
    .getByRole("button", { name: "Confirm", exact: true })
    .click();
  await expect(upcoming.getByText("Levadopa")).toHaveCount(0);
  await expect(upcoming.getByText("Vitamin D")).toBeVisible();

  // Skipping clears it from Upcoming without logging an entry.
  await upcoming.getByText("Vitamin D").click();
  await upcoming.getByText("Mark as Skipped", { exact: true }).click();
  await expect(editorPage.getByText("🔔 Upcoming")).toHaveCount(0);

  // The owner sees the logged entry, attributed to the editor, and neither
  // pill shows as due anymore on their own Dashboard.
  await page.reload();
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  const timeline = page.locator("#day-timeline-card");
  await openTimeline(page);
  await expect(timeline.getByText("Levadopa", { exact: true })).toBeVisible();
  await openTimeline(page);
  await expect(timeline.getByText(`Added by ${editorEmail}`)).toHaveCount(0);
  // Opened for reading: its dose and who added it.
  await timeline.getByText("Levadopa", { exact: true }).click();
  await expect(timeline.getByText("1 tab", { exact: true })).toBeVisible();
  await expect(timeline.getByText(`Added by ${editorEmail}`)).toBeVisible();
  await timeline.getByText("Levadopa", { exact: true }).click();
  await expect(page.getByText("🔔 Upcoming")).toHaveCount(0);

  await editorContext.close();
});

test("an editor can complete or skip every item due today from the shared Plan tab, not just the nearest", async ({
  page,
  context,
}) => {
  const ownerEmail = await createAccount();
  const editorEmail = await createAccount();

  await login(page, ownerEmail);
  const now = new Date();
  // Fixed times, not "now" and "now + 2h": past 22:00 the latter wraps to
  // early morning and sorts first, which made the test depend on the hour.
  const dueTime = "00:01";
  const laterTime = "23:58";
  await openRecurring(page, "Pills");
  await page.getByText("+ Add Recurring Pills", { exact: true }).click();
  const addPillsCard = page.locator("#add-recurring-pills-card");
  await addPillsCard.getByPlaceholder("e.g., Magnesium").fill("Levadopa");
  await addPillsCard.locator('input[type="time"]').fill(dueTime);
  await page
    .getByRole("button", { name: "Add Recurring Pills", exact: true })
    .click();
  await expect(
    page.locator("#recurring-card").getByText("Levadopa"),
  ).toBeVisible();
  await page.getByText("+ Add Recurring Pills").click();
  await addPillsCard.getByPlaceholder("e.g., Magnesium").fill("Vitamin D");
  await addPillsCard.locator('input[type="time"]').fill(laterTime);
  await page
    .getByRole("button", { name: "Add Recurring Pills", exact: true })
    .click();
  await expect(
    page.locator("#recurring-card").getByText("Vitamin D"),
  ).toBeVisible();

  await openFamilySharing(page);
  await page.getByText("+ Add someone to share with").click();
  await page.getByLabel("Add by email").fill(editorEmail);
  await page.getByLabel("Also let them add entries to your Timeline").check();
  await page.getByRole("button", { name: "Share with this person" }).click();
  await expect(page.getByText(editorEmail, { exact: true })).toBeVisible();

  const editorContext = await context.browser()!.newContext({
    extraHTTPHeaders: {
      "x-forwarded-for": `198.18.${createHash("sha256").update("plan-today-editor").digest()[0]}.${createHash("sha256").update("plan-today-editor").digest()[1]}`,
    },
  });
  const editorPage = await editorContext.newPage();
  await login(editorPage, editorEmail);
  await openOwner(editorPage);

  // The Upcoming card (Timeline tab) only shows the nearest-due item.
  const upcoming = editorPage.locator("#upcoming-card");
  await expect(upcoming.getByText("Levadopa")).toBeVisible();
  await expect(upcoming.getByText("Vitamin D")).toHaveCount(0);

  // The Plan tab's "Plan for Today" checklist shows every item due today.
  await editorPage
    .getByRole("button", { name: "Plan for Today", exact: true })
    .click();
  const planToday = editorPage.locator("#shared-plan-for-today");
  await expect(planToday.getByText("Levadopa")).toBeVisible();
  await expect(planToday.getByText("Vitamin D")).toBeVisible();

  // Confirmed at a different time than scheduled: the list shows when it
  // was actually taken, not when it was due.
  const to12h = (hhmm: string) => {
    const [h, m] = hhmm.split(":").map(Number);
    return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
  };
  const takenTime = `${String((now.getHours() + 5) % 24).padStart(2, "0")}:17`;
  await planToday.getByText("Levadopa").click();
  await planToday.locator('input[type="time"]').fill(takenTime);
  await editorPage.getByPlaceholder("e.g., dosage, duration...").fill("1 tab");
  await editorPage
    .getByRole("button", { name: "Confirm", exact: true })
    .click();
  await expect(planToday.getByText("Levadopa", { exact: true })).toHaveCSS(
    "text-decoration-line",
    "line-through",
  );
  await expect(
    planToday.getByText(to12h(takenTime), { exact: true }),
  ).toBeVisible();
  await expect(
    planToday.getByText(to12h(dueTime), { exact: true }),
  ).toHaveCount(0);

  await planToday.getByText("Vitamin D").click();
  await editorPage.getByText("Mark as Skipped", { exact: true }).click();
  await expect(planToday.getByText("Skipped", { exact: true })).toBeVisible();

  // The owner sees both outcomes: a logged, attributed entry for the
  // confirmed pill, and the same done/skipped state on their own Plan tab.
  await page.reload();
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  const timeline = page.locator("#day-timeline-card");
  await openTimeline(page);
  await expect(timeline.getByText("Levadopa", { exact: true })).toBeVisible();
  await openTimeline(page);
  await expect(timeline.getByText(`Added by ${editorEmail}`)).toHaveCount(0);
  // Opened for reading: its dose and who added it.
  await timeline.getByText("Levadopa", { exact: true }).click();
  await expect(timeline.getByText("1 tab", { exact: true })).toBeVisible();
  await expect(timeline.getByText(`Added by ${editorEmail}`)).toBeVisible();
  await timeline.getByText("Levadopa", { exact: true }).click();
  await page
    .getByRole("button", { name: "Plan for Today", exact: true })
    .click();
  await expect(page.getByText("Vitamin D", { exact: true })).toHaveCSS(
    "text-decoration-line",
    "line-through",
  );
  await expect(page.getByText("Skipped", { exact: true })).toBeVisible();
  await expect(page.getByText(to12h(takenTime), { exact: true })).toBeVisible();
  await expect(page.getByText(to12h(dueTime), { exact: true })).toHaveCount(0);

  await editorContext.close();
});

test("an editor can search the owner's History list and edit an entry in place", async ({
  page,
  context,
}) => {
  const ownerEmail = await createAccount();
  const editorEmail = await createAccount();

  await login(page, ownerEmail);
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  for (const note of ["Buttered toast", "Tomato soup"]) {
    await openAddEntry(page);
    await page.getByRole("button", { name: /Food/ }).click();
    await page.getByPlaceholder("What did you eat?").fill(note);
    await page.getByRole("button", { name: "Log Food" }).click();
    await openTimeline(page);
    await expect(
      page.locator("#day-timeline-card").getByText(note, { exact: true }),
    ).toBeVisible();
  }
  await openFamilySharing(page);
  await page.getByText("+ Add someone to share with").click();
  await page.getByLabel("Add by email").fill(editorEmail);
  await page.getByLabel("Also let them add entries to your Timeline").check();
  await page.getByRole("button", { name: "Share with this person" }).click();
  await expect(page.getByText(editorEmail, { exact: true })).toBeVisible();

  const editorContext = await context.browser()!.newContext({
    extraHTTPHeaders: {
      "x-forwarded-for": `198.18.${createHash("sha256").update("history-editor").digest()[0]}.${createHash("sha256").update("history-editor").digest()[1]}`,
    },
  });
  const editorPage = await editorContext.newPage();
  await login(editorPage, editorEmail);
  await openOwner(editorPage);
  await editorPage
    .getByRole("button", { name: "Stats and History", exact: true })
    .click();
  await editorPage.getByRole("button", { name: /List/ }).click();

  const list = editorPage.locator("#shared-history-list");
  await editorPage.getByLabel("Search").fill("toast");
  await expect(list.getByText("Buttered toast", { exact: true })).toBeVisible();
  await expect(list.getByText("Tomato soup", { exact: true })).toHaveCount(0);

  await list.getByText("Buttered toast", { exact: true }).click();
  await list.getByRole("button", { name: "✏️ Edit" }).click();
  await list
    .getByPlaceholder("e.g., Grilled chicken, rice, and broccoli")
    .fill("Buttered rye toast");
  await list.getByRole("button", { name: "Save", exact: true }).click();

  // Still on the list with the search kept; the edit shows in place.
  await expect(editorPage.getByLabel("Search")).toHaveValue("toast");
  await expect(
    list.getByText("Buttered rye toast", { exact: true }),
  ).toBeVisible();
  await expect(list.getByRole("button", { name: "Save" })).toHaveCount(0);

  // Switching back to Charts still draws them.
  await editorPage.getByRole("button", { name: /Charts/ }).click();
  await expect(editorPage.getByText("⚖️ Weight Trend")).toBeVisible();

  await page.reload();
  await page.getByRole("button", { name: "Dashboard", exact: true }).click();
  await openTimeline(page);
  await expect(
    page
      .locator("#day-timeline-card")
      .getByText("Buttered rye toast", { exact: true }),
  ).toBeVisible();

  await editorContext.close();
});

test("an editor can catch up yesterday's plan on a shared Timeline, saved to yesterday", async ({
  page,
  context,
}) => {
  const ownerEmail = await createAccount();
  const editorEmail = await createAccount();
  await login(page, ownerEmail);
  // No createdDate: the schedule applies to past days too, like Dad's.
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
              name: "Condersatan 0.5",
              time: "19:30",
              frequency: "daily",
            },
          },
        },
      ],
    },
  });
  expect(seeded.status()).toBe(200);
  await page.reload();
  await openFamilySharing(page);
  await page.getByText("+ Add someone to share with").click();
  await page.getByLabel("Add by email").fill(editorEmail);
  await page.getByLabel("Also let them add entries to your Timeline").check();
  await page.getByRole("button", { name: "Share with this person" }).click();
  await expect(page.getByText(editorEmail, { exact: true })).toBeVisible();

  const editorContext = await context.browser()!.newContext({
    extraHTTPHeaders: {
      "x-forwarded-for": `198.18.${createHash("sha256").update("plan-yesterday").digest()[0]}.${createHash("sha256").update("plan-yesterday").digest()[1]}`,
    },
  });
  const editorPage = await editorContext.newPage();
  await login(editorPage, editorEmail);
  await openOwner(editorPage);
  await editorPage
    .getByRole("button", { name: "Plan for Today", exact: true })
    .click();

  const plan = editorPage.locator("#shared-plan-for-today");
  await expect(plan.getByText("📋 Plan for Today")).toBeVisible();
  await expect(plan.getByRole("button", { name: "Next day" })).toBeDisabled();
  await expect(plan.getByRole("status")).toHaveCount(0);

  const yesterday = new Date(Date.now() - 86_400_000)
    .toISOString()
    .slice(0, 10);
  const shortLabel = new Date(`${yesterday}T12:00:00`).toLocaleDateString(
    "en-US",
    { month: "short", day: "numeric" },
  );
  await plan.getByRole("button", { name: "Previous day" }).click();
  await expect(plan.getByText(`📋 Plan for ${shortLabel}`)).toBeVisible();
  await expect(plan.getByRole("status")).toContainText("not today");

  // A past day's confirm defaults to the scheduled time, not now.
  await plan.getByText("Condersatan 0.5", { exact: true }).click();
  await expect(plan.locator('input[type="time"]')).toHaveValue("19:30");
  await plan.getByPlaceholder("e.g., dosage, duration...").fill("Given by Mom");
  await plan.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(plan.getByText("Condersatan 0.5", { exact: true })).toHaveCSS(
    "text-decoration-line",
    "line-through",
  );

  // Home follows the same day and shows the logged dose.
  await editorPage
    .getByRole("button", { name: "Dashboard", exact: true })
    .click();
  await expect(editorPage.getByLabel("Tracker date")).toHaveValue(yesterday);
  await openTimeline(editorPage);
  const dose = editorPage
    .locator("#day-timeline-card")
    .getByText("Condersatan 0.5", { exact: true });
  await dose.click();
  await expect(editorPage.getByText("Given by Mom")).toBeVisible();

  await editorPage
    .getByRole("button", { name: "Plan for Today", exact: true })
    .click();
  await plan.getByRole("button", { name: "Back to today" }).click();
  await expect(plan.getByText("📋 Plan for Today")).toBeVisible();
  await expect(
    plan.getByText("Condersatan 0.5", { exact: true }),
  ).not.toHaveCSS("text-decoration-line", "line-through");

  const snapshot = await (await page.request.get("/api/v1/state")).json();
  expect(
    snapshot.rows.find(
      (row: { kind: string; category: string }) =>
        row.kind === "entry" && row.category === "supplements",
    ),
  ).toMatchObject({
    date: yesterday,
    data: expect.objectContaining({ time: "19:30" }),
  });
  expect(
    snapshot.rows.find((row: { kind: string }) => row.kind === "checklist"),
  ).toMatchObject({ date: yesterday });

  await editorContext.close();
});

test("an editor can un-skip and unmark the owner's Plan items, on any day", async ({
  page,
  context,
}) => {
  const ownerEmail = await createAccount();
  const editorEmail = await createAccount();
  await login(page, ownerEmail);
  const seeded = await page.request.post("/api/v1/commit", {
    headers: {
      origin: "http://localhost:4173",
      "idempotency-key": crypto.randomUUID(),
    },
    data: {
      operations: ["Magnesium", "Levadopa"].map((name, i) => ({
        action: "put",
        row: {
          id: crypto.randomUUID(),
          kind: "schedule",
          date: null,
          category: "supplements",
          revision: 0,
          data: { name, time: i ? "21:00" : "20:00", frequency: "daily" },
        },
      })),
    },
  });
  expect(seeded.status()).toBe(200);
  await page.reload();
  await openFamilySharing(page);
  await page.getByText("+ Add someone to share with").click();
  await page.getByLabel("Add by email").fill(editorEmail);
  await page.getByLabel("Also let them add entries to your Timeline").check();
  await page.getByRole("button", { name: "Share with this person" }).click();
  await expect(page.getByText(editorEmail, { exact: true })).toBeVisible();

  const hash = createHash("sha256").update("plan-undo").digest();
  const editorContext = await context.browser()!.newContext({
    extraHTTPHeaders: { "x-forwarded-for": `198.18.${hash[0]}.${hash[1]}` },
  });
  const editorPage = await editorContext.newPage();
  await login(editorPage, editorEmail);
  await openOwner(editorPage);
  await editorPage
    .getByRole("button", { name: "Plan for Today", exact: true })
    .click();
  const plan = editorPage.locator("#shared-plan-for-today");
  const magnesium = plan.getByText("Magnesium", { exact: true });
  const levadopa = plan.getByText("Levadopa", { exact: true });

  // Skip, then tap the skipped row to undo it.
  await magnesium.click();
  await editorPage.getByText("Mark as Skipped", { exact: true }).click();
  await expect(plan.getByText("Skipped", { exact: true })).toBeVisible();
  await magnesium.click();
  await expect(plan.getByText("Skipped", { exact: true })).toHaveCount(0);
  await expect(magnesium).not.toHaveCSS("text-decoration-line", "line-through");

  // Confirm, then tap the done row: Cancel keeps it, Yes, Unmark clears it.
  await levadopa.click();
  await plan.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(levadopa).toHaveCSS("text-decoration-line", "line-through");
  await levadopa.click();
  await expect(plan.getByText("Unmark 💊 Levadopa?")).toBeVisible();
  await plan.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(levadopa).toHaveCSS("text-decoration-line", "line-through");
  await levadopa.click();
  await plan.getByRole("button", { name: "Yes, Unmark", exact: true }).click();
  await expect(plan.getByText("Unmark 💊 Levadopa?")).toHaveCount(0);
  await expect(levadopa).not.toHaveCSS("text-decoration-line", "line-through");

  // The same works on an earlier day picked with the arrows.
  await plan.getByRole("button", { name: "Previous day" }).click();
  await magnesium.click();
  await editorPage.getByText("Mark as Skipped", { exact: true }).click();
  await expect(plan.getByText("Skipped", { exact: true })).toBeVisible();
  await magnesium.click();
  await expect(plan.getByText("Skipped", { exact: true })).toHaveCount(0);

  // No checklist marks remain; the dose logged by Confirm stays.
  const snapshot = await (await page.request.get("/api/v1/state")).json();
  expect(
    snapshot.rows.filter((row: { kind: string }) => row.kind === "checklist"),
  ).toEqual([]);
  expect(
    snapshot.rows.filter(
      (row: { kind: string; category: string }) =>
        row.kind === "entry" && row.category === "supplements",
    ),
  ).toEqual([
    expect.objectContaining({
      data: expect.objectContaining({ name: "Levadopa" }),
    }),
  ]);

  await editorContext.close();
});

test("an editor adds readings from a screenshot after reviewing them, ticking off the Plan", async ({
  page,
  context,
}) => {
  const ownerEmail = await createAccount();
  const editorEmail = await createAccount();
  await login(page, ownerEmail);
  const today = new Date().toISOString().slice(0, 10);
  const scheduleId = crypto.randomUUID();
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
            id: scheduleId,
            kind: "schedule",
            date: null,
            category: "supplements",
            revision: 0,
            data: {
              name: "Levadopa DAY #1",
              time: "07:00",
              frequency: "daily",
            },
          },
        },
        {
          // Already logged: the matching reading starts unticked.
          action: "put",
          row: {
            id: crypto.randomUUID(),
            kind: "entry",
            date: today,
            category: "vitals",
            revision: 0,
            data: { systolic: 134, diastolic: 81, time: "07:30" },
          },
        },
      ],
    },
  });
  expect(seeded.status()).toBe(200);
  await page.reload();
  await openFamilySharing(page);
  await page.getByText("+ Add someone to share with").click();
  await page.getByLabel("Add by email").fill(editorEmail);
  await page.getByLabel("Also let them add entries to your Timeline").check();
  await page.getByRole("button", { name: "Share with this person" }).click();
  await expect(page.getByText(editorEmail, { exact: true })).toBeVisible();

  const hash = createHash("sha256").update("screenshot-import").digest();
  const editorContext = await context.browser()!.newContext({
    extraHTTPHeaders: { "x-forwarded-for": `198.18.${hash[0]}.${hash[1]}` },
  });
  const editorPage = await editorContext.newPage();
  await login(editorPage, editorEmail);
  await openOwner(editorPage);

  // A 1×1 PNG stands in for Mom's screenshot; the test server reads it with
  // canned readings instead of calling the model.
  const png = (name: string) => ({
    name,
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64",
    ),
  });
  // The same 📸 Photo or screenshot as on one's own Add entry. Several
  // can be picked, trimmed and added to before reading.
  await openAddEntry(editorPage);
  await editorPage
    .getByLabel("Pick photos or screenshots")
    .setInputFiles([png("total.png"), png("deep.png"), png("rem.png")]);
  const tray = editorPage.locator("#screenshot-picked");
  await expect(tray.getByRole("img")).toHaveCount(3);
  await tray.getByRole("button", { name: "Remove picture 3" }).click();
  await expect(tray.getByRole("img")).toHaveCount(2);
  await tray.getByLabel("Add another picture").setInputFiles(png("rem.png"));
  await expect(tray.getByRole("img")).toHaveCount(3);
  const sent = editorPage.waitForRequest((request) =>
    request.url().endsWith("/screenshot"),
  );
  // A short note for the reader goes along with them.
  await editorPage
    .getByLabel("Note for the reader (optional)")
    .fill("They're in Florida time right now");
  await tray
    .getByRole("button", { name: "Read 3 pictures", exact: true })
    .click();
  // All three go in one request, so the reader can combine them.
  const body = (await sent).postDataJSON();
  expect(body.images).toHaveLength(3);
  expect(body.note).toBe("They're in Florida time right now");
  const review = editorPage.locator("#screenshot-review");
  await expect(review.getByText("Found 4 entries")).toBeVisible();
  const rows = review.getByTestId("screenshot-reading");
  await expect(rows).toHaveCount(4);
  // The category buttons step aside while reviewing.
  await expect(editorPage.getByRole("button", { name: "🍎 Food" })).toHaveCount(
    0,
  );

  const bp = rows.filter({ hasText: "134/81" });
  await expect(bp.getByRole("checkbox")).not.toBeChecked();
  await expect(bp).toContainText("Already logged on that day");
  await expect(rows.filter({ hasText: "Sleep" })).toContainText(
    "Time is when the message was sent.",
  );
  await expect(rows.filter({ hasText: "Levadopa" })).toContainText(
    "Also ticks off “Levadopa DAY #1” (7:00 AM) on the Plan.",
  );
  const weight = rows.filter({ hasText: "Weight" });
  await expect(weight).toContainText("No date in the picture");

  // Fix the weight before adding it.
  await weight.getByRole("button", { name: "✏️ Edit" }).click();
  await review.locator('input[type="number"]').first().fill("82");
  await review.getByRole("button", { name: "Save", exact: true }).click();
  await expect(weight).toContainText("Weight: 82 kg");

  const added = editorPage.waitForResponse(
    (response) =>
      response.url().endsWith(`/commit`) &&
      response.request().method() === "POST",
  );
  await review.getByRole("button", { name: "Add 3 entries" }).click();
  expect((await added).status()).toBe(200);
  await expect(
    editorPage.getByText("Added 3 entries from the picture"),
  ).toBeVisible();
  await expect(editorPage.locator("#screenshot-review")).toHaveCount(0);

  const snapshot = await (await page.request.get("/api/v1/state")).json();
  const entries = snapshot.rows.filter(
    (row: { kind: string }) => row.kind === "entry",
  );
  expect(
    entries.map((row: { category: string }) => row.category).sort(),
  ).toEqual(["sleep", "supplements", "vitals", "weight"]);
  expect(
    entries.find((row: { category: string }) => row.category === "weight"),
  ).toMatchObject({ date: today, data: { weight: 82 } });
  expect(
    snapshot.rows.find((row: { kind: string }) => row.kind === "checklist"),
  ).toMatchObject({
    date: today,
    data: { key: `recurring-${scheduleId}`, done: true, failed: false },
  });

  await editorContext.close();
});

test("an editor moves one of the owner's planned items for that day, and back", async ({
  page,
  context,
}) => {
  const ownerEmail = await createAccount();
  const editorEmail = await createAccount();
  await login(page, ownerEmail);
  const magnesiumId = crypto.randomUUID();
  const seeded = await page.request.post("/api/v1/commit", {
    headers: {
      origin: "http://localhost:4173",
      "idempotency-key": crypto.randomUUID(),
    },
    data: {
      operations: [
        ["Magnesium", "20:00", magnesiumId],
        ["Levadopa", "21:00", crypto.randomUUID()],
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
  await openFamilySharing(page);
  await page.getByText("+ Add someone to share with").click();
  await page.getByLabel("Add by email").fill(editorEmail);
  await page.getByLabel("Also let them add entries to your Timeline").check();
  await page.getByRole("button", { name: "Share with this person" }).click();
  await expect(page.getByText(editorEmail, { exact: true })).toBeVisible();

  const hash = createHash("sha256").update("plan-move").digest();
  const editorContext = await context.browser()!.newContext({
    extraHTTPHeaders: { "x-forwarded-for": `198.18.${hash[0]}.${hash[1]}` },
  });
  const editorPage = await editorContext.newPage();
  await login(editorPage, editorEmail);
  await openOwner(editorPage);
  await editorPage
    .getByRole("button", { name: "Plan for Today", exact: true })
    .click();
  const plan = editorPage.locator("#shared-plan-for-today");
  const magnesium = plan.getByText("Magnesium", { exact: true });

  await magnesium.click();
  await plan.getByRole("button", { name: "🕒 Move to later" }).click();
  await plan.getByLabel("Move to time").fill("22:00");
  await plan.getByRole("button", { name: "Move", exact: true }).click();
  await expect(plan.getByText("moved from 8:00 PM")).toBeVisible();
  await expect(plan.getByText("10:00 PM", { exact: true })).toBeVisible();
  const text = await plan.innerText();
  expect(text.indexOf("Levadopa")).toBeLessThan(text.indexOf("Magnesium"));

  // Upcoming on the shared Timeline now leads with Levadopa.
  await editorPage
    .getByRole("button", { name: "Dashboard", exact: true })
    .click();
  const upcoming = editorPage.locator("#upcoming-card");
  await expect(upcoming).toContainText("Levadopa");
  await expect(upcoming).not.toContainText("Magnesium");
  await editorPage
    .getByRole("button", { name: "Plan for Today", exact: true })
    .click();

  // Skipping and un-skipping keeps the move.
  await magnesium.click();
  await editorPage.getByText("Mark as Skipped", { exact: true }).click();
  await expect(plan.getByText("Skipped", { exact: true })).toBeVisible();
  await magnesium.click();
  await expect(plan.getByText("Skipped", { exact: true })).toHaveCount(0);
  await expect(plan.getByText("moved from 8:00 PM")).toBeVisible();

  const moved = await (await page.request.get("/api/v1/state")).json();
  expect(
    moved.rows
      .filter((row: { kind: string }) => row.kind === "checklist")
      .map((row: { data: unknown }) => row.data),
  ).toEqual([
    {
      key: `recurring-${magnesiumId}`,
      done: false,
      failed: false,
      movedTo: "22:00",
    },
  ]);

  // Back to its usual time removes the move altogether.
  await magnesium.click();
  await plan.getByRole("button", { name: "Back to 8:00 PM" }).click();
  await expect(plan.getByText("moved from 8:00 PM")).toHaveCount(0);
  const back = await (await page.request.get("/api/v1/state")).json();
  expect(
    back.rows.filter((row: { kind: string }) => row.kind === "checklist"),
  ).toEqual([]);
  expect(
    back.rows.find((row: { id: string }) => row.id === magnesiumId).data.time,
  ).toBe("20:00");

  await editorContext.close();
});

test("an editor schedules a meal for the owner and confirms it, logging a Food entry", async ({
  page,
  context,
}) => {
  const ownerEmail = await createAccount();
  const editorEmail = await createAccount();
  await login(page, ownerEmail);
  await openFamilySharing(page);
  await page.getByText("+ Add someone to share with").click();
  await page.getByLabel("Add by email").fill(editorEmail);
  await page.getByLabel("Also let them add entries to your Timeline").check();
  await page.getByRole("button", { name: "Share with this person" }).click();
  await expect(page.getByText(editorEmail, { exact: true })).toBeVisible();

  const hash = createHash("sha256").update("plan-meal").digest();
  const editorContext = await context.browser()!.newContext({
    extraHTTPHeaders: { "x-forwarded-for": `198.18.${hash[0]}.${hash[1]}` },
  });
  const editorPage = await editorContext.newPage();
  await login(editorPage, editorEmail);
  await openOwner(editorPage);
  await editorPage
    .getByRole("button", { name: "Plan for Today", exact: true })
    .click();
  await openSharedRecurring(editorPage, "Meals");
  const meals = editorPage.locator("#shared-schedule-food");
  await expect(meals.getByText("No recurring meals set up yet.")).toBeVisible();
  await meals.getByText("+ Add Recurring Meals").click();
  await meals.getByPlaceholder("e.g., Lunch").fill("Dinner");
  await meals.locator('input[type="time"]').fill("00:00");
  await editorPage
    .getByRole("button", { name: "Add Recurring Meals", exact: true })
    .click();
  await expect(meals.getByText("Daily at 12:00 AM")).toBeVisible();

  const plan = editorPage.locator("#shared-plan-for-today");
  await plan.getByText("Dinner", { exact: true }).click();
  await plan.getByRole("button", { name: "Confirm", exact: true }).click();
  await expect(plan.getByText("Dinner", { exact: true })).toHaveCSS(
    "text-decoration-line",
    "line-through",
  );

  const snapshot = await (await page.request.get("/api/v1/state")).json();
  const meal = snapshot.rows.find(
    (row: { kind: string }) => row.kind === "schedule",
  );
  expect(meal.category).toBe("food");
  expect(
    snapshot.rows.filter(
      (row: { kind: string; category: string }) =>
        row.kind === "entry" && row.category === "food",
    ),
  ).toEqual([
    expect.objectContaining({
      data: expect.objectContaining({ note: "Dinner" }),
    }),
  ]);
  expect(
    snapshot.rows
      .filter((row: { kind: string }) => row.kind === "checklist")
      .map((row: { data: unknown }) => row.data),
  ).toEqual([{ key: `recurring-meal-${meal.id}`, done: true, failed: false }]);

  // The owner sees the meal in their own Settings too.
  await page.reload();
  await openRecurring(page, "Meals");
  await expect(
    page.locator("#recurring-card").getByText("Dinner", { exact: true }),
  ).toBeVisible();

  await editorContext.close();
});

test("an editor snoozes the owner's item to tomorrow from the Upcoming card", async ({
  page,
  context,
}) => {
  const ownerEmail = await createAccount();
  const editorEmail = await createAccount();
  await login(page, ownerEmail);
  const teaId = crypto.randomUUID();
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const tomorrow = new Date(now.getTime() + 86_400_000)
    .toISOString()
    .slice(0, 10);
  const label = new Date(`${tomorrow}T00:00:00Z`).toLocaleDateString("en-US", {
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
            id: teaId,
            kind: "schedule",
            date: null,
            category: "food",
            revision: 0,
            data: { name: "Herbal tea", time: "00:00", frequency: "daily" },
          },
        },
      ],
    },
  });
  expect(seeded.status()).toBe(200);
  await page.reload();
  await openFamilySharing(page);
  await page.getByText("+ Add someone to share with").click();
  await page.getByLabel("Add by email").fill(editorEmail);
  await page.getByLabel("Also let them add entries to your Timeline").check();
  await page.getByRole("button", { name: "Share with this person" }).click();
  await expect(page.getByText(editorEmail, { exact: true })).toBeVisible();

  const hash = createHash("sha256").update("upcoming-snooze").digest();
  const editorContext = await context.browser()!.newContext({
    extraHTTPHeaders: { "x-forwarded-for": `198.18.${hash[0]}.${hash[1]}` },
  });
  const editorPage = await editorContext.newPage();
  await login(editorPage, editorEmail);
  await openOwner(editorPage);
  const upcoming = editorPage.locator("#upcoming-card");
  await upcoming.getByText("Herbal tea", { exact: true }).click();
  await upcoming.getByRole("button", { name: "🕒 Move to later" }).click();
  await upcoming.getByLabel("Move to date").fill(tomorrow);
  await upcoming.getByLabel("Move to time").fill("08:30");
  await upcoming.getByRole("button", { name: "Move", exact: true }).click();
  await expect(upcoming.getByText("Herbal tea", { exact: true })).toHaveCount(
    0,
  );

  const snapshot = await (await page.request.get("/api/v1/state")).json();
  expect(
    snapshot.rows.filter((row: { kind: string }) => row.kind === "checklist"),
  ).toEqual([
    expect.objectContaining({
      date: today,
      data: {
        key: `recurring-meal-${teaId}`,
        done: false,
        failed: false,
        movedTo: "08:30",
        movedToDate: tomorrow,
      },
    }),
  ]);

  // Today's Plan still lists it, saying where it went.
  await editorPage
    .getByRole("button", { name: "Plan for Today", exact: true })
    .click();
  await expect(
    editorPage
      .locator("#shared-plan-for-today")
      .getByText(`→ moved to ${label} · 8:30 AM`),
  ).toBeVisible();

  await editorContext.close();
});

test("an editor logs a journal entry with an until time on the owner's Timeline", async ({
  page,
  context,
}) => {
  const ownerEmail = await createAccount();
  const editorEmail = await createAccount();
  await login(page, ownerEmail);
  await openFamilySharing(page);
  await page.getByText("+ Add someone to share with").click();
  await page.getByLabel("Add by email").fill(editorEmail);
  await page.getByLabel("Also let them add entries to your Timeline").check();
  await page.getByRole("button", { name: "Share with this person" }).click();
  await expect(page.getByText(editorEmail, { exact: true })).toBeVisible();

  const hash = createHash("sha256").update("journal").digest();
  const editorContext = await context.browser()!.newContext({
    extraHTTPHeaders: { "x-forwarded-for": `198.18.${hash[0]}.${hash[1]}` },
  });
  const editorPage = await editorContext.newPage();
  await login(editorPage, editorEmail);
  await openOwner(editorPage);
  await openAddEntry(editorPage);
  await editorPage
    .locator("#add-entry-card")
    .getByRole("button", { name: /Journal/ })
    .click();
  await editorPage.getByLabel("What happened?").fill("Napped");
  await editorPage.locator("#add-journal-time").fill("16:00");
  await editorPage.getByLabel("Until (optional)").fill("17:00");
  await editorPage
    .getByRole("button", { name: "Log Journal Entry", exact: true })
    .click();
  await openTimeline(editorPage);
  const timeline = editorPage.locator("#day-timeline-card");
  await expect(timeline.getByText("Napped", { exact: true })).toBeVisible();
  await expect(timeline.getByText("4:00 PM – 5:00 PM")).toBeVisible();

  const snapshot = await (await page.request.get("/api/v1/state")).json();
  expect(
    snapshot.rows.find(
      (row: { category: string }) => row.category === "journal",
    ).data,
  ).toMatchObject({ text: "Napped", time: "16:00", until: "17:00" });

  await editorContext.close();
});

test("an editor keeps the owner's typical symptoms and picks one when logging", async ({
  page,
  context,
}) => {
  const ownerEmail = await createAccount();
  const editorEmail = await createAccount();
  await login(page, ownerEmail);
  await openFamilySharing(page);
  await page.getByText("+ Add someone to share with").click();
  await page.getByLabel("Add by email").fill(editorEmail);
  await page.getByLabel("Also let them add entries to your Timeline").check();
  await page.getByRole("button", { name: "Share with this person" }).click();
  await expect(page.getByText(editorEmail, { exact: true })).toBeVisible();

  const hash = createHash("sha256").update("typical").digest();
  const editorContext = await context.browser()!.newContext({
    extraHTTPHeaders: { "x-forwarded-for": `198.18.${hash[0]}.${hash[1]}` },
  });
  const editorPage = await editorContext.newPage();
  await login(editorPage, editorEmail);
  await openOwner(editorPage);
  await editorPage
    .getByRole("button", { name: "Plan for Today", exact: true })
    .click();
  const list = editorPage.locator("#shared-typical-symptoms");
  await list.getByLabel("New typical symptom").fill("Fatigue");
  await list.getByRole("button", { name: "Add", exact: true }).click();
  await expect(list.getByText("🤒 Fatigue")).toBeVisible();

  await editorPage
    .getByRole("button", { name: "Dashboard", exact: true })
    .click();
  await openAddEntry(editorPage);
  await editorPage
    .locator("#add-entry-card")
    .getByRole("button", { name: /Symptom/ })
    .click();
  await editorPage
    .getByRole("group", { name: "Typical symptoms" })
    .getByRole("button", { name: "Fatigue", exact: true })
    .click();
  await editorPage
    .getByRole("button", { name: "Log Symptom", exact: true })
    .click();
  await openTimeline(editorPage);
  await expect(
    editorPage.locator("#day-timeline-card").getByText(/Fatigue/),
  ).toBeVisible();

  const snapshot = await (await page.request.get("/api/v1/state")).json();
  expect(
    snapshot.rows.find((row: { kind: string }) => row.kind === "settings").data
      .typicalSymptoms,
  ).toEqual(["Fatigue"]);
  await editorContext.close();
});
