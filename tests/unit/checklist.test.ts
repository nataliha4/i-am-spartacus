import { expect, test } from "bun:test";
import { completeChecklist } from "../../src/shared/checklist";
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
