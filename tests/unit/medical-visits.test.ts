import { describe, expect, test } from "bun:test";
import {
  addMonths,
  nextWindowText,
  nextYearly,
  splitVisits,
  upcomingVisits,
  whenLabel,
  windowChip,
  windowLabel,
  windowNote,
  windowState,
} from "../../src/client/tracker/visitDates";
import { validateRow } from "../../src/shared/model";

const today = "2026-12-30";

describe("medical visits", () => {
  test("booked visits read relative to today", () => {
    expect(whenLabel({ date: "2026-12-30" }, today)).toBe("Today");
    expect(whenLabel({ date: "2026-12-31" }, today)).toBe("Tomorrow");
    expect(whenLabel({ date: "2027-01-04" }, today)).toBe("Mon");
    expect(whenLabel({ date: "2027-01-14" }, today)).toBe("Thu · in 15 days");
    expect(whenLabel({ date: "2026-12-28" }, today)).toBe(
      "Dec 28 · did it happen?",
    );
    expect(whenLabel({ date: "2027-01-14" }, today, "2:00 PM")).toBe(
      "Thu · 2:00 PM · in 15 days",
    );
    expect(whenLabel({ date: "2026-12-31" }, today, "10:30 AM")).toBe(
      "Tomorrow · 10:30 AM",
    );
  });

  test("due windows: labels, chips and where today falls", () => {
    const annual = { dueFrom: "2027-01", dueTo: "2027-02" };
    expect(windowLabel(annual, today)).toBe("Jan – Feb 2027");
    expect(windowLabel(annual, "2027-01-05")).toBe("Jan – Feb");
    expect(windowLabel({ dueFrom: "2027-11" }, today)).toBe("Nov 2027");
    expect(windowLabel({ dueFrom: "2027-12", dueTo: "2028-01" }, today)).toBe(
      "Dec 2027 – Jan 2028",
    );
    expect(windowChip(annual, today)).toEqual({ top: "DUE", text: "Jan–Feb" });
    expect(windowChip({ dueFrom: "2027-11" }, today)).toEqual({
      top: "DUE",
      text: "Nov '27",
    });
    expect(windowState(annual, today)).toBe("before");
    expect(windowNote(annual, today)).toBe("Window opens in 2 days");
    expect(windowState(annual, "2027-02-10")).toBe("due");
    const bloodWork = { dueFrom: "2026-10", dueTo: "2026-11" };
    expect(windowState(bloodWork, today)).toBe("overdue");
    expect(windowChip(bloodWork, today).top).toBe("WAS DUE");
    expect(windowNote(bloodWork, today)).toBe("Overdue · not booked yet");
    expect(windowNote({ dueFrom: "2027-11" }, today)).toBe("Due Nov 2027");
  });

  test("lists: booked soonest first, Home shows the next 7 days and open past ones", () => {
    const visits = {
      a: { id: "a", name: "Dentist", date: "2027-01-14", time: "14:00" },
      b: { id: "b", name: "Knee", date: "2026-12-31", time: "10:30" },
      c: { id: "c", name: "Annual", dueFrom: "2027-01", dueTo: "2027-02" },
      d: { id: "d", name: "Blood work", dueFrom: "2026-10" },
      e: { id: "e", name: "PT", date: "2027-01-06" },
      f: { id: "f", name: "Missed", date: "2026-12-20" },
    };
    const { scheduled, toSchedule } = splitVisits(visits);
    expect(scheduled.map((v) => v.id)).toEqual(["f", "b", "e", "a"]);
    expect(toSchedule.map((v) => v.id)).toEqual(["d", "c"]);
    expect(upcomingVisits(visits, today).map((v) => v.id)).toEqual([
      "f",
      "b",
      "e",
    ]);
  });

  test("a yearly visit comes back a year on, in the same months", () => {
    expect(addMonths("2027-12", 1)).toBe("2028-01");
    const fromWindow = nextYearly({
      name: "Annual primary care",
      date: "2027-02-03",
      dueFrom: "2027-01",
      dueTo: "2027-02",
      yearly: true,
      notes: "Dr. Kim",
    });
    expect(fromWindow).toEqual({
      name: "Annual primary care",
      yearly: true,
      dueFrom: "2028-01",
      dueTo: "2028-02",
      notes: "Dr. Kim",
    });
    expect(nextWindowText(fromWindow)).toBe("Jan – Feb 2028");
    const fromDate = nextYearly({ name: "Eye exam", date: "2026-11-27" });
    expect(fromDate).toEqual({
      name: "Eye exam",
      yearly: true,
      dueFrom: "2027-11",
    });
    expect(nextWindowText(fromDate)).toBe("Nov 2027");
  });

  test("visits are saved as medical schedules, booked or due between two months", () => {
    const row = (data: Record<string, unknown>) => ({
      id: crypto.randomUUID(),
      kind: "schedule" as const,
      date: null,
      category: "medical",
      revision: 0,
      data,
    });
    expect(() =>
      validateRow(row({ name: "Knee", date: "2026-12-31", time: "10:30" })),
    ).not.toThrow();
    expect(() =>
      validateRow(
        row({
          name: "Annual",
          dueFrom: "2027-01",
          dueTo: "2027-02",
          yearly: true,
        }),
      ),
    ).not.toThrow();
    // Needs a date or a month; a time needs a date; the window runs forward.
    expect(() => validateRow(row({ name: "Nothing" }))).toThrow();
    expect(() =>
      validateRow(row({ name: "Odd", dueFrom: "2027-01", time: "10:00" })),
    ).toThrow();
    expect(() =>
      validateRow(row({ name: "Back", dueFrom: "2027-03", dueTo: "2027-01" })),
    ).toThrow();
    expect(() =>
      validateRow(row({ name: "Bad month", dueFrom: "2027-13" })),
    ).toThrow();
    // Pills keep their own shape.
    expect(() =>
      validateRow({
        ...row({ name: "Knee", date: "2026-12-31" }),
        category: "supplements",
      }),
    ).toThrow();
  });
});
