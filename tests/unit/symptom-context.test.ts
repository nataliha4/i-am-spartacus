import { expect, test } from "bun:test";
import {
  agoLabel,
  contextLines,
  linksFor,
  withLinks,
} from "../../src/client/tracker/symptomContext";
import { instant } from "../../src/shared/model";

const tz = "America/New_York";
const nowMs = instant("2026-12-28", "16:11", tz);
const entries = {
  "2026-12-27": {
    gym: [{ activity: "Planet fitness", time: "18:00" }],
    journal: [{ text: "Drove to Toronto", time: "09:00", until: "15:00" }],
  },
  "2026-12-28": {
    food: [
      { note: "Eggs Benedict", time: "11:28", until: "11:55" },
      { note: "Chicken thighs", time: "15:35", until: "16:10" },
      { note: "Dinner later", time: "19:00" },
    ],
    supplements: [
      { name: "Hair gummy", time: "10:00" },
      { name: "MMS Restore", time: "17:00" },
    ],
  },
};

test("a symptom relates to food unless set otherwise", () => {
  expect(linksFor(undefined, "Bloating")).toEqual(["food"]);
  const links = withLinks({}, ["Bloating", "Knee pain"], "Knee pain", [
    "pills",
    "activity",
  ]);
  expect(links).toEqual({ "knee pain": ["activity", "pills"] });
  expect(linksFor(links, "knee pain ")).toEqual(["activity", "pills"]);
  expect(linksFor({ headache: [] }, "Headache")).toEqual([]);
  // A symptom taken off the list loses its setting.
  expect(withLinks(links, ["Bloating"], "Bloating", ["food"])).toEqual({
    bloating: ["food"],
  });
});

test("context lines follow what the symptom relates to", () => {
  const at = (related: string[], fastStartMs: number | null = null) =>
    contextLines(entries, {
      related,
      dateKey: "2026-12-28",
      timezone: tz,
      nowMs,
      fastStartMs,
    });
  // Meals count from when they ended; under an hour reads in minutes;
  // a meal logged for later is left out.
  expect(at(["food"])).toEqual([
    "🥕 4.5 hrs ago (Eggs Benedict)",
    "🥕 1m ago (Chicken thighs)",
  ]);
  expect(at(["food"], instant("2026-12-28", "13:00", tz))[0]).toBe(
    "⌛ Fasting for 3 hrs",
  );
  // Nothing today: the most recent earlier activity.
  expect(at(["activity"])).toEqual(["🤸 22 hrs ago (Planet fitness)"]);
  expect(at(["pills"])).toEqual(["💊 6 hrs ago (Hair gummy)"]);
  // A journal entry with an until counts from when it ended.
  expect(at(["journal"])).toEqual(["📔 25 hrs ago (Drove to Toronto)"]);
  expect(at([])).toEqual([]);
});

test("time ago reads in minutes under an hour, else half hours", () => {
  expect(agoLabel(35 * 60000)).toBe("35m");
  expect(agoLabel(75 * 60000)).toBe("1.5 hrs");
  expect(agoLabel(4 * 3600000 + 16 * 60000)).toBe("4.5 hrs");
});

test("only recent enough items are noted: 24h for food and pills, 48h otherwise", () => {
  const at = (related: string[], when: number) =>
    contextLines(
      {
        "2026-12-24": {
          gym: [{ activity: "Home gym", time: "08:00" }],
          food: [{ note: "Old dinner", time: "19:00" }],
        },
      },
      { related, dateKey: "2026-12-28", timezone: tz, nowMs: when },
    );
  // 104 hours after the gym session, nothing is noted.
  expect(at(["activity", "food"], nowMs)).toEqual([]);
  // Within the windows, they are.
  const day = (d: string, t: string) => instant(d, t, tz);
  expect(
    contextLines(
      { "2026-12-27": { gym: [{ activity: "Stairs", time: "10:00" }] } },
      {
        related: ["activity"],
        dateKey: "2026-12-28",
        timezone: tz,
        nowMs: day("2026-12-28", "20:00"),
      },
    ),
  ).toEqual(["🤸 34 hrs ago (Stairs)"]);
  expect(
    contextLines(
      { "2026-12-27": { supplements: [{ name: "Ibuprofen", time: "10:00" }] } },
      {
        related: ["pills"],
        dateKey: "2026-12-28",
        timezone: tz,
        nowMs: day("2026-12-28", "20:00"),
      },
    ),
  ).toEqual([]);
});
