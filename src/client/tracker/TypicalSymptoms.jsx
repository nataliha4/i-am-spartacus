import { useState } from "react";

/** At most this many typical symptoms (the server allows the same). */
export const MAX_TYPICAL_SYMPTOMS = 20;

const sameName = (a, b) =>
  String(a).trim().toLowerCase() === String(b).trim().toLowerCase();

/** "Bloating, Heartburn" for a folded card, or a hint when there are none. */
export function typicalSymptomsSummary(symptoms) {
  return symptoms?.length ? symptoms.join(", ") : "No typical symptoms yet";
}

/**
 * The list of someone's typical symptoms, with ✕ to remove one and a field
 * to add another. `onSave(list)` stores the new list and resolves to whether
 * it worked; without it the list is read-only.
 */
export function TypicalSymptomsEditor({ symptoms = [], styles, onSave }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = async (list) => {
    setBusy(true);
    setError("");
    try {
      return await onSave(list);
    } finally {
      setBusy(false);
    }
  };
  const add = async () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    if (symptoms.some((existing) => sameName(existing, trimmed))) {
      setError(`${trimmed} is already on the list.`);
      return;
    }
    if (symptoms.length >= MAX_TYPICAL_SYMPTOMS) {
      setError(`Up to ${MAX_TYPICAL_SYMPTOMS} typical symptoms.`);
      return;
    }
    if (await save([...symptoms, trimmed])) setName("");
  };
  return (
    <div>
      <div style={{ fontSize: "13px", color: "#666", marginBottom: "0.6rem" }}>
        Offered as one-tap choices when logging a symptom.
      </div>
      {symptoms.length === 0 && (
        <div style={{ ...styles.emptyState, padding: "0.5rem 0" }}>
          No typical symptoms yet.
        </div>
      )}
      <div
        style={{
          display: "flex",
          gap: "0.5rem",
          flexWrap: "wrap",
          marginBottom: "0.75rem",
        }}
      >
        {symptoms.map((symptom) => (
          <span
            key={symptom}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "0.35rem",
              padding: "0.4rem 0.7rem",
              borderRadius: "999px",
              border: "2px solid #e0e0e0",
              background: "#fff",
              fontSize: "15px",
              fontWeight: 600,
            }}
          >
            🤒 {symptom}
            {onSave && (
              <button
                type="button"
                aria-label={`Remove ${symptom}`}
                disabled={busy}
                onClick={() =>
                  void save(symptoms.filter((item) => item !== symptom))
                }
                style={{
                  border: 0,
                  background: "none",
                  color: "#999",
                  fontSize: "15px",
                  cursor: "pointer",
                  padding: 0,
                }}
              >
                ✕
              </button>
            )}
          </span>
        ))}
      </div>
      {onSave && (
        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
          <input
            type="text"
            aria-label="New typical symptom"
            placeholder="e.g., Bloating"
            value={name}
            maxLength={60}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") void add();
            }}
            style={{ ...styles.input, flex: "1 1 160px", marginBottom: 0 }}
          />
          <button
            type="button"
            disabled={busy || !name.trim()}
            onClick={() => void add()}
            style={styles.button}
          >
            Add
          </button>
        </div>
      )}
      {error && (
        <div role="alert" style={{ color: "#c0392b", marginTop: "0.5rem" }}>
          {error}
        </div>
      )}
    </div>
  );
}

/**
 * The start of a Symptom form: the typical symptoms as one-tap choices and
 * "Something else" for a free-form name. `value`/`onChange` hold the symptom
 * name. With `onAddTypical`, a free-form name can be saved to the list.
 */
export function SymptomPicker({
  symptoms = [],
  value,
  onChange,
  styles,
  inputStyle,
  onAddTypical,
}) {
  const typical = symptoms.find((symptom) => sameName(symptom, value));
  const [other, setOther] = useState(
    symptoms.length === 0 || (Boolean(value) && !typical),
  );
  const [saved, setSaved] = useState(false);
  const chip = (selected) => ({
    padding: "0.55rem 0.9rem",
    borderRadius: "999px",
    border: `2px solid ${selected ? "#333" : "#e0e0e0"}`,
    background: selected ? "#333" : "#fff",
    color: selected ? "#fff" : "#333",
    fontFamily: "inherit",
    fontSize: "15px",
    fontWeight: 600,
    cursor: "pointer",
  });
  const canSave =
    onAddTypical &&
    other &&
    value.trim() &&
    !typical &&
    symptoms.length < MAX_TYPICAL_SYMPTOMS;
  return (
    <div style={styles.formGroup}>
      <label style={styles.label}>Which symptom?</label>
      {symptoms.length > 0 && (
        <div
          role="group"
          aria-label="Typical symptoms"
          style={{
            display: "flex",
            gap: "0.5rem",
            flexWrap: "wrap",
            marginBottom: "0.6rem",
          }}
        >
          {symptoms.map((symptom) => (
            <button
              key={symptom}
              type="button"
              aria-pressed={!other && sameName(symptom, value)}
              onClick={() => {
                setOther(false);
                onChange(symptom);
              }}
              style={chip(!other && sameName(symptom, value))}
            >
              {symptom}
            </button>
          ))}
          <button
            type="button"
            aria-pressed={other}
            onClick={() => {
              setOther(true);
              onChange("");
            }}
            style={chip(other)}
          >
            ＋ Something else
          </button>
        </div>
      )}
      {other && (
        <input
          type="text"
          aria-label="Symptom"
          placeholder="e.g., Headache, Nausea, Fatigue"
          value={value}
          onChange={(event) => {
            setSaved(false);
            onChange(event.target.value);
          }}
          style={inputStyle ?? styles.input}
        />
      )}
      {canSave && !saved && (
        <button
          type="button"
          onClick={async () => {
            if (await onAddTypical(value.trim())) setSaved(true);
          }}
          style={{
            border: 0,
            background: "none",
            color: "#3d5a80",
            fontFamily: "inherit",
            fontSize: "14px",
            fontWeight: 700,
            cursor: "pointer",
            padding: "0.4rem 0",
          }}
        >
          ☆ Add to typical symptoms
        </button>
      )}
      {saved && (
        <div style={{ fontSize: "13px", color: "#27ae60", fontWeight: 600 }}>
          ★ Added to typical symptoms
        </div>
      )}
    </div>
  );
}
