import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { connect } from "../../src/db/connection";
import { createOperatorAuth } from "../../src/server/operator-auth";
import { createApp } from "../../src/server/app";
import { migrateDatabase } from "../../scripts/migrate";
import type { Row } from "../../src/shared/model";

const url = process.env.TEST_DATABASE_URL;
if (!url || !new URL(url).pathname.endsWith("_test"))
  throw new Error(
    "Set TEST_DATABASE_URL to a disposable PostgreSQL database whose name ends in _test",
  );
process.env.NODE_ENV = "test";
process.env.BETTER_AUTH_URL = "http://localhost:5173";
process.env.BETTER_AUTH_SECRET =
  "visit-steps-tests-only-secret-at-least-32-characters";
const database = connect(url);
const reads: { images: { image: string }[]; visit: string }[] = [];
const { app } = createApp(database, {
  readScreenshot: undefined,
  readVisitPapers: async (request) => {
    reads.push(request);
    return ["Start physical therapy: 2–3 visits a week"];
  },
});
const operator = createOperatorAuth(database);
const users: string[] = [];
let ownerCookie = "",
  strangerCookie = "";

async function account() {
  const email = `${crypto.randomUUID()}@example.test`;
  const { user } = await operator.api.createUser({
    body: { email, name: "Test person", password: "test-password-12345" },
  });
  users.push(user.id);
  const result = await app.request(
    "/api/auth/sign-in/email",
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:5173",
      },
      body: JSON.stringify({ email, password: "test-password-12345" }),
    },
    { clientIP: `192.0.2.${190 + users.length}` },
  );
  expect(result.status).toBe(200);
  return result.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .join("; ");
}
async function request(
  path: string,
  cookie: string,
  body?: unknown,
  key = crypto.randomUUID(),
) {
  return app.request(
    `/api/v1${path}`,
    {
      method: body === undefined ? "GET" : "POST",
      headers: {
        cookie,
        origin: "http://localhost:5173",
        "content-type": "application/json",
        "idempotency-key": key,
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    },
    { clientIP: "192.0.2.200" },
  );
}
const entry = (category: string, data: Record<string, unknown>): Row => ({
  id: crypto.randomUUID(),
  kind: "entry",
  date: "2026-12-30",
  category,
  revision: 0,
  data,
});
const page1 = { image: "iVBORw0KGgoAAAANSUhEUg==", mediaType: "image/png" };
const page2 = { image: "/9j/4AAQSkZJRgABAQ==", mediaType: "image/jpeg" };
const knee = entry("medical", { event: "Knee appointment", time: "10:30" });
const bare = entry("medical", { event: "Blood test", time: "08:00" });
const lunch = entry("food", { note: "Salad", time: "12:00" });
const read = (cookie: string, entryId: string) =>
  request("/visits/next-steps", cookie, { entryId });

beforeAll(async () => {
  await migrateDatabase(url);
  ownerCookie = await account();
  strangerCookie = await account();
  const res = await request("/commit", ownerCookie, {
    operations: [knee, bare, lunch].map((row) => ({ action: "put", row })),
  });
  expect(res.status).toBe(200);
  for (const image of [page1, page2])
    expect(
      (
        await request("/photos", ownerCookie, {
          entryIds: [knee.id],
          images: [image],
        })
      ).status,
    ).toBe(200);
});
afterAll(async () => {
  for (const id of users)
    await database.client`DELETE FROM auth_user WHERE id=${id}`;
  await database.client.end();
});

describe("next steps read from a visit's photos", () => {
  test("all of the visit's kept photos are read together", async () => {
    const res = await read(ownerCookie, knee.id);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      steps: ["Start physical therapy: 2–3 visits a week"],
    });
    expect(reads.at(-1)!.visit).toBe("Knee appointment");
    expect(reads.at(-1)!.images.map(({ image }) => image)).toEqual([
      page1.image,
      page2.image,
    ]);
  });

  test("only one's own visits with photos are read", async () => {
    const before = reads.length;
    expect((await read(strangerCookie, knee.id)).status).toBe(404);
    expect((await read(ownerCookie, lunch.id)).status).toBe(404);
    const none = await read(ownerCookie, bare.id);
    expect(none.status).toBe(422);
    expect(reads.length).toBe(before);
  });

  test("the steps save with the visit, and too many are refused", async () => {
    const save = (nextSteps: string[], revision: number) =>
      request("/commit", ownerCookie, {
        operations: [
          {
            action: "put",
            row: {
              ...knee,
              revision,
              data: { ...knee.data, nextSteps, nextStepsEdited: true },
            },
          },
        ],
      });
    expect((await save(["Book a follow-up in 6 weeks"], 1)).status).toBe(200);
    const tooMany = Array.from({ length: 13 }, (_, i) => `Step ${i + 1}`);
    expect((await save(tooMany, 2)).status).toBe(400);
  });
});
