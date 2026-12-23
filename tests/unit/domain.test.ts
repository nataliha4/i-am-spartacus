import { describe, expect, test } from "bun:test";
import {
  fastHours,
  instant,
  localDate,
  scheduledOn,
  validateRow,
} from "../../src/shared/model";
import { diffState, project } from "../../src/shared/legacy";
describe("calendar and tracking behavior", () => {
  test("calendar dates are local and weekly schedules use Sunday=0", () => {
    expect(
      localDate(Date.parse("2026-09-13T01:00:00Z"), "America/New_York"),
    ).toBe("2026-09-12");
    expect(
      scheduledOn({ frequency: "weekly", dayOfWeek: 0 }, "2026-09-13"),
    ).toBe(true);
    expect(
      scheduledOn({ frequency: "weekly", dayOfWeek: 0 }, "2026-09-12"),
    ).toBe(false);
  });
  test("a schedule's createdDate excludes dates before it existed, but not schedules without one", () => {
    expect(
      scheduledOn(
        { frequency: "daily", createdDate: "2026-09-10" },
        "2026-09-09",
      ),
    ).toBe(false);
    expect(
      scheduledOn(
        { frequency: "daily", createdDate: "2026-09-10" },
        "2026-09-10",
      ),
    ).toBe(true);
    expect(scheduledOn({ frequency: "daily" }, "2020-01-01")).toBe(true);
  });
  test("fasts preserve multi-day duration and DST elapsed time", () => {
    expect(
      fastHours(
        instant("2026-03-07", "16:00", "America/New_York"),
        instant("2026-03-08", "12:00", "America/New_York"),
      ),
    ).toBe(19);
    expect(
      fastHours(
        instant("2026-09-10", "16:00", "UTC"),
        instant("2026-09-12", "12:00", "UTC"),
      ),
    ).toBe(44);
  });
  test("backdating a completed fast's end moves it to the new day's bucket", () => {
    const row = validateRow({
      id: crypto.randomUUID(),
      kind: "fast",
      date: "2026-09-11",
      category: null,
      revision: 3,
      data: {
        startTimestampMs: instant("2026-09-10", "23:00", "UTC"),
        endTimestampMs: instant("2026-09-11", "07:00", "UTC"),
        timezone: "UTC",
      },
    });
    const before = project([row]);
    const entry = before.entries["2026-09-11"].fasting[0] as Record<
      string,
      unknown
    >;
    const after = structuredClone(before);
    after.entries["2026-09-11"].fasting = [];
    after.entries["2026-09-12"] = {
      ...after.entries["2026-09-12"],
      fasting: [
        {
          ...entry,
          end: "07:00",
          endDate: "2026-09-12",
          endTimestampMs: instant("2026-09-12", "07:00", "UTC"),
        } as never,
      ],
    };
    const operation = diffState(before, after, [row]).find(
      (op) => op.action === "put" && op.row.kind === "fast",
    );
    if (operation?.action !== "put") throw new Error("expected a put");
    expect(operation.row.id).toBe(row.id);
    expect(operation.row.data.startTimestampMs).toBe(
      instant("2026-09-10", "23:00", "UTC"),
    );
    expect(operation.row.data.endTimestampMs).toBe(
      instant("2026-09-12", "07:00", "UTC"),
    );
  });
  test("empty and invalid fields are validated at the boundary", () => {
    expect(() =>
      validateRow({
        id: crypto.randomUUID(),
        kind: "entry",
        date: "2026-02-30",
        category: "food",
        revision: 0,
        data: { note: "Lunch" },
      }),
    ).toThrow();
    expect(() =>
      validateRow({
        id: crypto.randomUUID(),
        kind: "entry",
        date: "2026-09-12",
        category: "symptoms",
        revision: 0,
        data: { symptom: "Headache", level: 9 },
      }),
    ).toThrow();
    expect(() =>
      validateRow({
        id: crypto.randomUUID(),
        kind: "entry",
        date: "2026-09-12",
        category: "vitals",
        revision: 0,
        data: { systolic: 120 },
      }),
    ).toThrow();
    expect(() =>
      validateRow({
        id: crypto.randomUUID(),
        kind: "entry",
        date: "2026-09-12",
        category: "sleep",
        revision: 0,
        data: { deepHours: 1.5 },
      }),
    ).toThrow();
  });
  test("blood pressure readings coerce string inputs and accept an optional, possibly blank, pulse", () => {
    const withPulse = validateRow({
      id: crypto.randomUUID(),
      kind: "entry",
      date: "2026-09-12",
      category: "vitals",
      revision: 0,
      data: { systolic: "134", diastolic: "81", pulse: "74", time: "22:00" },
    });
    expect(withPulse.data).toMatchObject({
      systolic: 134,
      diastolic: 81,
      pulse: 74,
    });
    const blankPulse = validateRow({
      id: crypto.randomUUID(),
      kind: "entry",
      date: "2026-09-12",
      category: "vitals",
      revision: 0,
      data: { systolic: "120", diastolic: "80", pulse: "" },
    });
    expect(blankPulse.data).toMatchObject({ systolic: 120, diastolic: 80 });
    const noPulse = validateRow({
      id: crypto.randomUUID(),
      kind: "entry",
      date: "2026-09-12",
      category: "vitals",
      revision: 0,
      data: { systolic: "120", diastolic: "80" },
    });
    expect(noPulse.data.pulse).toBeUndefined();
  });
  test("sleep readings coerce string hours and accept optional, possibly blank, deep/REM breakdowns", () => {
    const withBreakdown = validateRow({
      id: crypto.randomUUID(),
      kind: "entry",
      date: "2026-09-12",
      category: "sleep",
      revision: 0,
      data: { totalHours: "7.5", deepHours: "1.2", remHours: "1.6" },
    });
    expect(withBreakdown.data).toMatchObject({
      totalHours: 7.5,
      deepHours: 1.2,
      remHours: 1.6,
    });
    const blankBreakdown = validateRow({
      id: crypto.randomUUID(),
      kind: "entry",
      date: "2026-09-12",
      category: "sleep",
      revision: 0,
      data: { totalHours: "7.5", deepHours: "", remHours: "" },
    });
    expect(blankBreakdown.data).toMatchObject({ totalHours: 7.5 });
    const noBreakdown = validateRow({
      id: crypto.randomUUID(),
      kind: "entry",
      date: "2026-09-12",
      category: "sleep",
      revision: 0,
      data: { totalHours: "7.5" },
    });
    expect(noBreakdown.data.deepHours).toBeUndefined();
    expect(noBreakdown.data.remHours).toBeUndefined();
  });
  test("a projection roundtrip does not write unchanged rows", () => {
    const rows = [
      validateRow({
        id: crypto.randomUUID(),
        kind: "entry",
        date: "2026-09-12",
        category: "food",
        revision: 1,
        data: { note: "Lunch", time: "12:00" },
      }),
    ];
    const state = project(rows);
    expect(diffState(state, state, rows)).toEqual([]);
    const changed = structuredClone(state);
    changed.entries["2026-09-12"].food = [];
    expect(diffState(state, changed, rows)).toContainEqual({
      action: "delete",
      kind: "entry",
      id: rows[0].id,
      revision: 1,
    });
  });
  test("rows carrying createdByEmail (editor-attribution metadata) still roundtrip as unchanged, and an unrelated settings save doesn't rewrite them", () => {
    const entryRow = {
      ...validateRow({
        id: crypto.randomUUID(),
        kind: "entry",
        date: "2026-09-12",
        category: "food",
        revision: 1,
        data: { note: "Lunch", time: "12:00" },
      }),
      createdByEmail: null,
    };
    const settingsRow = {
      ...validateRow({
        id: crypto.randomUUID(),
        kind: "settings",
        date: null,
        category: null,
        revision: 1,
        data: {
          targetWeight: "",
          fastingGoalHours: 16,
          fastingStartTime: "16:00",
          timezone: "UTC",
        },
      }),
      createdByEmail: null,
    };
    const rows = [entryRow, settingsRow];
    const state = project(rows);
    expect(diffState(state, state, rows)).toEqual([]);
    const changedUnit = structuredClone(state);
    changedUnit.appSettings = { ...changedUnit.appSettings, weightUnit: "lbs" };
    const operations = diffState(state, changedUnit, rows);
    expect(operations).toHaveLength(1);
    expect(operations[0]).toMatchObject({
      action: "put",
      row: { kind: "settings" },
    });
  });
  test("an edit draft keeps its original revision after a background refresh", () => {
    const row = validateRow({
      id: crypto.randomUUID(),
      kind: "entry",
      date: "2026-09-12",
      category: "food",
      revision: 1,
      data: { note: "Original" },
    });
    const draft = {
      ...(project([row]).entries["2026-09-12"].food[0] as object),
      note: "My draft",
    };
    const latest = { ...row, revision: 2, data: { note: "Other device" } };
    const current = project([latest]);
    const next = structuredClone(current);
    next.entries["2026-09-12"].food = [draft as never];
    const operation = diffState(current, next, [latest]).find(
      (op) => op.action === "put" && op.row.kind === "entry",
    );
    expect(operation?.action === "put" && operation.row.revision).toBe(1);
  });
});

test("journal entries save, and an until time must come after the start", () => {
  const row = (category: string, data: Record<string, unknown>) => ({
    id: crypto.randomUUID(),
    kind: "entry" as const,
    date: "2026-12-23",
    category,
    revision: 0,
    data,
  });
  expect(
    validateRow(
      row("journal", { text: "Took a nap", time: "16:00", until: "17:00" }),
    ).data,
  ).toMatchObject({ text: "Took a nap", until: "17:00" });
  expect(() =>
    validateRow(row("journal", { text: "  ", time: "16:00" })),
  ).toThrow();
  expect(() =>
    validateRow(row("journal", { text: "Nap", time: "16:00", until: "15:00" })),
  ).toThrow();
  expect(
    validateRow(row("food", { note: "Lunch", time: "12:00", until: "12:40" }))
      .data,
  ).toMatchObject({ until: "12:40" });
  expect(() =>
    validateRow(row("food", { note: "Lunch", time: "12:00", until: "12:00" })),
  ).toThrow();
  // Until stays optional, and other categories don't take it.
  expect(
    validateRow(row("food", { note: "Lunch", time: "12:00" })).data,
  ).not.toHaveProperty("until");
  expect(() =>
    validateRow(
      row("medical", { event: "Visit", time: "12:00", until: "13:00" }),
    ),
  ).toThrow();
});
