import { expect, test } from "bun:test";
import {
  actualCompletionTime,
  checklistMark,
  completeChecklist,
  moves,
  movedTimes,
  planForDay,
  onDay,
  withMovedTime,
} from "../../src/shared/checklist";
import { diffState, project } from "../../src/shared/legacy";
test("a confirmation left open during another device completion does not duplicate its log", () => {
  const schedule = { id: crypto.randomUUID(), name: "Vitamin D" };
  const first = completeChecklist(
    {},
    "2026-09-12",
    schedule,
    "supplements",
    "08:00",
    "",
  );
  const second = completeChecklist(
    first,
    "2026-09-12",
    schedule,
    "supplements",
    "08:15",
    "",
  );
  expect(second).toBe(first);
  expect(second["2026-09-12"].supplements).toHaveLength(1);
  expect(second["2026-09-12"].dueDismissed).toHaveLength(2);
});
test("a missed dose taken on a later day is logged there but marks the scheduled day done", () => {
  const schedule = { id: crypto.randomUUID(), name: "Vit D + K" };
  const result = completeChecklist(
    {},
    "2026-12-05",
    schedule,
    "supplements",
    "11:21",
    "",
    "2026-12-06",
  );
  expect(result["2026-12-05"].dueDismissed).toEqual([
    `recurring-${schedule.id}`,
  ]);
  expect(result["2026-12-05"].supplements).toBeUndefined();
  const taken = result["2026-12-06"].supplements as { id: string }[];
  expect(taken).toHaveLength(1);
  // The later day's own scheduled dose (if any) must stay open.
  expect(result["2026-12-06"].dueDismissed).toEqual([`logged-${taken[0].id}`]);
});
test("a missed gym session taken on a later day leaves that day's own session open", () => {
  const schedule = { id: crypto.randomUUID(), name: "Home gym" };
  const result = completeChecklist(
    { "2026-12-06": { dueDismissed: [] } },
    "2026-12-05",
    schedule,
    "gym",
    "08:00",
    "",
    "2026-12-06",
  );
  expect(result["2026-12-05"].dueDismissed).toEqual([
    `recurring-gym-${schedule.id}`,
  ]);
  expect(result["2026-12-06"].gym).toHaveLength(1);
  expect(result["2026-12-06"].dueDismissed).toEqual([]);
});
test("a done item's actual time comes from that day's log with the same name", () => {
  const schedule = { id: crypto.randomUUID(), name: "Myrbetriq" };
  const day = completeChecklist(
    {},
    "2026-12-07",
    schedule,
    "supplements",
    "18:42",
    "",
  )["2026-12-07"];
  expect(actualCompletionTime(day, schedule, "supplements")).toBe("18:42");
  expect(actualCompletionTime(day, { name: "Other" }, "supplements")).toBe(
    null,
  );
  expect(actualCompletionTime(undefined, schedule, "supplements")).toBe(null);
});
test("the checklist's own log wins over a same-named manual entry", () => {
  const schedule = { id: crypto.randomUUID(), name: "Aspirin" };
  const withChecklistLog = completeChecklist(
    {},
    "2026-12-07",
    schedule,
    "supplements",
    "21:40",
    "",
  )["2026-12-07"];
  const day = {
    ...withChecklistLog,
    supplements: [
      ...(withChecklistLog.supplements as { id: string }[]),
      { id: "manual", name: "Aspirin", time: "07:00" },
    ],
  };
  expect(actualCompletionTime(day, schedule, "supplements")).toBe("21:40");
});
test("gym logs match by activity, and untimed logs are ignored", () => {
  const schedule = { name: "Home gym" };
  const day = {
    gym: [
      { id: "a", activity: "Home gym", time: "No time set" },
      { id: "b", activity: "Home gym", time: "08:05" },
    ],
  };
  expect(actualCompletionTime(day, schedule, "gym")).toBe("08:05");
  expect(
    actualCompletionTime(
      { gym: [{ id: "a", activity: "Home gym", time: "" }] },
      schedule,
      "gym",
    ),
  ).toBe(null);
});

test("a planned item moved for one day stands at its new time and can go back", () => {
  const schedule = {
    id: crypto.randomUUID(),
    name: "Vitamin D",
    time: "13:00",
  };
  const key = `recurring-${schedule.id}`;
  const moved = withMovedTime({}, key, "14:30");
  expect(movedTimes(moved).get(key)).toBe("14:30");
  expect(onDay(schedule, key, moved)).toMatchObject({
    time: "14:30",
    scheduledTime: "13:00",
    moved: true,
  });
  // Moving again replaces the earlier move instead of stacking it.
  const again = withMovedTime(moved, key, "15:00");
  expect(again.movedRecurring).toEqual([`${key}@15:00`]);
  const back = withMovedTime(again, key, null);
  expect(back.movedRecurring).toBeUndefined();
  expect(onDay(schedule, key, back)).toMatchObject({
    time: "13:00",
    moved: false,
  });
  // Other days are untouched.
  expect(onDay(schedule, key, undefined).time).toBe("13:00");
});

const checklistOps = (...args: Parameters<typeof diffState>) =>
  diffState(...args).filter((op) =>
    op.action === "delete"
      ? op.kind === "checklist"
      : op.row.kind === "checklist",
  );

test("a moved time is saved on that day's checklist row and survives a done tick", () => {
  const id = crypto.randomUUID();
  const key = `recurring-${id}`;
  const before = project([]);
  const after = structuredClone(before);
  after.entries["2026-12-20"] = withMovedTime({}, key, "14:30");
  const [put] = checklistOps(before, after, []);
  expect(put).toMatchObject({
    action: "put",
    row: {
      kind: "checklist",
      date: "2026-12-20",
      data: { key, done: false, failed: false, movedTo: "14:30" },
    },
  });
  if (put?.action !== "put") throw new Error("expected a put");
  const row = { ...put.row, revision: 1 };
  const state = project([row]);
  expect(state.entries["2026-12-20"].movedRecurring).toEqual([`${key}@14:30`]);
  expect(checklistOps(state, state, [row])).toEqual([]);
  const done = structuredClone(state);
  done.entries["2026-12-20"].dueDismissed = [key];
  expect(checklistOps(state, done, [row])[0]).toMatchObject({
    row: { data: { key, done: true, movedTo: "14:30" } },
  });
  const unmoved = structuredClone(state);
  unmoved.entries["2026-12-20"] = withMovedTime(
    unmoved.entries["2026-12-20"],
    key,
    null,
  );
  expect(checklistOps(state, unmoved, [row])).toEqual([
    {
      action: "delete",
      kind: "checklist",
      id: row.id,
      revision: 1,
    },
  ]);
});

test("marking a moved item done updates that day's row instead of adding a second", () => {
  const key = `recurring-${crypto.randomUUID()}`;
  const moved = {
    id: crypto.randomUUID(),
    kind: "checklist",
    date: "2026-12-20",
    category: null,
    revision: 2,
    data: { key, done: false, failed: false, movedTo: "14:30" },
  };
  expect(checklistMark([moved], "2026-12-20", key, { done: true })).toEqual({
    action: "put",
    row: { ...moved, data: { ...moved.data, done: true } },
  });
  // Another day has no row yet, so a new one is made.
  expect(
    checklistMark([moved], "2026-12-21", key, { failed: true }, () => "new"),
  ).toEqual({
    action: "put",
    row: {
      id: "new",
      kind: "checklist",
      date: "2026-12-21",
      category: null,
      revision: 0,
      data: { key, done: false, failed: true },
    },
  });
});

test("confirming a planned meal logs a Food entry named after it and ticks it off", () => {
  const meal = { id: crypto.randomUUID(), name: "Lunch" };
  const result = completeChecklist(
    {},
    "2026-12-20",
    meal,
    "food",
    "13:05",
    "soup",
  );
  const day = result["2026-12-20"];
  expect(day.food).toEqual([
    { id: expect.any(String), note: "Lunch", time: "13:05", notes: "soup" },
  ]);
  expect(day.dueDismissed).toEqual([`recurring-meal-${meal.id}`]);
  expect(actualCompletionTime(day, meal, "food")).toBe("13:05");
});

test("meal schedules round-trip through storage and their checklist keys are valid", () => {
  const id = crypto.randomUUID();
  const before = project([]);
  const after = structuredClone(before);
  after.recurringMeals[id] = {
    id,
    name: "Lunch",
    time: "13:00",
    frequency: "daily",
  };
  after.entries["2026-12-20"] = {
    dueDismissed: [`recurring-meal-${id}`],
  };
  const ops = diffState(before, after, []).filter(
    (op) => op.action === "put" && op.row.kind !== "settings",
  );
  expect(ops).toHaveLength(2);
  const rows = ops.map((op) => ({
    ...(op as { row: Parameters<typeof project>[0][number] }).row,
    revision: 1,
  }));
  expect(rows.find((row) => row.kind === "schedule")?.category).toBe("food");
  const state = project(rows);
  expect(state.recurringMeals[id]).toMatchObject({ name: "Lunch" });
  expect(state.recurringSupps).toEqual({});
  expect(state.entries["2026-12-20"].dueDismissed).toEqual([
    `recurring-meal-${id}`,
  ]);
});

test("an item moved to another day leaves today's row marked and shows up on that day", () => {
  const id = crypto.randomUUID();
  const key = `recurring-gym-${id}`;
  const yoga = {
    id,
    name: "Yoga",
    time: "18:00",
    frequency: "weekly",
    dayOfWeek: "1",
  };
  const entries = {
    "2026-12-21": withMovedTime({}, key, "09:00", "2026-12-22"),
  };
  const state = {
    entries,
    recurringSupps: {},
    recurringGym: { [id]: yoga },
    recurringMeals: {},
  };
  // Scheduled on Mondays only.
  const isScheduled = (_: unknown, date: string) => date === "2026-12-21";
  const monday = planForDay(state, "2026-12-21", isScheduled);
  expect(monday).toHaveLength(1);
  expect(monday[0]).toMatchObject({
    scheduledDate: "2026-12-21",
    done: false,
    item: {
      time: "18:00",
      movedAway: true,
      movedToDate: "2026-12-22",
      movedToTime: "09:00",
    },
  });
  const tuesday = planForDay(state, "2026-12-22", isScheduled);
  expect(tuesday).toEqual([
    expect.objectContaining({
      type: "gym",
      key,
      scheduledDate: "2026-12-21",
      rowId: `${id}@2026-12-21`,
      done: false,
      item: expect.objectContaining({
        time: "09:00",
        scheduledTime: "18:00",
        fromDate: "2026-12-21",
      }),
    }),
  ]);
  // Ticked off on its own day, it shows as done on the day it moved to.
  entries["2026-12-21"].dueDismissed = [key];
  expect(planForDay(state, "2026-12-22", isScheduled)[0].done).toBe(true);
  // A daily item moved to tomorrow sits next to tomorrow's own one.
  const everyDay = () => true;
  const both = planForDay(state, "2026-12-22", everyDay);
  expect(both.map((row) => row.rowId)).toEqual([`${id}@2026-12-21`, id]);
});

test("a move to another day is stored on the item's own day and survives a reload", () => {
  const id = crypto.randomUUID();
  const key = `recurring-${id}`;
  const before = project([]);
  const after = structuredClone(before);
  after.entries["2026-12-21"] = withMovedTime({}, key, "09:00", "2026-12-22");
  const [put] = checklistOps(before, after, []);
  if (put?.action !== "put") throw new Error("expected a put");
  expect(put.row).toMatchObject({
    date: "2026-12-21",
    data: {
      key,
      done: false,
      failed: false,
      movedTo: "09:00",
      movedToDate: "2026-12-22",
    },
  });
  const row = { ...put.row, revision: 1 };
  const state = project([row]);
  expect(moves(state.entries["2026-12-21"]).get(key)).toEqual({
    date: "2026-12-22",
    time: "09:00",
  });
  expect(checklistOps(state, state, [row])).toEqual([]);
});
