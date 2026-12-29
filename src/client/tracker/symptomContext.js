import { instant } from "../../shared/model";

/** What a symptom can relate to; its context lines follow this choice. */
export const RELATIONS = [
  { key: "food", icon: "🍎", label: "Food" },
  { key: "activity", icon: "🤸", label: "Activity" },
  { key: "pills", icon: "💊", label: "Pills" },
  { key: "journal", icon: "📔", label: "Journal" },
];
const KEYS = RELATIONS.map((relation) => relation.key);

/**
 * What a symptom relates to, from settings' symptomLinks (by lower-cased
 * name). Unset — every symptom before this existed, and any not on the
 * list — means food, as before.
 */
export function linksFor(symptomLinks, name) {
  const saved =
    symptomLinks?.[
      String(name || "")
        .trim()
        .toLowerCase()
    ];
  return Array.isArray(saved)
    ? KEYS.filter((key) => saved.includes(key))
    : ["food"];
}

/** symptomLinks with one symptom's relations set (kept to listed names). */
export function withLinks(symptomLinks, symptoms, name, links) {
  const names = new Set(symptoms.map((s) => s.trim().toLowerCase()));
  const next = Object.fromEntries(
    Object.entries(symptomLinks || {}).filter(([key]) => names.has(key)),
  );
  next[String(name).trim().toLowerCase()] = KEYS.filter((key) =>
    links.includes(key),
  );
  return next;
}

/** "35m" under an hour, otherwise to the nearest half hour: "2.5 hrs". */
export function agoLabel(ms) {
  const minutes = Math.max(0, Math.floor(ms / 60000));
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.round((minutes / 60) * 2) / 2;
  return `${Number.isInteger(hours) ? hours : hours.toFixed(1)} hrs`;
}

/**
 * The lines added to a symptom's notes for what it relates to, relative to
 * now: meals (and a running fast), activities, pills, journal entries.
 * Each kind lists what
 * was logged today before now, or else the most recent earlier one — but
 * only within a while: 24 hours for meals and pills, 48 for activities and
 * journal entries (their effects can show up the next day).
 *
 * @param {Record<string, any>} entries
 * @param {{ related: string[], dateKey: string, timezone: string,
 *   nowMs?: number, fastStartMs?: number | null }} options
 */
export function contextLines(
  entries,
  { related, dateKey, timezone, nowMs = Date.now(), fastStartMs = null },
) {
  const lines = [];
  const when = (day, entry, field) => {
    const time = String(entry[field] || "");
    if (!/^\d{2}:\d{2}$/.test(time)) return null;
    try {
      return instant(day, time, String(entry.timezone || timezone));
    } catch {
      return null;
    }
  };
  // Today's logged items of a category that already happened, else the
  // latest earlier one; each with when it ended (until, or its time).
  const recent = (category, windowHours) => {
    const since = nowMs - windowHours * 3600000;
    const items = (day) =>
      (entries?.[day]?.[category] || [])
        .map((entry) => {
          const start = when(day, entry, "time");
          const until = when(day, entry, "until");
          return {
            entry,
            start,
            end:
              until !== null && until > start ? Math.min(until, nowMs) : start,
          };
        })
        .filter(
          ({ start, end }) => start !== null && start <= nowMs && end >= since,
        )
        .sort((a, b) => a.start - b.start);
    const today = items(dateKey);
    if (today.length) return today;
    const earlier = Object.keys(entries || {})
      .filter((day) => day < dateKey)
      .sort()
      .reverse();
    for (const day of earlier) {
      const found = items(day);
      if (found.length) return [found[found.length - 1]];
    }
    return [];
  };
  const line = (icon, item, text) =>
    `${icon} ${agoLabel(nowMs - item.end)} ago${text ? ` (${text})` : ""}`;
  if (related.includes("food")) {
    if (fastStartMs !== null)
      lines.push(`⌛ Fasting for ${agoLabel(nowMs - fastStartMs)}`);
    for (const item of recent("food", 24))
      lines.push(line("🥕", item, item.entry.note));
  }
  if (related.includes("activity"))
    for (const item of recent("gym", 48))
      lines.push(line("🤸", item, item.entry.activity));
  if (related.includes("pills"))
    for (const item of recent("supplements", 24))
      lines.push(line("💊", item, item.entry.name));
  if (related.includes("journal"))
    for (const item of recent("journal", 48))
      lines.push(line("📔", item, item.entry.text));
  return lines;
}
