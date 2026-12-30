import { instant } from "./model";
import { formatWeight, type WeightUnit } from "./units";
import type { Day, LegacyEntry, LegacyState } from "./legacy";

const round1 = (value: number) => Math.round(value * 10) / 10;

type HistoryItem = {
  category: string;
  icon: string;
  label: string;
  time: string | null;
  // When it ended, for a meal or journal entry that took a while.
  until: string | null;
  detail: string;
  id: string;
  revision: number;
  addedByEmail: string | null;
  entry: LegacyEntry;
};
const timed = (entry: LegacyEntry) =>
  typeof entry.time === "string" && /^\d{2}:\d{2}$/.test(entry.time);
/** "4:00 PM – 5:00 PM" when an entry has an until time, else just its time. */
export function timeRangeLabel(
  time: string | null | undefined,
  until: string | null | undefined,
  format: (time: string) => string,
): string {
  if (!time) return "";
  return until ? `${format(time)} – ${format(until)}` : format(time);
}
export function latestByTime(entries: LegacyEntry[]): LegacyEntry | undefined {
  return entries.reduce<LegacyEntry | undefined>((latest, entry) => {
    const time = timed(entry) ? String(entry.time) : "";
    const latestTime = latest && timed(latest) ? String(latest.time) : "";
    return !latest || time >= latestTime ? entry : latest;
  }, undefined);
}
export function historyItems(
  day: Day,
  filters: string[],
  weightUnit: WeightUnit = "kg",
): HistoryItem[] {
  const result: HistoryItem[] = [];
  const push = (
    category: string,
    icon: string,
    entry: LegacyEntry,
    label: string,
    detail = String(entry.notes ?? ""),
  ) => {
    if (!filters.length || filters.includes(category))
      result.push({
        category,
        icon,
        label,
        detail,
        time: timed(entry) ? String(entry.time) : null,
        until:
          timed(entry) && typeof entry.until === "string" && entry.until
            ? entry.until
            : null,
        id: entry.id,
        revision: Number(entry._revision ?? 0),
        addedByEmail: (entry.addedByEmail as string | null) ?? null,
        entry,
      });
  };
  for (const [category, icon, field] of [
    ["supplements", "💊", "name"],
    ["food", "🍎", "note"],
    ["gym", "🤸", "activity"],
    ["medical", "⛑️", "event"],
    ["journal", "📔", "text"],
  ] as const) {
    for (const entry of (day[category] ?? []) as LegacyEntry[])
      push(category, icon, entry, String(entry[field]));
  }
  for (const entry of (day.symptoms ?? []) as LegacyEntry[])
    push("symptoms", "🤒", entry, `${entry.symptom} — Level ${entry.level}/5`);
  for (const entry of (day.weight ?? []) as LegacyEntry[])
    push(
      "weight",
      "⚖️",
      entry,
      `Weight: ${formatWeight(Number(entry.weight), weightUnit)}`,
      "",
    );
  for (const entry of (day.vitals ?? []) as LegacyEntry[])
    push(
      "vitals",
      "🩺",
      entry,
      `BP: ${entry.systolic}/${entry.diastolic}${entry.pulse ? ` · Pulse ${entry.pulse}` : ""}`,
    );
  for (const entry of (day.sleep ?? []) as LegacyEntry[])
    push(
      "sleep",
      "😴",
      entry,
      `Sleep: ${round1(Number(entry.totalHours))}h${entry.deepHours ? ` · Deep ${round1(Number(entry.deepHours))}h` : ""}${entry.remHours ? ` · REM ${round1(Number(entry.remHours))}h` : ""}`,
    );
  for (const entry of (day.fasting ?? []) as LegacyEntry[])
    push(
      "fasting",
      "⏳",
      { ...entry, time: entry.end },
      `Fasted ${clockLabel(String(entry.start))} – ${clockLabel(String(entry.end))}`,
      "",
    );
  return result.sort((a, b) =>
    a.time && b.time
      ? a.time.localeCompare(b.time)
      : a.time
        ? -1
        : b.time
          ? 1
          : 0,
  );
}
export type WeighInView = "morning" | "evening" | "both";
/**
 * Per day with a timed weigh-in: the morning reading (earliest before noon)
 * and the evening one (latest from noon), in stored kg, null when that half
 * of the day has none. Untimed readings can't be placed and are skipped.
 */
export function weighInSeries(
  entries: LegacyState["entries"],
  dates: string[],
): { dates: string[]; morning: (number | null)[]; evening: (number | null)[] } {
  const result = {
    dates: [] as string[],
    morning: [] as (number | null)[],
    evening: [] as (number | null)[],
  };
  for (const date of dates) {
    const readings = ((entries[date]?.weight ?? []) as LegacyEntry[])
      .filter(timed)
      .sort((a, b) => String(a.time).localeCompare(String(b.time)));
    if (!readings.length) continue;
    const mornings = readings.filter((entry) => String(entry.time) < "12:00");
    const evenings = readings.filter((entry) => String(entry.time) >= "12:00");
    result.dates.push(date);
    result.morning.push(mornings.length ? Number(mornings[0].weight) : null);
    result.evening.push(
      evenings.length ? Number(evenings[evenings.length - 1].weight) : null,
    );
  }
  return result;
}
/** Case-insensitive match on what the row shows: its name and its notes. */
export function matchesHistorySearch(
  item: { label: string; detail: string },
  query: string,
): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return `${item.label}\n${item.detail}`.toLowerCase().includes(needle);
}
function clockLabel(time: string): string {
  const [hour, minute] = time.split(":").map(Number);
  return `${hour % 12 || 12}:${String(minute).padStart(2, "0")} ${hour >= 12 ? "PM" : "AM"}`;
}
export function symptomFoodContext(
  entries: LegacyState["entries"],
  from: string,
  to: string,
  windowHours: number,
  minimumSeverity: number,
  timezone: string,
) {
  const foods = Object.entries(entries).flatMap(([date, day]) =>
    ((day.food ?? []) as LegacyEntry[]).filter(timed).map((food) => ({
      food,
      timestamp: instant(date, String(food.time), timezone),
    })),
  );
  return Object.keys(entries)
    .filter((date) => (!from || date >= from) && (!to || date <= to))
    .sort()
    .reverse()
    .flatMap((date) => {
      const symptoms = ((entries[date].symptoms ?? []) as LegacyEntry[])
        .filter(
          (entry) => timed(entry) && Number(entry.level) >= minimumSeverity,
        )
        .sort((a, b) => String(a.time).localeCompare(String(b.time)));
      if (!symptoms.length) return [];
      return [
        {
          date,
          symptomRows: symptoms.map((symptom) => {
            const timestamp = instant(date, String(symptom.time), timezone);
            return {
              symptom,
              precedingFoods: foods
                .map(({ food, timestamp: foodTime }) => ({
                  food,
                  diffMin: (timestamp - foodTime) / 60000,
                }))
                .filter(
                  (item) =>
                    item.diffMin >= 0 && item.diffMin <= windowHours * 60,
                )
                .sort((a, b) => a.diffMin - b.diffMin),
            };
          }),
        },
      ];
    });
}
/**
 * The most recent weigh-in on or before `today` (latest day, then latest
 * time), for telling a doctor one's current weight.
 */
export function latestWeighIn(
  entries: LegacyState["entries"],
  today: string,
): { date: string; kg: number } | undefined {
  const dates = Object.keys(entries)
    .filter((date) => date <= today && (entries[date]?.weight ?? []).length)
    .sort();
  for (const date of dates.reverse()) {
    const readings = (entries[date]?.weight ?? []) as LegacyEntry[];
    const latest = latestByTime(readings) ?? readings[readings.length - 1];
    const kg = Number(latest?.weight);
    if (Number.isFinite(kg) && kg > 0) return { date, kg };
  }
  return undefined;
}
