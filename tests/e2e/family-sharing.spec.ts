import { test, expect, type Page } from "@playwright/test";
import { createHash } from "node:crypto";
import { connect } from "../../src/db/connection";
import { createOperatorAuth } from "../../src/server/operator-auth";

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
  await page.getByRole("button", { name: "Day Timeline", exact: true }).click();
  await page.getByRole("button", { name: /Food/ }).click();
  await page
    .getByPlaceholder("e.g., Grilled chicken, rice, and broccoli")
    .fill("Oatmeal with berries");
  await page.getByRole("button", { name: "Log Food" }).click();
  await expect(
    page.locator("#day-timeline-card").getByText("Oatmeal with berries"),
  ).toBeVisible();

  await page
    .getByRole("button", { name: "Family Sharing", exact: true })
    .click();
  await page.getByLabel("Add by email").fill(viewerEmail);
  await page.getByRole("button", { name: "Share with this person" }).click();
  await expect(page.getByText(viewerEmail, { exact: true })).toBeVisible();

  // Viewer, in a separate browser context, sees the owner listed and can
  // open a read-only Timeline, but cannot edit anything there.
  const viewerContext = await context.browser()!.newContext({
    extraHTTPHeaders: {
      "x-forwarded-for": `198.18.${createHash("sha256").update("viewer").digest()[0]}.${createHash("sha256").update("viewer").digest()[1]}`,
    },
  });
  const viewerPage = await viewerContext.newPage();
  await login(viewerPage, viewerEmail);
  await viewerPage
    .getByRole("button", { name: "Family Sharing", exact: true })
    .click();
  await expect(viewerPage.getByText("Shared with you")).toBeVisible();
  await viewerPage.getByText(ownerEmail, { exact: true }).click();
  await expect(viewerPage.getByText("Oatmeal with berries")).toBeVisible();
  // Read-only: no edit/delete affordances, no Add Entry card here.
  await expect(viewerPage.getByRole("button", { name: "Delete" })).toHaveCount(
    0,
  );
  await expect(
    viewerPage.getByRole("button", { name: "Log Food" }),
  ).toHaveCount(0);

  await viewerPage.getByRole("button", { name: "‹ Back to Family" }).click();

  // Owner revokes access; the viewer can no longer see it.
  await page.getByRole("button", { name: "Remove" }).click();
  await expect(page.getByText(viewerEmail, { exact: true })).toHaveCount(0);
  await viewerPage.reload();
  await viewerPage
    .getByRole("button", { name: "Family Sharing", exact: true })
    .click();
  await expect(
    viewerPage.getByText("No one has shared their Timeline with you yet."),
  ).toBeVisible();

  await viewerContext.close();
});

test("sharing rejects an unregistered email with a clear error", async ({
  page,
}) => {
  await login(page, await createAccount());
  await page
    .getByRole("button", { name: "Family Sharing", exact: true })
    .click();
  await page.getByLabel("Add by email").fill("nobody-like-this@example.test");
  await page.getByRole("button", { name: "Share with this person" }).click();
  await expect(
    page.getByText("No account found with that email address"),
  ).toBeVisible();
});
