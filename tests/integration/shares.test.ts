import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { connect } from "../../src/db/connection";
import { createOperatorAuth } from "../../src/server/operator-auth";
import { createApp } from "../../src/server/app";
import { fakeScreenshotReader } from "../../src/server/screenshot";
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
  "shares-tests-only-secret-at-least-32-characters";
const database = connect(url);
const { app } = createApp(database, { readScreenshot: undefined });
// The same server with screenshot reading switched on, using canned readings.
const { app: readerApp } = createApp(database, {
  readScreenshot: fakeScreenshotReader,
});
const operator = createOperatorAuth(database);
const users: string[] = [];
let ownerEmail = "",
  ownerCookie = "",
  ownerId = "",
  viewerEmail = "",
  viewerCookie = "",
  viewerId = "",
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
    { clientIP: `192.0.2.${users.length}` },
  );
  expect(result.status).toBe(200);
  return {
    id: user.id,
    email,
    cookie: result.headers
      .getSetCookie()
      .map((cookie) => cookie.split(";")[0])
      .join("; "),
  };
}
async function request(
  path: string,
  cookie: string,
  body?: unknown,
  key = crypto.randomUUID(),
  server = app,
) {
  return server.request(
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
    { clientIP: "192.0.2.100" },
  );
}
function food(): Row {
  return {
    id: crypto.randomUUID(),
    kind: "entry",
    date: "2026-09-12",
    category: "food",
    revision: 0,
    data: { note: "Lunch", time: "12:00" },
  };
}
function recurringSupp(): Row {
  return {
    id: crypto.randomUUID(),
    kind: "schedule",
    date: null,
    category: "supplements",
    revision: 0,
    data: { name: "Vitamin D", time: "08:00", frequency: "daily" },
  };
}
function checklistEntry(suppId: string): Row {
  return {
    id: crypto.randomUUID(),
    kind: "checklist",
    date: "2026-09-12",
    category: null,
    revision: 0,
    data: { key: `recurring-${suppId}`, done: true, failed: false },
  };
}
beforeAll(async () => {
  await migrateDatabase(url);
  const owner = await account();
  ownerEmail = owner.email;
  ownerCookie = owner.cookie;
  ownerId = owner.id;
  const viewer = await account();
  viewerEmail = viewer.email;
  viewerCookie = viewer.cookie;
  viewerId = viewer.id;
  strangerCookie = (await account()).cookie;
  const supp = recurringSupp();
  expect(
    (
      await request("/commit", ownerCookie, {
        operations: [
          { action: "put", row: food() },
          { action: "put", row: supp },
          { action: "put", row: checklistEntry(supp.id) },
        ],
      })
    ).status,
  ).toBe(200);
});
afterAll(async () => {
  for (const id of users)
    await database.client`DELETE FROM auth_user WHERE id=${id}`;
  await database.client.end();
});
describe("family read-only sharing", () => {
  test("a stranger cannot read before being shared with, gets 403", async () => {
    const res = await request(`/shared/${ownerId}/state`, strangerCookie);
    expect(res.status).toBe(403);
  });
  test("adding a share by an unknown email is rejected", async () => {
    const res = await request("/shares", ownerCookie, {
      email: "nobody-here@example.test",
    });
    expect(res.status).toBe(404);
  });
  test("sharing with yourself is rejected", async () => {
    const res = await request("/shares", ownerCookie, { email: ownerEmail });
    expect(res.status).toBe(400);
  });
  test("owner adds viewer by email; both sides see the share listed", async () => {
    const addRes = await request("/shares", ownerCookie, {
      email: viewerEmail,
    });
    expect(addRes.status).toBe(200);
    const added = (await addRes.json()) as {
      sharedByMe: { userId: string; email: string }[];
    };
    expect(added.sharedByMe).toEqual([
      expect.objectContaining({ userId: viewerId, email: viewerEmail }),
    ]);
    const ownerList = (await (
      await request("/shares", ownerCookie)
    ).json()) as { sharedByMe: { userId: string }[] };
    expect(ownerList.sharedByMe.map((s) => s.userId)).toEqual([viewerId]);
    const viewerList = (await (
      await request("/shares", viewerCookie)
    ).json()) as { sharedWithMe: { userId: string; email: string }[] };
    expect(viewerList.sharedWithMe).toEqual([
      expect.objectContaining({ userId: ownerId, email: ownerEmail }),
    ]);
  });
  test("adding the same viewer again is a no-op, not a duplicate or error", async () => {
    const res = await request("/shares", ownerCookie, { email: viewerEmail });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { sharedByMe: unknown[] };
    expect(body.sharedByMe.length).toBe(1);
  });
  test("the viewer can now read the owner's entries, fasts, recurring schedules and checklists", async () => {
    const res = await request(`/shared/${ownerId}/state`, viewerCookie);
    expect(res.status).toBe(200);
    const { rows } = (await res.json()) as { rows: Row[] };
    expect(rows.some((r) => r.kind === "entry" && r.category === "food")).toBe(
      true,
    );
    expect(rows.some((r) => r.kind === "schedule")).toBe(true);
    expect(rows.some((r) => r.kind === "checklist")).toBe(true);
  });
  test("an unrelated account still gets 403 even though someone else has access", async () => {
    const res = await request(`/shared/${ownerId}/state`, strangerCookie);
    expect(res.status).toBe(403);
  });
  test("owner removes the viewer; access is revoked immediately", async () => {
    const removeRes = await request("/shares/remove", ownerCookie, {
      viewerUserId: viewerId,
    });
    expect(removeRes.status).toBe(200);
    const removed = (await removeRes.json()) as { sharedByMe: unknown[] };
    expect(removed.sharedByMe).toEqual([]);
    const res = await request(`/shared/${ownerId}/state`, viewerCookie);
    expect(res.status).toBe(403);
  });
  test("removing a share that no longer exists is a harmless no-op", async () => {
    const res = await request("/shares/remove", ownerCookie, {
      viewerUserId: viewerId,
    });
    expect(res.status).toBe(200);
  });
  test("the read-only state route requires authentication like any other", async () => {
    const res = await request(`/shared/${ownerId}/state`, "");
    expect(res.status).toBe(401);
  });
});
describe("editor-role sharing", () => {
  test("sharing with role editor is reflected on both sides", async () => {
    const addRes = await request("/shares", ownerCookie, {
      email: viewerEmail,
      role: "editor",
    });
    expect(addRes.status).toBe(200);
    const added = (await addRes.json()) as {
      sharedByMe: { userId: string; role: string }[];
    };
    expect(added.sharedByMe).toEqual([
      expect.objectContaining({ userId: viewerId, role: "editor" }),
    ]);
    const viewerList = (await (
      await request("/shares", viewerCookie)
    ).json()) as { sharedWithMe: { userId: string; role: string }[] };
    expect(viewerList.sharedWithMe).toEqual([
      expect.objectContaining({ userId: ownerId, role: "editor" }),
    ]);
  });
  test("a viewer-role share cannot write to the shared commit route", async () => {
    await request("/shares", ownerCookie, {
      email: viewerEmail,
      role: "viewer",
    });
    const res = await request(`/shared/${ownerId}/commit`, viewerCookie, {
      operations: [{ action: "put", row: food() }],
    });
    expect(res.status).toBe(403);
    // Restore editor role for the rest of this block.
    await request("/shares", ownerCookie, {
      email: viewerEmail,
      role: "editor",
    });
  });
  test("an editor can add an entry, attributed to them on the owner's own state", async () => {
    const entry = food();
    const res = await request(`/shared/${ownerId}/commit`, viewerCookie, {
      operations: [{ action: "put", row: entry }],
    });
    expect(res.status).toBe(200);
    const ownerState = (await (
      await request("/state", ownerCookie)
    ).json()) as { rows: Row[] };
    const added = ownerState.rows.find((r) => r.id === entry.id);
    expect(added?.createdByEmail).toBe(viewerEmail);
    // The owner's own entries are never attributed to themselves.
    const ownEntry = ownerState.rows.find(
      (r) => r.kind === "entry" && r.category === "food" && r.id !== entry.id,
    );
    expect(ownEntry?.createdByEmail).toBeFalsy();
    // The editor also sees their own attribution on the shared view.
    const sharedState = (await (
      await request(`/shared/${ownerId}/state`, viewerCookie)
    ).json()) as { rows: Row[] };
    expect(
      sharedState.rows.find((r) => r.id === entry.id)?.createdByEmail,
    ).toBe(viewerEmail);
  });
  test("an editor can edit and delete the entry they added", async () => {
    const entry = food();
    await request(`/shared/${ownerId}/commit`, viewerCookie, {
      operations: [{ action: "put", row: entry }],
    });
    const edited = {
      ...entry,
      revision: 1,
      data: { ...entry.data, note: "Lunch, edited" },
    };
    const editRes = await request(`/shared/${ownerId}/commit`, viewerCookie, {
      operations: [{ action: "put", row: edited }],
    });
    expect(editRes.status).toBe(200);
    const deleteRes = await request(`/shared/${ownerId}/commit`, viewerCookie, {
      operations: [
        { action: "delete", kind: "entry", id: entry.id, revision: 2 },
      ],
    });
    expect(deleteRes.status).toBe(200);
    const ownerState = (await (
      await request("/state", ownerCookie)
    ).json()) as { rows: Row[] };
    expect(ownerState.rows.some((r) => r.id === entry.id)).toBe(false);
  });
  test("the shared commit route rejects anything other than entries or schedules", async () => {
    const res = await request(`/shared/${ownerId}/commit`, viewerCookie, {
      operations: [
        {
          action: "put",
          row: {
            id: crypto.randomUUID(),
            kind: "fast",
            date: null,
            category: null,
            revision: 0,
            data: {
              startTimestampMs: Date.now(),
              endTimestampMs: null,
              timezone: "UTC",
            },
          },
        },
      ],
    });
    expect(res.status).toBe(400);
  });
  test("an editor can write checklist state (mark an upcoming item done or skipped)", async () => {
    const supp = recurringSupp();
    expect(
      (
        await request("/commit", ownerCookie, {
          operations: [{ action: "put", row: supp }],
        })
      ).status,
    ).toBe(200);
    const checklistRow = checklistEntry(supp.id);
    const res = await request(`/shared/${ownerId}/commit`, viewerCookie, {
      operations: [{ action: "put", row: checklistRow }],
    });
    expect(res.status).toBe(200);
    const { rows: ownerRows } = (await (
      await request("/state", ownerCookie)
    ).json()) as { rows: Row[] };
    expect(ownerRows.find((r) => r.id === checklistRow.id)?.data).toMatchObject(
      { key: `recurring-${supp.id}`, done: true, failed: false },
    );
  });
  test("an editor can add, edit and delete a recurring schedule for the owner", async () => {
    const schedule = recurringSupp();
    const addRes = await request(`/shared/${ownerId}/commit`, viewerCookie, {
      operations: [{ action: "put", row: schedule }],
    });
    expect(addRes.status).toBe(200);
    const ownerState = (await (
      await request("/state", ownerCookie)
    ).json()) as { rows: Row[] };
    expect(ownerState.rows.some((r) => r.id === schedule.id)).toBe(true);
    const edited = {
      ...schedule,
      revision: 1,
      data: { ...schedule.data, name: "Vitamin D, edited" },
    };
    const editRes = await request(`/shared/${ownerId}/commit`, viewerCookie, {
      operations: [{ action: "put", row: edited }],
    });
    expect(editRes.status).toBe(200);
    const deleteRes = await request(`/shared/${ownerId}/commit`, viewerCookie, {
      operations: [
        { action: "delete", kind: "schedule", id: schedule.id, revision: 2 },
      ],
    });
    expect(deleteRes.status).toBe(200);
    const finalState = (await (
      await request("/state", ownerCookie)
    ).json()) as { rows: Row[] };
    expect(finalState.rows.some((r) => r.id === schedule.id)).toBe(false);
  });
  test("an editor can set the owner's typical symptoms, and nothing else of their settings", async () => {
    const settingsOf = async () =>
      (
        (await (await request("/state", ownerCookie)).json()) as {
          rows: Row[];
        }
      ).rows.find((row) => row.kind === "settings");
    const before = await settingsOf();
    const res = await request(
      `/shared/${ownerId}/typical-symptoms`,
      viewerCookie,
      { symptoms: ["Fatigue", "Dizziness"] },
    );
    expect(res.status).toBe(200);
    const after = await settingsOf();
    expect(after?.data.typicalSymptoms).toEqual(["Fatigue", "Dizziness"]);
    // Every other setting is exactly as it was.
    const { typicalSymptoms: _ignored, ...rest } = after!.data;
    const { typicalSymptoms: _before, ...restBefore } = before?.data ?? {};
    if (before) expect(rest).toEqual(restBefore);
    // Duplicates, extra fields and too-long lists are refused.
    for (const body of [
      { symptoms: ["Fatigue", "fatigue"] },
      { symptoms: ["Fatigue"], timezone: "UTC" },
      { symptoms: Array.from({ length: 21 }, (_, i) => `S${i}`) },
    ])
      expect(
        (
          await request(
            `/shared/${ownerId}/typical-symptoms`,
            viewerCookie,
            body,
          )
        ).status,
      ).toBe(400);
  });
  test("an editor can set the owner's Home cards through the shared commit, and no other setting", async () => {
    // Read straight from the database: the owner's /state reads are
    // budgeted per minute, and this file already spends most of them.
    const settingsOf = async () => {
      const [row] = await database.client<
        { id: string; revision: number; data: Record<string, unknown> }[]
      >`SELECT id, revision, data FROM tracking_settings WHERE user_id=${ownerId}`;
      return row
        ? ({
            id: row.id,
            kind: "settings",
            date: null,
            category: null,
            revision: Number(row.revision),
            data: row.data,
          } as unknown as Row)
        : undefined;
    };
    const before = await settingsOf();
    const homeCards = {
      order: ["weight", "fasting", "today", "upcoming", "vitals", "sleep"],
      hidden: ["fasting"],
    };
    // The editor tries to slip in other changes alongside the Home cards,
    // with a made-up row id: only the Home cards land, on the owner's row.
    const res = await request(`/shared/${ownerId}/commit`, viewerCookie, {
      operations: [
        {
          action: "put",
          row: {
            id: crypto.randomUUID(),
            kind: "settings",
            date: null,
            category: null,
            revision: before?.revision ?? 0,
            data: {
              ...(before?.data ?? {}),
              fastingGoalHours: 99,
              timezone: "Pacific/Auckland",
              homeCards,
            },
          },
        },
      ],
    });
    expect(res.status).toBe(200);
    const after = await settingsOf();
    expect(after?.data.homeCards).toEqual(homeCards);
    if (before) {
      expect(after!.id).toBe(before.id);
      const { homeCards: _new, ...rest } = after!.data;
      const { homeCards: _old, ...restBefore } = before.data;
      expect(rest).toEqual(restBefore);
    }
    // An unknown card, or a repeated one, is refused, and so is deleting
    // the owner's settings.
    for (const cards of [
      { order: ["fasting", "steps"], hidden: [] },
      { order: ["fasting", "fasting"], hidden: [] },
    ])
      expect(
        (
          await request(`/shared/${ownerId}/commit`, viewerCookie, {
            operations: [
              {
                action: "put",
                row: { ...after!, data: { ...after!.data, homeCards: cards } },
              },
            ],
          })
        ).status,
      ).toBe(400);
    expect(
      (
        await request(`/shared/${ownerId}/commit`, viewerCookie, {
          operations: [
            {
              action: "delete",
              kind: "settings",
              id: after!.id,
              revision: after!.revision,
            },
          ],
        })
      ).status,
    ).toBe(400);
    expect((await settingsOf())?.data.homeCards).toEqual(homeCards);
  });
  test("demoting back to viewer revokes write access", async () => {
    await request("/shares", ownerCookie, {
      email: viewerEmail,
      role: "viewer",
    });
    const res = await request(`/shared/${ownerId}/commit`, viewerCookie, {
      operations: [{ action: "put", row: food() }],
    });
    expect(res.status).toBe(403);
    // Still readable as a plain viewer.
    expect(
      (await request(`/shared/${ownerId}/state`, viewerCookie)).status,
    ).toBe(200);
    // A viewer can't change the typical symptoms either.
    expect(
      (
        await request(`/shared/${ownerId}/typical-symptoms`, viewerCookie, {
          symptoms: ["Anything"],
        })
      ).status,
    ).toBe(403);
  });
});

describe("reading a screenshot for a shared Timeline", () => {
  const screenshot = {
    image: "iVBORw0KGgoAAAANSUhEUg==",
    mediaType: "image/png",
    today: "2026-12-18",
    viewedDate: "2026-12-17",
  };
  const read = (cookie: string, body: unknown = screenshot) =>
    request(
      `/shared/${ownerId}/screenshot`,
      cookie,
      body,
      crypto.randomUUID(),
      readerApp,
    );
  test("the app is told whether screenshot reading is switched on", async () => {
    expect(await (await request("/features", viewerCookie)).json()).toEqual({
      screenshotImport: false,
      visitReading: false,
    });
    expect(
      await (
        await request(
          "/features",
          viewerCookie,
          undefined,
          undefined,
          readerApp,
        )
      ).json(),
    ).toEqual({ screenshotImport: true, visitReading: false });
    const off = await request(
      `/shared/${ownerId}/screenshot`,
      viewerCookie,
      screenshot,
    );
    expect(off.status).toBe(503);
  });
  test("only an editor of that Timeline can have a screenshot read", async () => {
    // The previous block left the viewer view-only.
    expect((await read(viewerCookie)).status).toBe(403);
    expect((await read(strangerCookie)).status).toBe(403);
    await request("/shares", ownerCookie, {
      email: viewerEmail,
      role: "editor",
    });
    const res = await read(viewerCookie);
    expect(res.status).toBe(200);
    const { readings } = (await res.json()) as {
      readings: { category: string; date: string | null }[];
    };
    expect(readings.map((reading) => reading.category)).toEqual([
      "vitals",
      "sleep",
      "supplements",
      "weight",
    ]);
    // Reading saves nothing on the owner's Timeline.
    const state = (await (await request("/state", ownerCookie)).json()) as {
      rows: Row[];
    };
    expect(
      state.rows.some(
        (row) => row.kind === "entry" && row.category === "vitals",
      ),
    ).toBe(false);
  });
  test("one's own photo is read for food only, and nothing is saved", async () => {
    const res = await request(
      "/screenshot",
      ownerCookie,
      {
        images: [{ image: screenshot.image, mediaType: "image/png" }],
        today: screenshot.today,
        viewedDate: screenshot.today,
      },
      crypto.randomUUID(),
      readerApp,
    );
    expect(res.status).toBe(200);
    const { readings } = (await res.json()) as {
      readings: { category: string; data: Record<string, unknown> }[];
    };
    expect(readings).toEqual([
      expect.objectContaining({
        category: "food",
        data: expect.objectContaining({
          note: "Grilled salmon, rice, broccoli",
        }),
      }),
    ]);
    // Without a reader on the server, the route says so.
    expect(
      (
        await request("/screenshot", ownerCookie, {
          images: [{ image: screenshot.image, mediaType: "image/png" }],
          today: screenshot.today,
          viewedDate: screenshot.today,
        })
      ).status,
    ).toBe(503);
  });
  test("one's own 📸 picture can be read for any kind of entry", async () => {
    const res = await request(
      "/screenshot",
      ownerCookie,
      {
        images: [{ image: screenshot.image, mediaType: "image/png" }],
        today: screenshot.today,
        viewedDate: screenshot.today,
        all: true,
      },
      crypto.randomUUID(),
      readerApp,
    );
    expect(res.status).toBe(200);
    const { readings } = (await res.json()) as {
      readings: { category: string }[];
    };
    expect(readings.some((r) => r.category === "vitals")).toBe(true);
    // "all" can only be switched on, never sent as anything else.
    expect(
      (
        await request(
          "/screenshot",
          ownerCookie,
          {
            images: [{ image: screenshot.image, mediaType: "image/png" }],
            today: screenshot.today,
            viewedDate: screenshot.today,
            all: "yes",
          },
          crypto.randomUUID(),
          readerApp,
        )
      ).status,
    ).toBe(400);
  });
  test("the reader gets the note and the owner's timezone", async () => {
    const seen: { note?: string; timezone?: string; foodOnly?: boolean }[] = [];
    const { app: recordingApp } = createApp(database, {
      readScreenshot: async ({ note, timezone, foodOnly }) => {
        seen.push({ note, timezone, foodOnly });
        return [];
      },
    });
    const ownerTimezone = (
      (await (await request("/state", ownerCookie)).json()) as {
        rows: Row[];
      }
    ).rows.find((row) => row.kind === "settings")?.data.timezone;
    expect(typeof ownerTimezone).toBe("string");
    const shared = await request(
      `/shared/${ownerId}/screenshot`,
      viewerCookie,
      { ...screenshot, note: "They're in Florida time right now" },
      crypto.randomUUID(),
      recordingApp,
    );
    expect(shared.status).toBe(200);
    const own = await request(
      "/screenshot",
      ownerCookie,
      { ...screenshot, note: " " },
      crypto.randomUUID(),
      recordingApp,
    );
    expect(own.status).toBe(200);
    expect(seen).toEqual([
      {
        note: "They're in Florida time right now",
        timezone: ownerTimezone as string,
        foodOnly: undefined,
      },
      { note: undefined, timezone: ownerTimezone as string, foodOnly: true },
    ]);
  });
  test("one's own photo reads get the standing photo notes from Settings, a shared read doesn't", async () => {
    const seen: (string | undefined)[] = [];
    const { app: recordingApp } = createApp(database, {
      readScreenshot: async ({ photoNotes }) => {
        seen.push(photoNotes);
        return [];
      },
    });
    // Set straight in the database: /state reads are budgeted per minute.
    const saveNotes = async (photoNotes?: string) => {
      await (photoNotes
        ? database.client`
            UPDATE tracking_settings
            SET data = data || jsonb_build_object('photoNotes', ${photoNotes}::text)
            WHERE user_id=${ownerId}`
        : database.client`
            UPDATE tracking_settings SET data = data - 'photoNotes'
            WHERE user_id=${ownerId}`);
    };
    const own = () =>
      request(
        "/screenshot",
        ownerCookie,
        screenshot,
        crypto.randomUUID(),
        recordingApp,
      );
    const before = await own();
    expect(await before.json()).toEqual({
      readings: [],
      usedPhotoNotes: false,
    });
    await saveNotes("Latte art means my oat milk cappuccino.");
    const after = await own();
    expect(await after.json()).toEqual({ readings: [], usedPhotoNotes: true });
    const shared = await request(
      `/shared/${ownerId}/screenshot`,
      viewerCookie,
      screenshot,
      crypto.randomUUID(),
      recordingApp,
    );
    expect(shared.status).toBe(200);
    expect(seen).toEqual([
      undefined,
      "Latte art means my oat milk cappuccino.",
      undefined,
    ]);
    await saveNotes();
  });
  test("a malformed request is rejected before anything is read", async () => {
    expect(
      (await read(viewerCookie, { ...screenshot, mediaType: "image/tiff" }))
        .status,
    ).toBe(400);
    expect(
      (await read(viewerCookie, { ...screenshot, image: "<script>" })).status,
    ).toBe(400);
  });
});
