const usesFeet = (weightUnit) => weightUnit === "lbs";

/** Whole feet and inches for a height in cm, rounding 5′ 11.6″ to 6′ 0″. */
export function feetInches(cm) {
  const total = Math.round(cm / 2.54);
  return { feet: Math.floor(total / 12), inches: total % 12 };
}

/** "5′ 6″" with lbs, "168 cm" with kg; "" when no height is saved. */
export function formatHeight(cm, weightUnit) {
  if (!cm) return "";
  if (!usesFeet(weightUnit)) return `${Math.round(cm)} cm`;
  const { feet, inches } = feetInches(cm);
  return `${feet}′ ${inches}″`;
}

/** The height fields for a height in cm: cm alone, or feet and inches. */
export function heightFields(cm, weightUnit) {
  if (!cm) return { a: "", b: "" };
  if (!usesFeet(weightUnit)) return { a: String(Math.round(cm)), b: "" };
  const { feet, inches } = feetInches(cm);
  return { a: String(feet), b: String(inches) };
}

/**
 * The height the fields say, in cm to one decimal: null when they're
 * empty, NaN when it doesn't look like a height.
 */
export function heightFromFields(fields, weightUnit) {
  if (!fields.a.trim() && !fields.b.trim()) return null;
  const cm = usesFeet(weightUnit)
    ? (Number(fields.a || 0) * 12 + Number(fields.b || 0)) * 2.54
    : Number(fields.a);
  if (!Number.isFinite(cm) || cm < 50 || cm > 250) return NaN;
  return Math.round(cm * 10) / 10;
}

/** A number box with its unit inside it, on the right. */
export function UnitInput({ unit, styles, compact = false, ...props }) {
  return (
    <div style={{ position: "relative" }}>
      <input
        type="number"
        className="unit-input"
        {...props}
        style={{
          ...styles.input,
          ...(compact
            ? { paddingLeft: "0.5rem", paddingRight: "1.4rem" }
            : { paddingLeft: "0.8rem", paddingRight: "2.4rem" }),
        }}
      />
      <span
        aria-hidden="true"
        style={{
          position: "absolute",
          right: compact ? "0.45rem" : "0.8rem",
          top: "50%",
          transform: "translateY(-50%)",
          color: "#888",
          fontSize: "16px",
          pointerEvents: "none",
        }}
      >
        {unit}
      </span>
    </div>
  );
}

/** Height in cm alongside kg, or feet and inches alongside lbs. */
export function HeightInputs({ fields, weightUnit, styles, onChange }) {
  if (!usesFeet(weightUnit))
    return (
      <UnitInput
        unit="cm"
        styles={styles}
        inputMode="numeric"
        min={50}
        max={250}
        aria-label="Height in cm"
        value={fields.a}
        onChange={(event) => onChange({ ...fields, a: event.target.value })}
      />
    );
  return (
    <div
      style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px" }}
    >
      <UnitInput
        unit="ft"
        styles={styles}
        compact
        inputMode="numeric"
        min={1}
        max={8}
        aria-label="Height, feet"
        value={fields.a}
        onChange={(event) => onChange({ ...fields, a: event.target.value })}
      />
      <UnitInput
        unit="in"
        styles={styles}
        compact
        inputMode="numeric"
        min={0}
        max={11}
        aria-label="Height, inches"
        value={fields.b}
        onChange={(event) => onChange({ ...fields, b: event.target.value })}
      />
    </div>
  );
}
