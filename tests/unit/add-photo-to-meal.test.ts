import { expect, test } from "bun:test";
import { mergeIntoMeal } from "../../src/client/tracker/AddPhotoToMeal";

const breakfast = {
  note: "Oat milk latte, roasted almonds",
  notes: "",
  time: "11:23",
};

test("food from a photo joins the meal's description and notes", () => {
  expect(
    mergeIntoMeal(
      breakfast,
      [{ note: "Fresh raspberries", notes: "possibly blackberries too" }],
      { now: "11:32", isToday: true },
    ),
  ).toEqual({
    note: "Oat milk latte, roasted almonds, fresh raspberries",
    notes: "possibly blackberries too",
    time: "11:23",
    until: "11:32",
  });
  // Names that aren't plain words keep their capitals.
  expect(
    mergeIntoMeal(breakfast, [{ note: "BLT sandwich" }], {
      now: "11:40",
      isToday: true,
    }).note,
  ).toBe("Oat milk latte, roasted almonds, BLT sandwich");
});

test("the until time only moves forward, and only for today's meal", () => {
  const later = { ...breakfast, until: "12:00" };
  expect(
    mergeIntoMeal(later, [{ note: "Tea" }], { now: "11:40", isToday: true })
      .until,
  ).toBe("12:00");
  expect(
    mergeIntoMeal(breakfast, [{ note: "Tea" }], {
      now: "11:40",
      isToday: false,
    }),
  ).not.toHaveProperty("until");
  // Now before the meal started (a meal logged for later): left alone.
  expect(
    mergeIntoMeal(breakfast, [{ note: "Tea" }], {
      now: "09:00",
      isToday: true,
    }),
  ).not.toHaveProperty("until");
});

test("an empty meal starts with the name as read", () => {
  expect(
    mergeIntoMeal(
      { note: "", notes: "", time: "13:10" },
      [{ note: "Grilled salmon, rice" }, { note: "Lemon water" }],
      { now: "13:10", isToday: false },
    ).note,
  ).toBe("Grilled salmon, rice, lemon water");
});
