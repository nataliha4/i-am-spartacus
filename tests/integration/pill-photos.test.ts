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
  "pill-photos-tests-only-secret-at-least-32-characters";
const database = connect(url);
const { app } = createApp(database, { readScreenshot: undefined });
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
    { clientIP: `192.0.2.${170 + users.length}` },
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
    { clientIP: "192.0.2.180" },
  );
}
const schedule = (category: string, data: Record<string, unknown>): Row => ({
  id: crypto.randomUUID(),
  kind: "schedule",
  date: null,
  category,
  revision: 0,
  data,
});
const photoA = { image: "iVBORw0KGgoAAAANSUhEUg==", mediaType: "image/png" };
const photoB = { image: "/9j/4AAQSkZJRgABAQ==", mediaType: "image/jpeg" };
const pill = schedule("supplements", {
  name: "Osteo Bi-Flex",
  time: "09:00",
  frequency: "daily",
});
const otherPill = schedule("supplements", {
  name: "Vitamin D",
  time: "08:00",
  frequency: "daily",
});
const workout = schedule("gym", {
  name: "Walk",
  time: "18:00",
  frequency: "daily",
});
type Photo = { id: string; mediaType: string; image: string };
const photosOf = async (cookie: string, scheduleId: string) =>
  (
    (await (
      await request(`/pill-photos?scheduleId=${scheduleId}`, cookie)
    ).json()) as { photos: Photo[] }
  ).photos;
const countsOf = async (cookie: string) =>
  (
    (await (await request("/pill-photos", cookie)).json()) as {
      counts: Record<string, number>;
    }
  ).counts;

beforeAll(async () => {
  await migrateDatabase(url);
  ownerCookie = await account();
  strangerCookie = await account();
  const res = await request("/commit", ownerCookie, {
    operations: [pill, otherPill, workout].map((row) => ({
      action: "put",
      row,
    })),
  });
  expect(res.status).toBe(200);
});
afterAll(async () => {
  for (const id of users)
    await database.client`DELETE FROM auth_user WHERE id=${id}`;
  await database.client.end();
});

describe("photos kept with recurring pills", () => {
  test("photos are kept in order, once per request, and counted per pill", async () => {
    const key = crypto.randomUUID();
    const body = { scheduleId: pill.id, images: [photoA, photoB] };
    expect((await request("/pill-photos", ownerCookie, body, key)).status).toBe(
      200,
    );
    // A retried request doesn't add them twice.
    const again = await request("/pill-photos", ownerCookie, body, key);
    expect(await again.json()).toEqual({ saved: 0 });
    const photos = await photosOf(ownerCookie, pill.id);
    expect(
      photos.map(({ image, mediaType }) => ({ image, mediaType })),
    ).toEqual([photoA, photoB]);
    expect(await countsOf(ownerCookie)).toEqual({ [pill.id]: 2 });
  });

  test("only one's own pills can keep or show photos", async () => {
    const stranger = await request("/pill-photos", strangerCookie, {
      scheduleId: pill.id,
      images: [photoA],
    });
    expect(stranger.status).toBe(404);
    expect(await photosOf(strangerCookie, pill.id)).toEqual([]);
    expect(await countsOf(strangerCookie)).toEqual({});
    const removed = await request("/pill-photos/delete", strangerCookie, {
      id: (await photosOf(ownerCookie, pill.id))[0]!.id,
    });
    expect(removed.status).toBe(200);
    expect(await photosOf(ownerCookie, pill.id)).toHaveLength(2);
    // An activity isn't a pill.
    const activity = await request("/pill-photos", ownerCookie, {
      scheduleId: workout.id,
      images: [photoA],
    });
    expect(activity.status).toBe(404);
  });

  test("bad pictures and too many are refused", async () => {
    const notAnImage = await request("/pill-photos", ownerCookie, {
      scheduleId: otherPill.id,
      images: [{ image: "PHN2Zz4=", mediaType: "image/svg+xml" }],
    });
    expect(notAnImage.status).toBe(400);
    const tooMany = await request("/pill-photos", ownerCookie, {
      scheduleId: pill.id,
      images: [photoA, photoB, photoA, photoB],
    });
    expect(tooMany.status).toBe(422);
    expect(await photosOf(ownerCookie, pill.id)).toHaveLength(2);
  });

  test("a photo can be removed, and deleting the pill removes the rest", async () => {
    const [first, second] = await photosOf(ownerCookie, pill.id);
    const removed = await request("/pill-photos/delete", ownerCookie, {
      id: first!.id,
    });
    expect(removed.status).toBe(200);
    expect((await photosOf(ownerCookie, pill.id)).map((p) => p.id)).toEqual([
      second!.id,
    ]);
    const res = await request("/commit", ownerCookie, {
      operations: [
        { action: "delete", kind: "schedule", id: pill.id, revision: 1 },
      ],
    });
    expect(res.status).toBe(200);
    const [{ count }] = await database.client<{ count: number }[]>`
      SELECT count(*)::int AS count FROM tracking_schedule_photos WHERE schedule_id=${pill.id}`;
    expect(count).toBe(0);
  });
});
