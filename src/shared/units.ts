export const weightUnits = ["kg", "lbs"] as const;
export type WeightUnit = (typeof weightUnits)[number];

const KG_PER_LB = 0.45359237;

/** Weight is always stored in kg; this only affects how it's shown and typed. */
export function formatWeight(kg: number, unit: WeightUnit): string {
  const value = unit === "lbs" ? kg / KG_PER_LB : kg;
  return `${Math.round(value * 10) / 10} ${unit}`;
}

/** Converts a value the person typed, in their preferred unit, to kg for storage. */
export function toKg(value: number, unit: WeightUnit): number {
  return Math.round((unit === "lbs" ? value * KG_PER_LB : value) * 100) / 100;
}

/** The same kg value, rounded for display in an editable input (no unit suffix). */
export function weightInputValue(kg: number, unit: WeightUnit): number {
  const value = unit === "lbs" ? kg / KG_PER_LB : kg;
  return Math.round(value * 10) / 10;
}

/** Combines hours/minutes typed separately into decimal hours for storage. */
export function hoursMinutesToDecimal(hours: number, minutes: number): number {
  return Math.round((hours || 0) * 60 + (minutes || 0)) / 60;
}

/** Splits stored decimal hours back into whole hours and minutes for editing. */
export function decimalToHoursMinutes(decimal: number): {
  hours: number;
  minutes: number;
} {
  const totalMinutes = Math.round((decimal || 0) * 60);
  return { hours: Math.floor(totalMinutes / 60), minutes: totalMinutes % 60 };
}
