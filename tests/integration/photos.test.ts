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
  "photos-tests-only-secret-at-least-32-characters";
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
    { clientIP: `192.0.2.${150 + users.length}` },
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
    { clientIP: "192.0.2.160" },
  );
}
const entry = (category: string, data: Record<string, unknown>): Row => ({
  id: crypto.randomUUID(),
  kind: "entry",
  date: "2026-12-26",
  category,
  revision: 0,
  data,
});
// Two tiny distinct "pictures"; the server keeps the bytes as they come.
const photoA = { image: "iVBORw0KGgoAAAANSUhEUg==", mediaType: "image/png" };
const photoB = { image: "/9j/4AAQSkZJRgABAQ==", mediaType: "image/jpeg" };
const breakfast = entry("food", { note: "Oatmeal", time: "08:00" });
const lunch = entry("food", { note: "Salad", time: "12:00" });
const headache = entry("symptoms", {
  symptom: "Headache",
  level: 2,
  time: "09:00",
});
const kneeVisit = entry("medical", {
  event: "Knee appointment",
  time: "10:30",
  notes: "PT 2-3 times a week",
});
const photosOf = async (cookie: string, entryId: string) =>
  (
    (await (await request(`/photos?entryId=${entryId}`, cookie)).json()) as {
      photos: { id: string; mediaType: string; image: string }[];
    }
  ).photos;

beforeAll(async () => {
  await migrateDatabase(url);
  ownerCookie = await account();
  strangerCookie = await account();
  const res = await request("/commit", ownerCookie, {
    operations: [breakfast, lunch, headache, kneeVisit].map((row) => ({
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

describe("photos kept with food entries", () => {
  test("a visit keeps its papers too, counted per visit", async () => {
    const res = await request("/photos", ownerCookie, {
      entryIds: [kneeVisit.id],
      images: [photoB],
    });
    expect(res.status).toBe(200);
    expect(
      (await photosOf(ownerCookie, kneeVisit.id)).map((p) => p.image),
    ).toEqual([photoB.image]);
    const counts = async (cookie: string) =>
      (
        (await (await request("/visit-photo-counts", cookie)).json()) as {
          counts: Record<string, number>;
        }
      ).counts;
    // Meals' photos aren't counted here, and others see no counts.
    expect(await counts(ownerCookie)).toEqual({ [kneeVisit.id]: 1 });
    expect(await counts(strangerCookie)).toEqual({});
  });
  test("photos read together go with every meal they became, once", async () => {
    const key = crypto.randomUUID();
    const body = {
      entryIds: [breakfast.id, lunch.id],
      images: [photoA, photoB],
    };
    const first = await request("/photos", ownerCookie, body, key);
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({ saved: 4 });
    // A retry with the same key keeps nothing twice.
    const retry = await request("/photos", ownerCookie, body, key);
    expect(await retry.json()).toEqual({ saved: 0 });
    for (const id of [breakfast.id, lunch.id])
      expect(
        (await photosOf(ownerCookie, id)).map(({ image, mediaType }) => ({
          image,
          mediaType,
        })),
      ).toEqual([photoA, photoB]);
  });
  test("only one's own food entries can keep or show photos", async () => {
    // Someone else sees nothing, and can't add to or remove from them.
    expect(await photosOf(strangerCookie, breakfast.id)).toEqual([]);
    expect(
      (
        await request("/photos", strangerCookie, {
          entryIds: [breakfast.id],
          images: [photoA],
        })
      ).status,
    ).toBe(404);
    const [kept] = await photosOf(ownerCookie, breakfast.id);
    await request("/photos/delete", strangerCookie, { id: kept!.id });
    expect(await photosOf(ownerCookie, breakfast.id)).toHaveLength(2);
    // Not a meal or a visit: refused.
    expect(
      (
        await request("/photos", ownerCookie, {
          entryIds: [headache.id],
          images: [photoA],
        })
      ).status,
    ).toBe(404);
  });
  test("bad pictures and too many are refused", async () => {
    for (const images of [
      [{ ...photoA, mediaType: "image/gif" }],
      [{ ...photoA, image: "<script>" }],
      Array(6).fill(photoA),
      [],
    ])
      expect(
        (
          await request("/photos", ownerCookie, {
            entryIds: [lunch.id],
            images,
          })
        ).status,
      ).toBe(400);
    // Up to ten per meal: lunch has two, so nine more is too many.
    const tooMany = await request("/photos", ownerCookie, {
      entryIds: [lunch.id],
      images: Array(5).fill(photoA),
    });
    expect(tooMany.status).toBe(200);
    const over = await request("/photos", ownerCookie, {
      entryIds: [lunch.id],
      images: Array(4).fill(photoA),
    });
    expect(over.status).toBe(422);
    expect(await photosOf(ownerCookie, lunch.id)).toHaveLength(7);
  });
  test("a photo can be removed, and deleting the meal removes the rest", async () => {
    const [first, second] = await photosOf(ownerCookie, breakfast.id);
    const removed = await request("/photos/delete", ownerCookie, {
      id: first!.id,
    });
    expect(removed.status).toBe(200);
    expect(
      (await photosOf(ownerCookie, breakfast.id)).map((p) => p.id),
    ).toEqual([second!.id]);
    const res = await request("/commit", ownerCookie, {
      operations: [
        { action: "delete", kind: "entry", id: breakfast.id, revision: 1 },
      ],
    });
    expect(res.status).toBe(200);
    const [{ count }] = await database.client<{ count: number }[]>`
      SELECT count(*)::int AS count FROM tracking_entry_photos WHERE entry_id=${breakfast.id}`;
    expect(count).toBe(0);
  });
});
