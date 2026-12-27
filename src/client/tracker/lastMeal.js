import { instant } from "../../shared/model";

/**
 * When the last meal eaten so far ended: its "until" when it has one,
 * otherwise its start time. Meals logged for later are left out. Returns a
 * timestamp in ms, or null when no meal has been logged.
 */
export function lastMealEnd(entries, { timezone, nowMs = Date.now() }) {
  let latest = null;
  for (const [day, dayEntries] of Object.entries(entries || {}))
    for (const entry of dayEntries?.food || []) {
      const zone = String(entry.timezone || timezone);
      const at = (time) => {
        if (!/^\d{2}:\d{2}$/.test(String(time || ""))) return null;
        try {
          return instant(day, time, zone);
        } catch {
          return null;
        }
      };
      const start = at(entry.time);
      if (start === null || start > nowMs) continue;
      const until = at(entry.until);
      const end = until !== null && until > start ? until : start;
      const ended = Math.min(end, nowMs);
      if (latest === null || ended > latest) latest = ended;
    }
  return latest;
}

/** "1h 25m", "25m", or "26h 5m" for a stretch of time in ms. */
export function hoursMinutes(ms) {
  const minutes = Math.max(0, Math.floor(ms / 60000));
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h}h ${m}m` : `${m}m`;
}
