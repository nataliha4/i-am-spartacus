import type { LegacyEntry, LegacyState } from "./legacy";
export function completeChecklist(
  entries: LegacyState["entries"],
  date: string,
  schedule: { id: string; name: unknown },
  category: "supplements" | "gym",
  time: string,
  notes: string,
  // When a missed dose is taken on another day, the scheduled day is still
  // the one marked done, but the log lands on the day it was actually taken.
  // The done key must not go on logDate, or a daily item's own dose there
  // would be ticked off too.
  logDate: string = date,
): LegacyState["entries"] {
  const day = entries[date] ?? {};
  const key = `${category === "gym" ? "recurring-gym" : "recurring"}-${schedule.id}`;
  const dismissed = (day.dueDismissed ?? []) as string[];
  if (dismissed.includes(key)) return entries;
  const id = crypto.randomUUID();
  const log = {
    id,
    [category === "gym" ? "activity" : "name"]: schedule.name,
    time,
    notes: notes || "",
  };
  const loggedKeys = category === "supplements" ? [`logged-${id}`] : [];
  if (logDate === date) {
    return {
      ...entries,
      [date]: {
        ...day,
        [category]: [...((day[category] ?? []) as LegacyEntry[]), log],
        dueDismissed: [...dismissed, key, ...loggedKeys],
      },
    };
  }
  const logDay = entries[logDate] ?? {};
  return {
    ...entries,
    [date]: { ...day, dueDismissed: [...dismissed, key] },
    [logDate]: {
      ...logDay,
      [category]: [...((logDay[category] ?? []) as LegacyEntry[]), log],
      dueDismissed: [
        ...((logDay.dueDismissed ?? []) as string[]),
        ...loggedKeys,
      ],
    },
  };
}
