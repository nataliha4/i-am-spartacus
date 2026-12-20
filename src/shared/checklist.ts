import type { LegacyEntry, LegacyState } from "./legacy";

type Day = LegacyState["entries"][string];

/**
 * Planned items moved to another time for one day only, by checklist key.
 * Stored on the day as `movedRecurring: ["<key>@HH:MM", ...]`.
 */
export function movedTimes(day: Day | undefined): Map<string, string> {
  const moved = new Map<string, string>();
  for (const marker of (day?.movedRecurring ?? []) as string[]) {
    const at = marker.lastIndexOf("@");
    if (at > 0) moved.set(marker.slice(0, at), marker.slice(at + 1));
  }
  return moved;
}

/** The day with that item moved to `time`, or put back when `time` is null. */
export function withMovedTime(
  day: Day | undefined,
  key: string,
  time: string | null,
): Day {
  const rest = ((day?.movedRecurring ?? []) as string[]).filter(
    (marker) => !marker.startsWith(`${key}@`),
  );
  const movedRecurring = time ? [...rest, `${key}@${time}`] : rest;
  const next: Day = { ...(day ?? {}) };
  if (movedRecurring.length) next.movedRecurring = movedRecurring as never;
  else delete next.movedRecurring;
  return next;
}

/**
 * A planned item as it stands on one day: `time` is the moved time when it
 * was moved, with the usual time kept in `scheduledTime`.
 */
export function onDay<T extends { time?: unknown }>(
  item: T,
  key: string,
  day: Day | undefined,
): T & { scheduledTime?: string; moved: boolean } {
  const moved = movedTimes(day).get(key);
  return moved
    ? {
        ...item,
        time: moved,
        scheduledTime: String(item.time ?? ""),
        moved: true,
      }
    : { ...item, moved: false };
}

type ChecklistRow = {
  id: string;
  kind: string;
  date: string | null;
  category: string | null;
  revision: number;
  data: Record<string, unknown>;
};

/**
 * The commit operation that sets a planned item's mark on one day. There is
 * only ever one checklist row per item and day (it may already hold a moved
 * time), so an existing row is updated rather than a second one added.
 */
export function checklistMark(
  rows: ChecklistRow[],
  date: string,
  key: string,
  mark: { done?: boolean; failed?: boolean },
  newId: () => string = () => crypto.randomUUID(),
) {
  const old = rows.find(
    (row) =>
      row.kind === "checklist" && row.date === date && row.data?.key === key,
  );
  return {
    action: "put" as const,
    row: old
      ? {
          id: old.id,
          kind: "checklist",
          date,
          category: old.category,
          revision: old.revision,
          data: { ...old.data, ...mark },
        }
      : {
          id: newId(),
          kind: "checklist",
          date,
          category: null,
          revision: 0,
          data: { key, done: false, failed: false, ...mark },
        },
  };
}

/**
 * The time a completed checklist item was actually taken, from that day's log.
 * Logs don't record which schedule they came from, so this matches by name;
 * a log created by the checklist itself (marked `logged-<id>`) wins over a
 * same-named manual entry. Null when no timed log matches.
 */
export function actualCompletionTime(
  day: LegacyState["entries"][string] | undefined,
  schedule: { name: unknown },
  category: "supplements" | "gym",
): string | null {
  const field = category === "gym" ? "activity" : "name";
  const dismissed = (day?.dueDismissed ?? []) as string[];
  const matches = ((day?.[category] ?? []) as LegacyEntry[]).filter(
    (entry) =>
      entry[field] === schedule.name &&
      typeof entry.time === "string" &&
      /^\d{2}:\d{2}$/.test(entry.time),
  );
  const fromChecklist = matches.filter((entry) =>
    dismissed.includes(`logged-${entry.id}`),
  );
  const best = (fromChecklist.length ? fromChecklist : matches).at(-1);
  return best ? (best.time as string) : null;
}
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
