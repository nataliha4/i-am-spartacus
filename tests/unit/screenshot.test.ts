import { expect, test } from "bun:test";
import { validateRow } from "../../src/shared/model";
import {
  fakeScreenshotReader,
  foodInstructions,
  noteText,
  photoNotesText,
  screenshotReaderFromEnv,
  screenshotRequestSchema,
  toReadings,
  type ModelOutput,
} from "../../src/server/screenshot";
import {
  addOperations,
  isAlreadyLogged,
  namesMatch,
  planOptions,
  refreshItem,
  reviewItems,
  takenPlanSlots,
} from "../../src/client/tracker/screenshotReview";

const blank = {
  date: null,
  time: null,
  until: null,
  timeFrom: "none" as const,
  text: null,
  level: null,
  weight: null,
  weightUnit: null,
  systolic: null,
  diastolic: null,
  pulse: null,
  totalSleepMinutes: null,
  deepSleepMinutes: null,
  remSleepMinutes: null,
  notes: null,
};
const reading = (fields: Partial<ModelOutput["readings"][number]>) => ({
  ...blank,
  category: "vitals" as const,
  ...fields,
});

test("readings become entry data shaped like the Add Entry form's", () => {
  const readings = toReadings({
    readings: [
      reading({
        category: "vitals",
        date: "2026-12-18",
        time: "7:30",
        timeFrom: "reading",
        systolic: 134,
        diastolic: 81,
        pulse: 74,
        notes: "left arm",
      }),
      reading({
        category: "sleep",
        totalSleepMinutes: 450,
        deepSleepMinutes: 30,
        remSleepMinutes: 108,
      }),
      reading({ category: "weight", weight: 181.7, weightUnit: "lb" }),
      reading({ category: "supplements", text: " Levadopa ", time: "08:00" }),
      reading({ category: "symptoms", text: "Dizzy", level: 9 }),
    ],
  });
  expect(readings).toEqual([
    {
      category: "vitals",
      date: "2026-12-18",
      time: "07:30",
      timeFrom: "reading",
      data: {
        time: "07:30",
        systolic: 134,
        diastolic: 81,
        pulse: 74,
        notes: "left arm",
      },
    },
    {
      category: "sleep",
      date: null,
      time: "",
      timeFrom: "none",
      data: { time: "", totalHours: 7.5, deepHours: 0.5, remHours: 1.8 },
    },
    {
      category: "weight",
      date: null,
      time: "",
      timeFrom: "none",
      data: { time: "", weight: 82.42 },
    },
    {
      category: "supplements",
      date: null,
      time: "08:00",
      timeFrom: "none",
      data: { time: "08:00", name: "Levadopa" },
    },
    {
      category: "symptoms",
      date: null,
      time: "",
      timeFrom: "none",
      // An out-of-range severity falls back to the form's default.
      data: { time: "", symptom: "Dizzy", level: 3 },
    },
  ]);
});

test("missing or implausible values drop a reading instead of guessing", () => {
  expect(
    toReadings({
      readings: [
        reading({ category: "vitals", systolic: 134 }),
        reading({ category: "vitals", systolic: 900, diastolic: 80 }),
        reading({ category: "weight", weight: 2 }),
        reading({ category: "sleep", totalSleepMinutes: 0 }),
        reading({ category: "food", text: "   " }),
        reading({
          category: "vitals",
          systolic: 120,
          diastolic: 80,
          date: "18/12",
          time: "25:00",
        }),
      ],
    }),
  ).toEqual([
    {
      category: "vitals",
      date: null,
      time: "",
      timeFrom: "none",
      data: { time: "", systolic: 120, diastolic: 80 },
    },
  ]);
});

test("the request schema bounds the image and requires real dates", () => {
  const ok = {
    image: "iVBORw0KGgoAAAANSUhEUg==",
    mediaType: "image/jpeg",
    today: "2026-12-18",
    viewedDate: "2026-12-17",
  };
  expect(screenshotRequestSchema.safeParse(ok).success).toBe(true);
  expect(
    screenshotRequestSchema.safeParse({ ...ok, mediaType: "image/tiff" })
      .success,
  ).toBe(false);
  expect(
    screenshotRequestSchema.safeParse({ ...ok, image: "not base64!" }).success,
  ).toBe(false);
  expect(
    screenshotRequestSchema.safeParse({ ...ok, viewedDate: "Dec 17" }).success,
  ).toBe(false);
  expect(screenshotRequestSchema.safeParse({ ...ok, extra: 1 }).success).toBe(
    false,
  );
});

test("several screenshots can be read together, up to five", () => {
  const picture = {
    image: "iVBORw0KGgoAAAANSUhEUg==",
    mediaType: "image/jpeg" as const,
  };
  const dates = { today: "2026-12-22", viewedDate: "2026-12-22" };
  const three = screenshotRequestSchema.safeParse({
    images: [picture, picture, picture],
    ...dates,
  });
  expect(three.success).toBe(true);
  // A single legacy `image` becomes a one-item list.
  expect(
    screenshotRequestSchema.parse({ ...picture, ...dates }).images,
  ).toEqual([picture]);
  expect(
    screenshotRequestSchema.safeParse({ images: [], ...dates }).success,
  ).toBe(false);
  expect(
    screenshotRequestSchema.safeParse({
      images: Array(6).fill(picture),
      ...dates,
    }).success,
  ).toBe(false);
  // Together they must stay under the request size limit.
  const big = {
    image: "A".repeat(1_800_000),
    mediaType: "image/jpeg" as const,
  };
  expect(
    screenshotRequestSchema.safeParse({ images: [big, big], ...dates }).success,
  ).toBe(false);
});

test("a short note can go with the screenshots; blank means none", () => {
  const ok = {
    images: [{ image: "iVBORw0KGgoAAAANSUhEUg==", mediaType: "image/png" }],
    today: "2026-12-25",
    viewedDate: "2026-12-25",
  };
  expect(
    screenshotRequestSchema.parse({
      ...ok,
      note: "  They're in Florida time right now ",
    }).note,
  ).toBe("They're in Florida time right now");
  expect(screenshotRequestSchema.parse({ ...ok, note: "   " }).note).toBe(
    undefined,
  );
  expect(screenshotRequestSchema.parse(ok).note).toBe(undefined);
  expect(
    screenshotRequestSchema.safeParse({ ...ok, note: "x".repeat(201) }).success,
  ).toBe(false);
  // The note only guides the reading.
  expect(noteText("Half portion")).toContain("can't change what to return");
  expect(noteText(undefined)).toBe("");
});

test("standing photo notes only guide naming, and a one-off note wins", () => {
  const text = photoNotesText("Latte art means my oat milk cappuccino.");
  expect(text).toContain("Latte art means my oat milk cappuccino.");
  expect(text).toContain("can't change what to return");
  expect(text).toContain("note for these photos below wins");
  expect(photoNotesText(undefined)).toBe("");
});

test("photo notes in Settings are optional and at most 1000 characters", () => {
  const settings = {
    targetWeight: "",
    fastingGoalHours: 16,
    fastingStartTime: "20:00",
    timezone: "America/New_York",
  };
  const parse = (photoNotes?: unknown) =>
    validateRow({
      id: crypto.randomUUID(),
      kind: "settings",
      date: null,
      category: null,
      revision: 0,
      data: {
        ...settings,
        ...(photoNotes === undefined ? {} : { photoNotes }),
      },
    });
  expect(() => parse()).not.toThrow();
  expect(() => parse("Oat milk cappuccino.")).not.toThrow();
  expect(() => parse("x".repeat(1001))).toThrow();
  expect(() => parse(42)).toThrow();
});

test("the real reader needs a key; the canned one only runs in tests", async () => {
  expect(screenshotReaderFromEnv({})).toBeUndefined();
  expect(
    screenshotReaderFromEnv({
      NODE_ENV: "production",
      SCREENSHOT_IMPORT_FAKE: "true",
    }),
  ).toBeUndefined();
  expect(
    screenshotReaderFromEnv({
      NODE_ENV: "test",
      SCREENSHOT_IMPORT_FAKE: "true",
    }),
  ).toBe(fakeScreenshotReader);
  expect(typeof screenshotReaderFromEnv({ ANTHROPIC_API_KEY: "sk-test" })).toBe(
    "function",
  );
});

const state = {
  entries: {
    "2026-12-18": {
      vitals: [{ id: "v1", systolic: 128, diastolic: 79, time: "21:15" }],
      dueDismissed: ["recurring-night1"],
    },
  },
  recurringSupps: {
    night1: {
      id: "night1",
      name: "Levadopa NIGHT #1",
      time: "02:00",
      frequency: "daily",
    },
    day3: {
      id: "day3",
      name: "Levadopa DAY #3",
      time: "13:00",
      frequency: "daily",
    },
    morning: {
      id: "morning",
      name: "Levadopa DAY #1",
      time: "07:00",
      frequency: "daily",
    },
    vitd: { id: "vitd", name: "Vitamin D", time: "09:00", frequency: "daily" },
  },
  recurringGym: {
    walk: { id: "walk", name: "Light walk", time: "10:00", frequency: "daily" },
  },
};

test("pill and activity names match planned items by their leading words", () => {
  expect(namesMatch("Levadopa DAY #3", "levadopa")).toBe(true);
  expect(namesMatch("Vitamin D", "vitamin d3")).toBe(true);
  expect(namesMatch("Magnesium", "Melatonin")).toBe(false);
  expect(namesMatch("Vitamin D", "")).toBe(false);
});

test("a dose ticks off the nearest matching planned pill not yet done", () => {
  const options = planOptions(
    state,
    "supplements",
    { name: "levadopa", time: "08:00" },
    "2026-12-18",
  );
  // NIGHT #1 is already ticked that day, so it isn't offered.
  expect(options.map((option) => option.key)).toEqual([
    "recurring-morning",
    "recurring-day3",
  ]);
  expect(
    planOptions(
      state,
      "gym",
      { activity: "light walk", time: "" },
      "2026-12-18",
    ).map((option) => option.key),
  ).toEqual(["recurring-gym-walk"]);
  expect(planOptions(state, "vitals", { time: "08:00" }, "2026-12-18")).toEqual(
    [],
  );
});

test("a reading already logged that day starts unticked", () => {
  expect(
    isAlreadyLogged(
      state,
      "vitals",
      { systolic: 128, diastolic: 79, time: "" },
      "2026-12-18",
    ),
  ).toBe(true);
  expect(
    isAlreadyLogged(
      state,
      "vitals",
      { systolic: 134, diastolic: 81, time: "07:30" },
      "2026-12-18",
    ),
  ).toBe(false);

  const items = reviewItems(
    [
      {
        category: "vitals",
        date: "2026-12-18",
        time: "21:15",
        timeFrom: "reading",
        data: { time: "21:15", systolic: 128, diastolic: 79 },
      },
      {
        category: "supplements",
        date: null,
        time: "08:00",
        timeFrom: "reading",
        data: { time: "08:00", name: "Levadopa" },
      },
    ],
    state,
    "2026-12-18",
  );
  expect(
    items.map((item: { checked: boolean; duplicate: boolean }) => [
      item.checked,
      item.duplicate,
    ]),
  ).toEqual([
    [false, true],
    [true, false],
  ]);
  // No date in the screenshot: the viewed day.
  expect(items[1]).toMatchObject({
    date: "2026-12-18",
    dateFromScreenshot: false,
    planKey: "recurring-morning",
  });

  let n = 0;
  const operations = addOperations(
    items,
    () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}` as const,
  );
  expect(operations).toEqual([
    {
      action: "put",
      row: {
        id: "00000000-0000-4000-8000-000000000001",
        kind: "entry",
        date: "2026-12-18",
        category: "supplements",
        revision: 0,
        data: { time: "08:00", name: "Levadopa" },
      },
    },
    {
      action: "put",
      row: {
        id: "00000000-0000-4000-8000-000000000002",
        kind: "checklist",
        date: "2026-12-18",
        category: null,
        revision: 0,
        data: { key: "recurring-morning", done: true, failed: false },
      },
    },
  ]);
});

test("two readings never tick off the same planned item", () => {
  const dose = (name: string, time: string) => ({
    category: "supplements",
    date: null,
    timeFrom: "reading",
    data: { time, name },
  });
  const items = reviewItems(
    [
      dose("Vitamin D", "08:55"),
      dose("Vitamin D", "09:10"),
      dose("Levadopa", "07:05"),
      dose("Levadopa", "07:10"),
    ],
    state,
    "2026-12-18",
  );
  // Vitamin D is planned once: the second dose ticks nothing off. Levadopa
  // is planned again at 1 PM, so the second dose takes that one.
  expect(items.map((item: { planKey: string | null }) => item.planKey)).toEqual(
    ["recurring-vitd", null, "recurring-morning", "recurring-day3"],
  );

  // Editing a reading doesn't take a planned item another reading ticks off.
  const edited = refreshItem(
    { ...items[1], data: { time: "09:00", name: "Vitamin D" } },
    state,
    takenPlanSlots(items, items[1].id),
  );
  expect(edited.planKey).toBeNull();
  const freed = refreshItem(
    items[1],
    state,
    takenPlanSlots(
      items.map((item: { id: string }, i: number) =>
        i === 0 ? { ...item, checked: false } : item,
      ),
      items[1].id,
    ),
  );
  expect(freed.planKey).toBe("recurring-vitd");
});

test("saving ticks each planned item off once, using the ticks as they are now", () => {
  let n = 0;
  const newId = () =>
    `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}` as const;
  const item = (id: string, name: string, planKey: string) => ({
    id,
    category: "supplements",
    date: "2026-12-18",
    data: { time: "09:00", name },
    checked: true,
    planKey,
  });
  const checklist = <T extends { row: { kind: string } }>(operations: T[]) =>
    operations.filter((operation) => operation.row.kind === "checklist");

  // Two entries naming the same planned item: it's ticked off once.
  expect(
    checklist(
      addOperations(
        [
          item("a", "Vitamin D", "recurring-vitd"),
          item("b", "Vitamin D", "recurring-vitd"),
        ],
        newId,
      ),
    ),
  ).toHaveLength(1);

  // Moved to 10 AM on another phone meanwhile: that tick is updated, keeping
  // the move, rather than added a second time.
  const moved = {
    id: "00000000-0000-4000-8000-0000000000aa",
    kind: "checklist",
    date: "2026-12-18",
    category: null,
    revision: 2,
    data: {
      key: "recurring-vitd",
      done: false,
      failed: false,
      movedTo: "10:00",
    },
  };
  const updated: unknown = checklist(
    addOperations([item("a", "Vitamin D", "recurring-vitd")], newId, [moved]),
  );
  expect(updated).toEqual([
    {
      action: "put",
      row: {
        ...moved,
        data: {
          key: "recurring-vitd",
          done: true,
          failed: false,
          movedTo: "10:00",
        },
      },
    },
  ]);

  // Already ticked off meanwhile: left as it is, and the entry still saves.
  const done = {
    ...moved,
    data: { key: "recurring-vitd", done: true, failed: false },
  };
  const operations = addOperations(
    [item("a", "Vitamin D", "recurring-vitd")],
    newId,
    [done],
  );
  expect(checklist(operations)).toHaveLength(0);
  expect(operations).toHaveLength(1);
});

test("anything that isn't a reading becomes a journal entry, with its until", () => {
  const readings = toReadings({
    readings: [
      reading({
        category: "journal",
        text: "Took a nap",
        time: "16:00",
        until: "17:00",
        notes: "felt better after",
      }),
      reading({
        category: "food",
        text: "Lunch",
        time: "12:00",
        until: "12:40",
      }),
      // An until before the start is dropped, not trusted.
      reading({
        category: "food",
        text: "Snack",
        time: "15:00",
        until: "14:00",
      }),
      reading({ category: "journal", text: " " }),
    ],
  });
  expect(readings.map((r) => [r.category, r.data])).toEqual([
    [
      "journal",
      { time: "16:00", text: "Took a nap (felt better after)", until: "17:00" },
    ],
    ["food", { time: "12:00", note: "Lunch", until: "12:40" }],
    ["food", { time: "15:00", note: "Snack" }],
  ]);
});

test("food photos get a short everyday name, with label details in the notes", () => {
  const text = foodInstructions("2026-12-30", "2026-12-30");
  expect(text).toContain('"Smoothie pouch", "Greens"');
  expect(text).toContain("no brand, product line, flavors or ingredient list");
  expect(text).toContain(
    "for a packaged product, what its label says about it",
  );
  // Plates of food are still listed dish by dish.
  expect(text).toContain('"Grilled salmon, rice, broccoli, lemon"');
});
