import type { LegacyEntry, LegacyState } from "./legacy";

type Day = LegacyState["entries"][string];

/** What a planned item logs when it's confirmed. */
export type PlanCategory = "supplements" | "gym" | "food";

/** The checklist key of a planned item: `recurring-<id>` for pills, etc. */
export const PLAN_PREFIX: Record<PlanCategory, string> = {
  supplements: "recurring-",
  gym: "recurring-gym-",
  food: "recurring-meal-",
};

/** Plan item types as the Plan screens name them, and what each logs. */
export const PLAN_CATEGORY = {
  supplement: "supplements",
  gym: "gym",
  meal: "food",
} as const satisfies Record<string, PlanCategory>;

export const PLAN_ICON: Record<PlanCategory, string> = {
  supplements: "💊",
  gym: "🤸",
  food: "🍽️",
};

/** The checklist key of a Plan item of that type. */
export function planKey(type: keyof typeof PLAN_CATEGORY, id: string) {
  return `${PLAN_PREFIX[PLAN_CATEGORY[type]]}${id}`;
}

/** The field of the logged entry that holds the planned item's name. */
export const LOG_FIELD: Record<PlanCategory, string> = {
  supplements: "name",
  gym: "activity",
  food: "note",
};

/** Where a planned item was moved to: a time, and another day if not its own. */
export type Move = { time: string; date?: string };

/**
 * Planned items moved for one day only, by checklist key. Stored on the
 * item's own day as `movedRecurring: ["<key>@HH:MM", ...]`, or
 * `"<key>@YYYY-MM-DD@HH:MM"` when it was moved to another day.
 */
export function moves(day: Day | undefined): Map<string, Move> {
  const moved = new Map<string, Move>();
  for (const marker of (day?.movedRecurring ?? []) as string[]) {
    const [key, first, second] = marker.split("@");
    if (!key || !first) continue;
    moved.set(key, second ? { date: first, time: second } : { time: first });
  }
  return moved;
}

/** Moved times by checklist key, ignoring which day they were moved to. */
export function movedTimes(day: Day | undefined): Map<string, string> {
  return new Map([...moves(day)].map(([key, move]) => [key, move.time]));
}

/**
 * The day with that item moved to `time` (on `date`, when that's another
 * day), or put back when `time` is null.
 */
export function withMovedTime(
  day: Day | undefined,
  key: string,
  time: string | null,
  date?: string,
): Day {
  const rest = ((day?.movedRecurring ?? []) as string[]).filter(
    (marker) => !marker.startsWith(`${key}@`),
  );
  const marker = date ? `${key}@${date}@${time}` : `${key}@${time}`;
  const movedRecurring = time ? [...rest, marker] : rest;
  const next: Day = { ...(day ?? {}) };
  if (movedRecurring.length) next.movedRecurring = movedRecurring as never;
  else delete next.movedRecurring;
  return next;
}

export type MovedItem = {
  time?: unknown;
  scheduledTime?: string;
  moved: boolean;
  movedAway?: boolean;
  movedToDate?: string;
  movedToTime?: string;
};

/**
 * A planned item as it stands on its own day (`date`): `time` is the moved
 * time when it was moved within that day, with the usual time kept in
 * `scheduledTime`. Moved to another day, it keeps its usual time here and is
 * marked `movedAway`, with where it went.
 */
export function onDay<T extends { time?: unknown }>(
  item: T,
  key: string,
  day: Day | undefined,
  date?: string,
): T & MovedItem {
  const move = moves(day).get(key);
  if (!move) return { ...item, moved: false };
  const scheduledTime = String(item.time ?? "");
  if (move.date && move.date !== date)
    return {
      ...item,
      scheduledTime,
      moved: true,
      movedAway: true,
      movedToDate: move.date,
      movedToTime: move.time,
    };
  return { ...item, time: move.time, scheduledTime, moved: true };
}

type Schedule = LegacyEntry & { time?: unknown };
type PlanState = {
  entries: LegacyState["entries"];
  recurringSupps: Record<string, Schedule>;
  recurringGym: Record<string, Schedule>;
  recurringMeals?: Record<string, Schedule>;
};
export type PlanType = keyof typeof PLAN_CATEGORY;

/** One row of a day's Plan. */
export type PlanRow = {
  type: PlanType;
  key: string;
  // The day the item belongs to: the day shown, or for an item moved in
  // from another day, that day. Its done/skipped mark lives there.
  scheduledDate: string;
  // Unique per row, since a daily item moved in from yesterday can sit
  // next to today's own one.
  rowId: string;
  item: Schedule & MovedItem & { fromDate?: string };
  done: boolean;
  failed: boolean;
};

const PLAN_SCHEDULES = {
  supplement: "recurringSupps",
  gym: "recurringGym",
  meal: "recurringMeals",
} as const;

/**
 * Everything on one day's Plan, sorted by time: the items scheduled that
 * day (including ones moved away to another day, which stay listed there),
 * plus items moved in from other days.
 */
export function planForDay(
  state: PlanState,
  date: string,
  isScheduled: (schedule: Schedule, date: string) => boolean,
): PlanRow[] {
  const status = (day: string, key: string) => ({
    done: ((state.entries[day]?.dueDismissed ?? []) as string[]).includes(key),
    failed: ((state.entries[day]?.failedRecurring ?? []) as string[]).includes(
      key,
    ),
  });
  const rows: PlanRow[] = [];
  for (const type of Object.keys(PLAN_SCHEDULES) as PlanType[]) {
    for (const schedule of Object.values(state[PLAN_SCHEDULES[type]] ?? {})) {
      if (!isScheduled(schedule, date)) continue;
      const key = planKey(type, schedule.id);
      rows.push({
        type,
        key,
        scheduledDate: date,
        rowId: schedule.id,
        item: onDay(schedule, key, state.entries[date], date),
        ...status(date, key),
      });
    }
  }
  for (const [fromDate, day] of Object.entries(state.entries)) {
    if (fromDate === date) continue;
    for (const [key, move] of moves(day)) {
      if (move.date !== date) continue;
      const type = (Object.keys(PLAN_SCHEDULES) as PlanType[])
        .filter((t) => key.startsWith(PLAN_PREFIX[PLAN_CATEGORY[t]]))
        .sort(
          (a, b) =>
            PLAN_PREFIX[PLAN_CATEGORY[b]].length -
            PLAN_PREFIX[PLAN_CATEGORY[a]].length,
        )[0];
      if (!type) continue;
      const id = key.slice(PLAN_PREFIX[PLAN_CATEGORY[type]].length);
      const schedule = state[PLAN_SCHEDULES[type]]?.[id];
      if (!schedule) continue;
      rows.push({
        type,
        key,
        scheduledDate: fromDate,
        rowId: `${id}@${fromDate}`,
        item: {
          ...schedule,
          time: move.time,
          scheduledTime: String(schedule.time ?? ""),
          moved: true,
          fromDate,
        },
        ...status(fromDate, key),
      });
    }
  }
  return rows.sort((a, b) =>
    String(a.item.time ?? "").localeCompare(String(b.item.time ?? "")),
  );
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
  category: PlanCategory,
): string | null {
  const field = LOG_FIELD[category];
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
  category: PlanCategory,
  time: string,
  notes: string,
  // When a missed dose is taken on another day, the scheduled day is still
  // the one marked done, but the log lands on the day it was actually taken.
  // The done key must not go on logDate, or a daily item's own dose there
  // would be ticked off too.
  logDate: string = date,
): LegacyState["entries"] {
  const day = entries[date] ?? {};
  const key = `${PLAN_PREFIX[category]}${schedule.id}`;
  const dismissed = (day.dueDismissed ?? []) as string[];
  if (dismissed.includes(key)) return entries;
  const id = crypto.randomUUID();
  const log = {
    id,
    [LOG_FIELD[category]]: schedule.name,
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
