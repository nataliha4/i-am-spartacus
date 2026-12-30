import { useEffect, useState } from "react";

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

/**
 * One's height, kept once in Settings: feet and inches alongside lbs,
 * centimetres alongside kg. `onSave(cm)` stores it (undefined clears it)
 * and resolves to whether it worked.
 */
export function HeightEditor({ heightCm, weightUnit, styles, onSave }) {
  const feetMode = usesFeet(weightUnit);
  const initial = () => {
    if (!heightCm) return { a: "", b: "" };
    if (!feetMode) return { a: String(Math.round(heightCm)), b: "" };
    const { feet, inches } = feetInches(heightCm);
    return { a: String(feet), b: String(inches) };
  };
  const [fields, setFields] = useState(initial);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => setFields(initial()), [heightCm, feetMode]);
  const toCm = () => {
    if (!fields.a.trim() && !fields.b.trim()) return null;
    if (!feetMode) return Number(fields.a);
    return (Number(fields.a || 0) * 12 + Number(fields.b || 0)) * 2.54;
  };
  const cm = toCm();
  const valid = cm === null || (Number.isFinite(cm) && cm >= 50 && cm <= 250);
  const box = { ...styles.input, width: "5.5rem" };
  const unit = { color: "#666", fontSize: "16px" };
  return (
    <div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "0.5rem",
          flexWrap: "wrap",
        }}
      >
        <input
          type="number"
          inputMode="numeric"
          min={feetMode ? 1 : 50}
          max={feetMode ? 8 : 250}
          aria-label={feetMode ? "Height, feet" : "Height in cm"}
          value={fields.a}
          onChange={(event) => {
            setFields({ ...fields, a: event.target.value });
            setStatus("");
          }}
          style={box}
        />
        <span style={unit}>{feetMode ? "ft" : "cm"}</span>
        {feetMode && (
          <>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={11}
              aria-label="Height, inches"
              value={fields.b}
              onChange={(event) => {
                setFields({ ...fields, b: event.target.value });
                setStatus("");
              }}
              style={box}
            />
            <span style={unit}>in</span>
          </>
        )}
      </div>
      {!valid && (
        <div role="alert" style={{ color: "#c0392b", fontSize: "14px" }}>
          That height doesn't look right.
        </div>
      )}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "0.75rem",
          marginTop: "0.75rem",
        }}
      >
        <button
          type="button"
          style={styles.saveButton}
          disabled={busy || !valid}
          onClick={async () => {
            setBusy(true);
            try {
              const ok = await onSave(
                cm === null ? undefined : Math.round(cm * 10) / 10,
              );
              setStatus(ok === false ? "Couldn't save. Try again." : "✓ Saved");
            } finally {
              setBusy(false);
            }
          }}
        >
          Save
        </button>
        {status && (
          <span style={{ fontSize: "14px", color: "#27ae60", fontWeight: 600 }}>
            {status}
          </span>
        )}
      </div>
    </div>
  );
}
