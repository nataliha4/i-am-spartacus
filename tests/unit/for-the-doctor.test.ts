import { expect, test } from "bun:test";
import { settingsSchema } from "../../src/shared/model";
import { latestWeighIn } from "../../src/shared/selectors";
import type { LegacyState } from "../../src/shared/legacy";
import { feetInches, formatHeight } from "../../src/client/tracker/Height";
import { weighInWhen } from "../../src/client/tracker/ForTheDoctor";

test("height shows in feet and inches with lbs, and in cm with kg", () => {
  expect(formatHeight(167.6, "lbs")).toBe("5′ 6″");
  expect(formatHeight(167.6, "kg")).toBe("168 cm");
  // 5′ 11.6″ rounds up to a whole 6 feet, not 5′ 12″.
  expect(feetInches(182.4)).toEqual({ feet: 6, inches: 0 });
  expect(formatHeight(undefined, "lbs")).toBe("");
});

test("height is kept in cm, within a human range", () => {
  const base = {
    targetWeight: "",
    fastingGoalHours: 16,
    fastingStartTime: "20:00",
    timezone: "America/New_York",
  };
  expect(settingsSchema.safeParse({ ...base, heightCm: 167.6 }).success).toBe(
    true,
  );
  expect(settingsSchema.safeParse(base).success).toBe(true);
  expect(settingsSchema.safeParse({ ...base, heightCm: 20 }).success).toBe(
    false,
  );
  expect(settingsSchema.safeParse({ ...base, heightCm: 400 }).success).toBe(
    false,
  );
});

test("the latest weigh-in is the last one on the latest day so far", () => {
  const entries = {
    "2026-12-28": {
      weight: [
        { id: "a", time: "19:00", weight: 65 },
        { id: "b", time: "07:00", weight: 64.4 },
      ],
    },
    "2026-12-29": { food: [{ id: "c", time: "08:00", note: "Oats" }] },
    "2026-12-31": { weight: [{ id: "d", time: "07:00", weight: 70 }] },
  } as unknown as LegacyState["entries"];
  expect(latestWeighIn(entries, "2026-12-30")).toEqual({
    date: "2026-12-28",
    kg: 65,
  });
  expect(latestWeighIn({}, "2026-12-30")).toBeUndefined();
});

test("a weigh-in's day reads as today, yesterday or its date", () => {
  expect(weighInWhen("2026-12-30", "2026-12-30")).toBe("today");
  expect(weighInWhen("2026-12-29", "2026-12-30")).toBe("yesterday");
  expect(weighInWhen("2026-12-01", "2026-12-30")).toBe("Dec 1");
  expect(weighInWhen("2025-12-28", "2026-01-02")).toBe("Dec 28, 2025");
});
