import { z } from "zod";
import { weightUnits } from "./units";
import { MAX_NEXT_STEP_TEXT, MAX_NEXT_STEPS, MAX_PHOTO_NOTES } from "./limits";
import { Temporal } from "@js-temporal/polyfill";

export const kinds = [
  "entry",
  "schedule",
  "checklist",
  "settings",
  "fast",
] as const;
export const shareRoles = ["viewer", "editor"] as const;
export type ShareRole = (typeof shareRoles)[number];
export const categories = [
  "supplements",
  "symptoms",
  "food",
  "gym",
  "medical",
  "weight",
  "vitals",
  "sleep",
  "journal",
  "timezone",
] as const;
/** Checklist key marking that today's weigh-in was skipped. */
export const WEIGHT_CHECKLIST_KEY = "weight";
export const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    try {
      Temporal.PlainDate.from(value);
      return true;
    } catch {
      return false;
    }
  }, "Invalid calendar date");
export const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const text = z.string().max(10000);
const optionalTime = z
  .union([timeSchema, z.literal(""), z.literal("No time set")])
  .optional();
const positive = z.coerce.number().positive().max(1000);
/** A person's typical symptoms: short, distinct names, at most twenty. */
export const typicalSymptomsSchema = z
  .array(z.string().trim().min(1).max(60))
  .max(20)
  .refine(
    (names) =>
      new Set(names.map((name) => name.toLowerCase())).size === names.length,
    "Each typical symptom can only be listed once",
  );
// The cards a Home can show, in their usual order.
export const HOME_CARDS = [
  "fasting",
  "weight",
  "upcoming",
  "today",
  "vitals",
  "sleep",
] as const;
export type HomeCard = (typeof HOME_CARDS)[number];
const homeCardList = z
  .array(z.enum(HOME_CARDS))
  .max(HOME_CARDS.length)
  .refine((cards) => new Set(cards).size === cards.length, "Listed twice");
// Settings fields someone with edit access may change on a shared account.
export const SHARED_EDITABLE_SETTINGS = [
  "typicalSymptoms",
  "homeCards",
] as const;
export const settingsSchema = z
  .object({
    targetWeight: z.union([positive, z.literal("")]),
    // Absent on settings saved before this field existed — falls back to kg.
    weightUnit: z.enum(weightUnits).optional(),
    fastingGoalHours: z.coerce.number().positive().max(168),
    fastingStartTime: timeSchema,
    // Absent on settings saved before this field existed — falls back to
    // shown, same as unchecked.
    hideFastingCard: z.boolean().optional(),
    hideWeightCard: z.boolean().optional(),
    hideVitalsCard: z.boolean().optional(),
    hideSleepCard: z.boolean().optional(),
    // Symptoms the person watches regularly, offered as one-tap choices
    // when logging a symptom. Absent until a list is first saved.
    typicalSymptoms: typicalSymptomsSchema.optional(),
    // What each typical symptom relates to (by lower-cased name), choosing
    // the context lines added when it's logged. Unset means food.
    symptomLinks: z
      .record(
        z.string().max(60),
        z.array(z.enum(["food", "activity", "pills", "journal"])).max(4),
      )
      .refine((links) => Object.keys(links).length <= 20, "Too many symptoms")
      .optional(),
    // Which cards Home shows, and in what order. Absent means every card,
    // in the usual order (Do not track still hides its own card).
    homeCards: z
      .object({ order: homeCardList, hidden: homeCardList })
      .strict()
      .optional(),
    // One's height in cm, kept once for the doctor's questions.
    heightCm: z.number().min(50).max(250).optional(),
    // Standing notes for reading one's own food photos ("a milky coffee with
    // latte art is my oat milk cappuccino"), sent with every photo read.
    photoNotes: z.string().max(MAX_PHOTO_NOTES).optional(),
    // Piped so the length check short-circuits: chaining .refine() after
    // .max() still runs the refinement, and resolving a multi-megabyte zone
    // name costs hundreds of milliseconds of blocking CPU. Longest real IANA
    // identifier is well under this bound.
    timezone: z
      .string()
      .max(64)
      .pipe(
        z.string().refine((value) => {
          try {
            Temporal.Now.zonedDateTimeISO(value);
            return true;
          } catch {
            return false;
          }
        }, "Invalid timezone"),
      ),
  })
  .strict();
export const defaults = {
  targetWeight: "",
  weightUnit: "kg",
  fastingGoalHours: 16,
  fastingStartTime: "16:00",
  hideFastingCard: false,
  hideWeightCard: false,
  hideVitalsCard: false,
  hideSleepCard: false,
  timezone: "UTC",
};
// Absent on entries logged before this field existed, and on any entry with
// no time of day set — those fall back to the account's current timezone
// setting when their elapsed-time math needs a zone.
const entryTimezone = settingsSchema.shape.timezone.optional();
/** An optional "until" time must come after the entry's own time. */
export function untilAfterStart(entry: { time?: string; until?: string }) {
  const timed = (value?: string) =>
    typeof value === "string" && /^\d{2}:\d{2}$/.test(value);
  return (
    !timed(entry.until) || !timed(entry.time) || entry.until! > entry.time!
  );
}
const untilMessage = {
  message: "The until time has to be after the start time",
  path: ["until"],
};
const entrySchemas = {
  supplements: z
    .object({
      name: text.min(1),
      time: optionalTime,
      notes: text.optional(),
      timestamp: text.optional(),
      timezone: entryTimezone,
    })
    .strict(),
  symptoms: z
    .object({
      symptom: text.min(1),
      level: z.coerce.number().int().min(1).max(5),
      time: optionalTime,
      notes: text.optional(),
      timestamp: text.optional(),
      timezone: entryTimezone,
    })
    .strict(),
  food: z
    .object({
      // Trimmed so a keyboard's auto-inserted trailing space (common after
      // word completion or dictation) doesn't get baked into a saved entry,
      // where it'd otherwise have to be deleted by hand before editing it.
      note: text.trim().min(1),
      time: optionalTime,
      // When the meal ended, for one that took a while; optional.
      until: optionalTime,
      notes: text.optional(),
      timestamp: text.optional(),
      timezone: entryTimezone,
    })
    .strict()
    .refine(untilAfterStart, untilMessage),
  gym: z
    .object({
      activity: text.min(1),
      time: optionalTime,
      notes: text.optional(),
      timestamp: text.optional(),
      timezone: entryTimezone,
    })
    .strict(),
  medical: z
    .object({
      event: text.min(1),
      time: optionalTime,
      notes: text.optional(),
      timestamp: text.optional(),
      timezone: entryTimezone,
      // 📋 Next steps read from the visit's photos (and maybe edited).
      nextSteps: z
        .array(z.string().min(1).max(MAX_NEXT_STEP_TEXT))
        .max(MAX_NEXT_STEPS)
        .optional(),
      // Edited by hand: a re-read adds below them instead of replacing.
      nextStepsEdited: z.boolean().optional(),
    })
    .strict(),
  weight: z
    .object({
      weight: positive,
      target: z.union([positive, z.literal("")]).optional(),
      time: optionalTime,
      timestamp: text.optional(),
      timezone: entryTimezone,
    })
    .strict(),
  vitals: z
    .object({
      systolic: positive,
      diastolic: positive,
      pulse: z.union([positive, z.literal("")]).optional(),
      time: optionalTime,
      notes: text.optional(),
      timestamp: text.optional(),
      timezone: entryTimezone,
    })
    .strict(),
  sleep: z
    .object({
      totalHours: positive,
      deepHours: z.union([positive, z.literal("")]).optional(),
      remHours: z.union([positive, z.literal("")]).optional(),
      time: optionalTime,
      notes: text.optional(),
      timestamp: text.optional(),
      timezone: entryTimezone,
    })
    .strict(),
  // Anything that isn't one of the readings above: a remark, or something
  // that happened, optionally over a stretch of time (a nap, 4-5 PM).
  journal: z
    .object({
      text: text.trim().min(1),
      time: optionalTime,
      until: optionalTime,
      timestamp: text.optional(),
      timezone: entryTimezone,
    })
    .strict()
    .refine(untilAfterStart, untilMessage),
  // Auto-logged whenever the account's timezone setting changes, so past
  // elapsed-time math near the switch can be understood in context. Not
  // user-editable; "timezone" here is the field's own payload (the new
  // zone), separate from the generic per-entry `timezone` other categories
  // carry, which this category has no use for.
  timezone: z
    .object({
      from: settingsSchema.shape.timezone,
      to: settingsSchema.shape.timezone,
      time: optionalTime,
      timestamp: text.optional(),
    })
    .strict(),
};
export const scheduleSchema = z
  .object({
    name: text.min(1),
    time: timeSchema,
    frequency: z.enum(["daily", "weekly"]),
    dayOfWeek: z.coerce.number().int().min(0).max(6).optional(),
    // Absent on schedules created before this field existed — treated as
    // having no creation-date floor, so they still apply to all past dates.
    createdDate: dateSchema.optional(),
  })
  .strict()
  .refine(
    (v) => v.frequency !== "weekly" || v.dayOfWeek !== undefined,
    "Weekly schedules require a weekday",
  );
/** A month, "2027-01", for when a visit is due but not booked yet. */
export const monthSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Month must look like 2027-01");
/**
 * A planned medical visit: booked (a date, maybe a time) or still to be
 * scheduled (due between two months). Kept as a schedule row with the
 * "medical" category; "yearly" brings it back a year after it's done.
 */
export const visitSchema = z
  .object({
    name: text.min(1).max(200),
    date: dateSchema.optional(),
    time: timeSchema.optional(),
    dueFrom: monthSchema.optional(),
    dueTo: monthSchema.optional(),
    yearly: z.boolean().optional(),
    notes: text.max(2000).optional(),
  })
  .strict()
  .refine(
    (v) => v.date !== undefined || v.dueFrom !== undefined,
    "A visit needs a date or the month it's due",
  )
  .refine(
    (v) => v.time === undefined || v.date !== undefined,
    "A visit's time needs a date",
  )
  .refine(
    (v) =>
      v.dueTo === undefined ||
      (v.dueFrom !== undefined && v.dueTo >= v.dueFrom),
    "The due window must end after it starts",
  );
export const fastSchema = z
  .object({
    startTimestampMs: z.number().int().nonnegative(),
    endTimestampMs: z.number().int().nonnegative().nullable(),
    timezone: settingsSchema.shape.timezone,
    inferred: z.boolean().optional(),
  })
  .strict()
  .refine((v) => {
    try {
      dateSchema.parse(localDate(v.startTimestampMs, v.timezone));
      if (v.endTimestampMs !== null)
        dateSchema.parse(localDate(v.endTimestampMs, v.timezone));
      return true;
    } catch {
      return false;
    }
  }, "Fast timestamps must fit the tracker calendar")
  .refine(
    (v) => v.endTimestampMs === null || v.endTimestampMs >= v.startTimestampMs,
    "Fast must end after it starts",
  );
export const rowSchema = z
  .object({
    id: z.uuid(),
    kind: z.enum(kinds),
    date: dateSchema.nullable(),
    category: z.string().max(32).nullable(),
    data: z.record(z.string(), z.unknown()),
    revision: z.number().int().nonnegative(),
    // Read-only: the email of whoever added this on the owner's behalf via
    // editor-role sharing, present only on rows returned by the server.
    // Never read from a client-submitted operation — the server always
    // stamps attribution itself from the authenticated session.
    createdByEmail: z.string().nullable().optional(),
  })
  .strict();
export type Row = z.infer<typeof rowSchema>;
export type Kind = Row["kind"];
export const operationSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("put"), row: rowSchema }).strict(),
  z
    .object({
      action: z.literal("delete"),
      kind: z.enum(kinds),
      id: z.uuid(),
      revision: z.number().int().positive(),
    })
    .strict(),
]);
export type Operation = z.infer<typeof operationSchema>;
// Bound the collection before validating its contents. Zod applies array
// length checks after parsing every element, so validating first lets an
// in-limit body allocate an issue per rejected operation.
export const commitSchema = z
  .object({
    operations: z
      .array(z.unknown())
      .min(1)
      .max(1000)
      .pipe(z.array(operationSchema)),
  })
  .strict();
export type Snapshot = { rows: Row[] };

export function validateRow(input: Row): Row {
  const row = rowSchema.parse(input);
  let data: Record<string, unknown>;
  switch (row.kind) {
    case "entry": {
      const category = z.enum(categories).parse(row.category);
      dateSchema.parse(row.date);
      data = entrySchemas[category].parse(row.data);
      break;
    }
    case "schedule":
      z.enum(["supplements", "gym", "food", "medical"]).parse(row.category);
      z.null().parse(row.date);
      data =
        row.category === "medical"
          ? visitSchema.parse(row.data)
          : scheduleSchema.parse(row.data);
      break;
    case "checklist":
      dateSchema.parse(row.date);
      z.null().parse(row.category);
      data = z
        .object({
          key: z
            .string()
            .refine(
              (key) =>
                key === WEIGHT_CHECKLIST_KEY ||
                (/^(recurring-gym|recurring-meal|recurring|logged)-/.test(
                  key,
                ) &&
                  z
                    .uuid()
                    .safeParse(
                      key.replace(
                        /^(recurring-gym|recurring-meal|recurring|logged)-/,
                        "",
                      ),
                    ).success),
              "Checklist key must end in a UUID",
            ),
          done: z.boolean(),
          failed: z.boolean(),
          // A planned item moved to another time for this day only.
          movedTo: timeSchema.optional(),
          // ...and to another day, when it isn't its own.
          movedToDate: dateSchema.optional(),
        })
        .strict()
        .parse(row.data);
      break;
    case "settings":
      z.null().parse(row.date);
      z.null().parse(row.category);
      data = settingsSchema.parse(row.data);
      break;
    case "fast":
      z.null().parse(row.category);
      data = fastSchema.parse(row.data);
      row.date =
        data.endTimestampMs === null
          ? null
          : localDate(Number(data.endTimestampMs), String(data.timezone));
      break;
  }
  return { ...row, data };
}

export function localDate(ms: number, timezone: string): string {
  return Temporal.Instant.fromEpochMilliseconds(ms)
    .toZonedDateTimeISO(timezone)
    .toPlainDate()
    .toString();
}
export function localTime(ms: number, timezone: string): string {
  return Temporal.Instant.fromEpochMilliseconds(ms)
    .toZonedDateTimeISO(timezone)
    .toPlainTime()
    .toString()
    .slice(0, 5);
}
export function instant(date: string, time: string, timezone: string): number {
  return Temporal.PlainDate.from(date)
    .toPlainDateTime(Temporal.PlainTime.from(time))
    .toZonedDateTime(timezone, { disambiguation: "compatible" })
    .epochMilliseconds;
}
export function previousDate(date: string): string {
  return Temporal.PlainDate.from(date).subtract({ days: 1 }).toString();
}
export function fastHours(start: number, end: number): number {
  return Math.max(0, end - start) / 3600000;
}
export function scheduledOn(
  schedule: {
    frequency?: string;
    dayOfWeek?: string | number;
    createdDate?: string;
  },
  date: string,
): boolean {
  if (schedule.createdDate && date < schedule.createdDate) return false;
  return (
    schedule.frequency !== "weekly" ||
    Temporal.PlainDate.from(date).dayOfWeek % 7 === Number(schedule.dayOfWeek)
  );
}
/** Formats a bounded prefix of a validation failure. A rejected collection can
 * carry one issue per element, so the joined text is never allowed to scale
 * with the request. */
export const MAX_REPORTED_ISSUES = 20;
export function formatIssues(error: z.ZodError): string {
  const shown = error.issues
    .slice(0, MAX_REPORTED_ISSUES)
    .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
    .join("; ");
  const hidden = error.issues.length - MAX_REPORTED_ISSUES;
  return hidden > 0 ? `${shown}; and ${hidden} more problems` : shown;
}
export class JsonDepthError extends Error {}
export function canonical(value: unknown, depth = 0): string {
  if (depth > 32)
    throw new JsonDepthError("JSON exceeds the 32-level nesting limit");
  if (Array.isArray(value))
    return `[${value.map((v) => canonical(v, depth + 1)).join(",")}]`;
  if (value && typeof value === "object")
    return `{${Object.entries(value)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${JSON.stringify(k)}:${canonical(v, depth + 1)}`)
      .join(",")}}`;
  return JSON.stringify(value);
}
