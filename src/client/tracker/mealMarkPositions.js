import { instant } from "../../shared/model";

/**
 * The 🍎 marks for the eating window's bar: each food entry eaten between
 * startMs and endMs, at its place on the bar (0–100): its time, or the
 * middle of its "until" stretch when it has one. Meals close together
 * share one mark.
 */
export function mealMarks(
  entries,
  { startMs, endMs, timezone, label, nowMs = Date.now() },
) {
  // Eating began after the planned end (already overdue): the bar runs to
  // now instead.
  const end = endMs > startMs ? endMs : Math.max(nowMs, startMs + 1);
  const total = Math.max(1, end - startMs);
  const at = (ms) => Math.min(100, Math.max(0, ((ms - startMs) / total) * 100));
  const meals = [];
  for (const [day, dayEntries] of Object.entries(entries || {}))
    for (const entry of dayEntries?.food || []) {
      if (!/^\d{2}:\d{2}$/.test(String(entry.time || ""))) continue;
      const zone = String(entry.timezone || timezone);
      let ms;
      try {
        ms = instant(day, entry.time, zone);
      } catch {
        continue;
      }
      // A minute's grace: the meal that ended the fast is often logged at
      // the same minute.
      // Still eating past the planned end: those meals sit at the end.
      if (ms < startMs - 60_000 || ms > Math.max(end, nowMs)) continue;
      let untilAt = null;
      if (/^\d{2}:\d{2}$/.test(String(entry.until || "")))
        try {
          const untilMs = instant(day, entry.until, zone);
          if (untilMs > ms) untilAt = at(untilMs);
        } catch {
          // An odd until is just left out.
        }
      const startAt = at(ms);
      meals.push({
        ms,
        time: entry.time,
        at: startAt,
        untilAt,
        // The apple sits in the middle of a meal that lasted a while.
        markAt: untilAt === null ? startAt : (startAt + untilAt) / 2,
        text: label(entry),
      });
    }
  meals.sort((a, b) => a.markAt - b.markAt || a.ms - b.ms);
  // Marks closer than this (in % of the bar) would overlap: they merge.
  const near = 5;
  const marks = [];
  for (const meal of meals) {
    const last = marks[marks.length - 1];
    if (last && meal.markAt - last.at < near) {
      last.meals.push(meal);
      continue;
    }
    marks.push({ at: meal.markAt, meals: [meal] });
  }
  return marks;
}
