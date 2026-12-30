import { expect, test } from "bun:test";
import { cleanSteps, visitInstructions } from "../../src/server/visit-papers";
import { mergeSteps, stepsFromText } from "../../src/client/tracker/NextSteps";

test("steps from the reader are trimmed, de-duplicated and capped", () => {
  expect(
    cleanSteps([
      "• Start physical therapy",
      "1. Check insurance coverage",
      "start physical therapy",
      "   ",
      ...Array.from({ length: 20 }, (_, i) => `Step ${i}`),
    ]),
  ).toEqual([
    "Start physical therapy",
    "Check insurance coverage",
    ...Array.from({ length: 10 }, (_, i) => `Step ${i}`),
  ]);
  expect(cleanSteps(["x".repeat(400)])[0]).toHaveLength(300);
});

test("the reader is told to leave personal details out", () => {
  const text = visitInstructions();
  for (const detail of [
    "Social Security numbers",
    "insurance group or subscriber IDs",
    "date of birth",
  ])
    expect(text).toContain(detail);
});

test("a re-read replaces steps, unless they were edited by hand", () => {
  const read = ["Start PT", "Book a follow-up"];
  expect(mergeSteps({ nextSteps: ["Old step"] }, read)).toEqual(read);
  expect(
    mergeSteps(
      { nextSteps: ["My own step", "start pt"], nextStepsEdited: true },
      read,
    ),
  ).toEqual(["My own step", "start pt", "Book a follow-up"]);
  expect(mergeSteps(undefined, read)).toEqual(read);
});

test("steps typed one per line drop bullets and blank lines", () => {
  expect(stepsFromText("- Start PT\n\n• Call the office \n")).toEqual([
    "Start PT",
    "Call the office",
  ]);
});
