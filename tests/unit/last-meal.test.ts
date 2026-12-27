import { expect, test } from "bun:test";
import { hoursMinutes, lastMealEnd } from "../../src/client/tracker/lastMeal";
import { instant } from "../../src/shared/model";

const tz = "America/New_York";
const at = (day: string, time: string) => instant(day, time, tz);

test("the last meal ends at its until, or else at its start", () => {
  const entries = {
    "2026-12-26": { food: [{ note: "Dinner", time: "19:00" }] },
    "2026-12-27": {
      food: [
        { note: "Yogurt", time: "09:27", until: "10:00" },
        { note: "Matcha", time: "11:35" },
      ],
      symptoms: [{ symptom: "Knee pain", time: "12:20" }],
    },
  };
  expect(
    lastMealEnd(entries, { timezone: tz, nowMs: at("2026-12-27", "13:00") }),
  ).toBe(at("2026-12-27", "11:35"));
  // Before the matcha, the yogurt's until counts; earlier still, last night.
  expect(
    lastMealEnd(entries, { timezone: tz, nowMs: at("2026-12-27", "11:00") }),
  ).toBe(at("2026-12-27", "10:00"));
  expect(
    lastMealEnd(entries, { timezone: tz, nowMs: at("2026-12-27", "08:00") }),
  ).toBe(at("2026-12-26", "19:00"));
  // Still eating (until in the future): it ends now.
  expect(
    lastMealEnd(entries, { timezone: tz, nowMs: at("2026-12-27", "09:45") }),
  ).toBe(at("2026-12-27", "09:45"));
  expect(lastMealEnd({}, { timezone: tz })).toBe(null);
});

test("time since reads as hours and minutes", () => {
  expect(hoursMinutes(85 * 60000)).toBe("1h 25m");
  expect(hoursMinutes(25 * 60000 + 59000)).toBe("25m");
  expect(hoursMinutes(26 * 3600000 + 5 * 60000)).toBe("26h 5m");
});
