import { expect, test } from "bun:test";
import { mealMarks } from "../../src/client/tracker/mealMarkPositions";
import { instant } from "../../src/shared/model";

const tz = "America/New_York";
const startMs = instant("2026-12-27", "09:26", tz);
const endMs = instant("2026-12-27", "16:30", tz);
const label = (entry: { note?: string }) => String(entry.note);
const nowMs = instant("2026-12-27", "12:00", tz);

test("each meal in the eating window becomes a mark at its time", () => {
  const marks = mealMarks(
    {
      "2026-12-26": { food: [{ note: "Late snack", time: "21:00" }] },
      "2026-12-27": {
        food: [
          { note: "Matcha latte", time: "11:35" },
          { note: "Yogurt", time: "09:26", until: "10:00" },
          { note: "No time" },
        ],
      },
    },
    { startMs, endMs, timezone: tz, label, nowMs },
  );
  expect(marks).toHaveLength(2);
  expect(marks[0]!.meals[0]!.text).toBe("Yogurt");
  // 9:26–10:00 of a 9:26–16:30 window: 34 of 424 minutes; the apple sits in
  // the middle of that stretch.
  expect(marks[0]!.meals[0]!.at).toBe(0);
  expect(marks[0]!.meals[0]!.untilAt).toBeCloseTo((34 / 424) * 100, 5);
  expect(marks[0]!.at).toBeCloseTo((17 / 424) * 100, 5);
  expect(marks[1]!.at).toBeCloseTo((129 / 424) * 100, 5);
  expect(marks[1]!.meals[0]).toMatchObject({
    text: "Matcha latte",
    untilAt: null,
  });
});

test("meals close together share one mark", () => {
  const marks = mealMarks(
    {
      "2026-12-27": {
        food: [
          { note: "Coffee", time: "12:00" },
          { note: "Cookie", time: "12:10" },
          { note: "Dinner", time: "16:00" },
        ],
      },
    },
    { startMs, endMs, timezone: tz, label, nowMs },
  );
  expect(marks.map((mark) => mark.meals.map((meal) => meal.text))).toEqual([
    ["Coffee", "Cookie"],
    ["Dinner"],
  ]);
});

test("eating past the planned end puts later meals at the end", () => {
  const late = instant("2026-12-27", "17:30", tz);
  const marks = mealMarks(
    { "2026-12-27": { food: [{ note: "Late dinner", time: "17:00" }] } },
    { startMs, endMs, timezone: tz, label, nowMs: late },
  );
  expect(marks).toHaveLength(1);
  expect(marks[0]!.at).toBe(100);
});

test("a window that began after its planned end runs until now", () => {
  const lateStart = instant("2026-12-27", "17:00", tz);
  const marks = mealMarks(
    {
      "2026-12-27": {
        food: [
          { note: "Dinner", time: "17:00" },
          { note: "Tea", time: "18:00" },
        ],
      },
    },
    {
      startMs: lateStart,
      endMs: instant("2026-12-27", "16:00", tz),
      timezone: tz,
      label,
      nowMs: instant("2026-12-27", "19:00", tz),
    },
  );
  expect(marks.map((mark) => Math.round(mark.at))).toEqual([0, 50]);
});
