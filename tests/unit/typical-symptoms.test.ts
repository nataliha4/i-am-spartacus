import { expect, test } from "bun:test";
import { symptomColor } from "../../src/client/tracker/TypicalSymptoms";

test("a symptom's color comes from its name: the same on every visit", () => {
  expect(symptomColor("Bloating")).toBe(symptomColor("Bloating"));
  expect(symptomColor(" bloating ")).toBe(symptomColor("Bloating"));
  const colors = new Set(
    ["Bloating", "H", "Knee pain", "Fatigue", "Heartburn", "Headache"].map(
      (name) => symptomColor(name).bg,
    ),
  );
  // Different names spread across the palette rather than all sharing one.
  expect(colors.size).toBeGreaterThan(2);
});
