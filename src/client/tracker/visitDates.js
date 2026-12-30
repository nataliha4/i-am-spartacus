import { Temporal } from "@js-temporal/polyfill";

// Planned medical visits: booked ones have a date (and maybe a time); the
// rest are "to schedule", due between two months ("2027-01".."2027-02").

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** How many days from `today` to `date` (negative when it's past). */
export function daysUntil(date, today) {
  return Temporal.PlainDate.from(today).until(Temporal.PlainDate.from(date), {
    largestUnit: "days",
  }).days;
}

/** "2027-01" moved by `n` months. */
export function addMonths(month, n) {
  return Temporal.PlainYearMonth.from(month).add({ months: n }).toString();
}

/** "2026-12-31" → "Dec 31". */
export function shortDate(date) {
  const day = Temporal.PlainDate.from(date);
  return `${MONTHS[day.month - 1]} ${day.day}`;
}

/** The little calendar chip: { month: "DEC", day: "31" }. */
export function dateChip(date) {
  const day = Temporal.PlainDate.from(date);
  return { month: MONTHS[day.month - 1].toUpperCase(), day: String(day.day) };
}

/**
 * The due window in a few words: "Jan – Feb", "Nov", "Nov 2027" or
 * "Dec 2027 – Jan 2028". The year shows when it isn't this year.
 */
export function windowLabel(visit, today) {
  const thisYear = Number(today.slice(0, 4));
  const from = Temporal.PlainYearMonth.from(visit.dueFrom);
  const to = visit.dueTo ? Temporal.PlainYearMonth.from(visit.dueTo) : from;
  const name = (m, withYear) =>
    `${MONTHS[m.month - 1]}${withYear ? ` ${m.year}` : ""}`;
  if (from.equals(to)) return name(from, from.year !== thisYear);
  if (from.year === to.year)
    return `${name(from, false)} – ${name(to, to.year !== thisYear)}`;
  return `${name(from, true)} – ${name(to, true)}`;
}

/** The chip for a visit that isn't booked: { top: "DUE", text: "Jan–Feb" }. */
export function windowChip(visit, today) {
  const from = Temporal.PlainYearMonth.from(visit.dueFrom);
  const to = visit.dueTo ? Temporal.PlainYearMonth.from(visit.dueTo) : from;
  const thisYear = Number(today.slice(0, 4));
  const text = from.equals(to)
    ? `${MONTHS[from.month - 1]}${from.year !== thisYear ? ` '${String(from.year).slice(2)}` : ""}`
    : `${MONTHS[from.month - 1]}–${MONTHS[to.month - 1]}`;
  return {
    top: windowState(visit, today) === "overdue" ? "WAS DUE" : "DUE",
    text,
  };
}

/** "before" the window opens, "due" during it, "overdue" once it's passed. */
export function windowState(visit, today) {
  const month = today.slice(0, 7);
  if (month < visit.dueFrom) return "before";
  if (month > (visit.dueTo ?? visit.dueFrom)) return "overdue";
  return "due";
}

/** One line under an unbooked visit's name. */
export function windowNote(visit, today) {
  const state = windowState(visit, today);
  if (state === "overdue") return "Overdue · not booked yet";
  if (state === "due") return "Due now · not booked yet";
  const days = daysUntil(`${visit.dueFrom}-01`, today);
  if (days <= 31)
    return `Window opens in ${days} ${days === 1 ? "day" : "days"}`;
  return `Due ${windowLabel(visit, today)}`;
}

/**
 * When a booked visit is, relative to today: "Today", "Tomorrow", "Mon"
 * (this week), "Thu · in 15 days", or "Dec 28 · did it happen?" once past.
 * A time, when given, goes right after the day: "Thu · 2:00 PM · in 15 days".
 */
export function whenLabel(visit, today, time = "") {
  const at = time ? ` · ${time}` : "";
  const days = daysUntil(visit.date, today);
  if (days < 0) return `${shortDate(visit.date)}${at} · did it happen?`;
  if (days === 0) return `Today${at}`;
  if (days === 1) return `Tomorrow${at}`;
  const weekday = WEEKDAYS[Temporal.PlainDate.from(visit.date).dayOfWeek - 1];
  if (days <= 6) return `${weekday}${at}`;
  return `${weekday}${at} · in ${days} days`;
}

/** Booked visits soonest first, and the ones still to schedule. */
export function splitVisits(visits) {
  const all = Object.values(visits ?? {});
  const scheduled = all
    .filter((visit) => visit.date)
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        String(a.time ?? "99:99").localeCompare(String(b.time ?? "99:99")) ||
        String(a.name).localeCompare(String(b.name)),
    );
  const toSchedule = all
    .filter((visit) => !visit.date)
    .sort(
      (a, b) =>
        a.dueFrom.localeCompare(b.dueFrom) ||
        String(a.name).localeCompare(String(b.name)),
    );
  return { scheduled, toSchedule };
}

/** Booked visits for the Home screen: past ones still open, and the next week's. */
export function upcomingVisits(visits, today, days = 7) {
  return splitVisits(visits).scheduled.filter(
    (visit) => daysUntil(visit.date, today) <= days,
  );
}

/**
 * Next year's visit after a yearly one is done: back on "To schedule",
 * due in the same months a year on (its window, or the month it was in).
 * @param {{ name: string, date?: string, dueFrom?: string, dueTo?: string, notes?: string, yearly?: boolean }} visit
 */
export function nextYearly(visit) {
  const from = visit.dueFrom ?? String(visit.date).slice(0, 7);
  /** @type {{ name: string, yearly: boolean, dueFrom: string, dueTo?: string, notes?: string }} */
  const next = {
    name: visit.name,
    yearly: true,
    dueFrom: addMonths(from, 12),
  };
  if (visit.dueTo) next.dueTo = addMonths(visit.dueTo, 12);
  if (visit.notes) next.notes = visit.notes;
  return next;
}

/** "Jan 2028" or "Jan – Feb 2028": where next year's visit landed. */
export function nextWindowText(next) {
  const from = Temporal.PlainYearMonth.from(next.dueFrom);
  const to = next.dueTo ? Temporal.PlainYearMonth.from(next.dueTo) : from;
  if (from.equals(to)) return `${MONTHS[from.month - 1]} ${from.year}`;
  if (from.year === to.year)
    return `${MONTHS[from.month - 1]} – ${MONTHS[to.month - 1]} ${to.year}`;
  return `${MONTHS[from.month - 1]} ${from.year} – ${MONTHS[to.month - 1]} ${to.year}`;
}
