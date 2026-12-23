import { expect, test } from "bun:test";
import {
  historyItems,
  matchesHistorySearch,
  symptomFoodContext,
  weighInSeries,
  timeRangeLabel,
} from "../../src/shared/selectors";
import type { LegacyState } from "../../src/shared/legacy";
test("history is chronological with untimed entries last and filtering applied", () => {
  const day = {
    food: [
      { id: "1", note: "Lunch", time: "12:00" },
      { id: "2", note: "Untimed" },
    ],
    symptoms: [{ id: "3", symptom: "Headache", level: 3, time: "09:00" }],
    vitals: [
      { id: "4", systolic: 120, diastolic: 80, pulse: 65, time: "08:00" },
      { id: "5", systolic: 134, diastolic: 81, time: "22:00" },
    ],
    sleep: [
      {
        id: "6",
        totalHours: 7.5,
        deepHours: 1.2,
        remHours: 1.6,
        time: "06:30",
      },
      { id: "7", totalHours: 1.2, time: "14:00" },
    ],
  };
  expect(historyItems(day, []).map((item) => item.label)).toEqual([
    "Sleep: 7.5h · Deep 1.2h · REM 1.6h",
    "BP: 120/80 · Pulse 65",
    "Headache — Level 3/5",
    "Lunch",
    "Sleep: 1.2h",
    "BP: 134/81",
    "Untimed",
  ]);
  expect(historyItems(day, ["food"])).toHaveLength(2);
});
test("food context crosses midnight and uses elapsed time across DST", () => {
  const entries: LegacyState["entries"] = {
    "2026-03-07": { food: [{ id: "1", note: "Dinner", time: "23:30" }] },
    "2026-03-08": {
      food: [
        { id: "2", note: "Snack", time: "01:30" },
        { id: "3", note: "No timestamp" },
      ],
      symptoms: [{ id: "4", symptom: "Headache", level: 3, time: "03:30" }],
    },
  };
  const result = symptomFoodContext(
    entries,
    "2026-03-08",
    "2026-03-08",
    4,
    2,
    "America/New_York",
  );
  expect(
    result[0].symptomRows[0].precedingFoods.map((item) => item.diffMin),
  ).toEqual([60, 180]);
  expect(
    symptomFoodContext(
      entries,
      "2026-03-08",
      "2026-03-08",
      4,
      4,
      "America/New_York",
    ),
  ).toEqual([]);
});
test("history search matches name or notes, case-insensitively", () => {
  const row = { label: "Levadopa NIGHT #1", detail: "half tablet" };
  expect(matchesHistorySearch(row, "")).toBe(true);
  expect(matchesHistorySearch(row, "  levadopa ")).toBe(true);
  expect(matchesHistorySearch(row, "HALF")).toBe(true);
  expect(matchesHistorySearch(row, "aspirin")).toBe(false);
});
test("weigh-ins split at noon: earliest morning, latest evening, untimed skipped", () => {
  const entries = {
    "2026-12-04": {
      weight: [
        { id: "a", weight: 63.6, time: "20:30" },
        { id: "b", weight: 61.7, time: "10:00" },
        { id: "c", weight: 61.9, time: "11:45" },
        { id: "d", weight: 63.6, time: "No time set" },
        { id: "e", weight: 63.2, time: "12:00" },
      ],
    },
    "2026-12-05": { weight: [{ id: "f", weight: 62.8, time: "21:30" }] },
    "2026-12-06": { weight: [{ id: "g", weight: 62, time: "No time set" }] },
  } as unknown as LegacyState["entries"];
  expect(
    weighInSeries(entries, ["2026-12-04", "2026-12-05", "2026-12-06"]),
  ).toEqual({
    dates: ["2026-12-04", "2026-12-05"],
    morning: [61.7, null],
    evening: [63.6, 62.8],
  });
});
test("weight rows no longer show an old per-entry target", () => {
  const [row] = historyItems(
    { weight: [{ id: "w", weight: 68, target: 70, time: "08:00" }] },
    [],
  );
  expect(row.detail).toBe("");
});

test("journal entries and an until time show in history as a time range", () => {
  const day = {
    journal: [{ id: "j1", text: "Took a nap", time: "16:00", until: "17:00" }],
    food: [{ id: "f1", note: "Oatmeal", time: "08:10", until: "08:35" }],
  } as never;
  const items = historyItems(day, []);
  expect(items.map((item) => [item.icon, item.label, item.until])).toEqual([
    ["🍎", "Oatmeal", "08:35"],
    ["📔", "Took a nap", "17:00"],
  ]);
  expect(historyItems(day, ["journal"]).map((item) => item.label)).toEqual([
    "Took a nap",
  ]);
  const twelveHour = (time: string) =>
    `${Number(time.slice(0, 2)) % 12 || 12}:${time.slice(3)} ${Number(time.slice(0, 2)) < 12 ? "AM" : "PM"}`;
  expect(timeRangeLabel("16:00", "17:00", twelveHour)).toBe(
    "4:00 PM – 5:00 PM",
  );
  expect(timeRangeLabel("16:00", null, twelveHour)).toBe("4:00 PM");
  expect(timeRangeLabel(null, "17:00", twelveHour)).toBe("");
});
