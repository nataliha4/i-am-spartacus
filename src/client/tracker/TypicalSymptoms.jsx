import { useState } from "react";
import { RELATIONS, linksFor, withLinks } from "./symptomContext";

/** At most this many typical symptoms (the server allows the same). */
export const MAX_TYPICAL_SYMPTOMS = 20;

// Soft tones with dark text, so names stay easy to read on every one.
const SYMPTOM_COLORS = [
  { bg: "#e3f4e8", border: "#9fd4b0", strong: "#2e8b57" },
  { bg: "#e3effb", border: "#9cc2ea", strong: "#2f6fb5" },
  { bg: "#fdeede", border: "#f3c08f", strong: "#c7702a" },
  { bg: "#f1e8fb", border: "#c8a9ec", strong: "#7d4cc0" },
  { bg: "#fde7ec", border: "#f0a5b6", strong: "#c0435f" },
  { bg: "#fcf6d9", border: "#e6d27a", strong: "#9a7d0a" },
  { bg: "#e0f5f5", border: "#90d2d2", strong: "#21837f" },
  { bg: "#eeeeee", border: "#bdbdbd", strong: "#555555" },
];

/**
 * A symptom's own color, picked from its name so it's the same on every
 * screen and every visit (not reshuffled each time).
 */
export function symptomColor(name) {
  let hash = 0;
  for (const char of String(name).trim().toLowerCase())
    hash = (hash * 31 + char.codePointAt(0)) >>> 0;
  return SYMPTOM_COLORS[hash % SYMPTOM_COLORS.length];
}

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
/** A 🍎 / 🤸 / 💊 toggle, filled in when on. */
export const relationChip = (on) => ({
  border: `2px solid ${on ? "#6b46c1" : "#ddd"}`,
  background: on ? "#eee6fb" : "#fff",
  color: on ? "#3d2a70" : "#888",
  borderRadius: "999px",
  padding: "0.25rem 0.6rem",
  fontSize: "13px",
  fontWeight: 600,
  cursor: "pointer",
});

export function TypicalSymptomsEditor({
  symptoms = [],
  styles,
  onSave,
  // With these, each symptom also shows what it relates to (🍎 🤸 💊 📔).
  symptomLinks,
  onSaveLinks,
}) {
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
        {onSaveLinks
          ? "One-tap choices when logging a symptom. Tap 🍎 food · 🤸 activity · 💊 pills · 📔 journal to choose what's noted with each."
          : "Offered as one-tap choices when logging a symptom."}
      </div>
      {symptoms.length === 0 && (
        <div style={{ ...styles.emptyState, padding: "0.5rem 0" }}>
          No typical symptoms yet.
        </div>
      )}
      {!onSaveLinks && (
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
                border: `2px solid ${symptomColor(symptom).border}`,
                background: symptomColor(symptom).bg,
                color: "#333",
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
      )}
      {onSaveLinks && symptoms.length > 0 && (
        <div data-testid="symptom-links" style={{ marginBottom: "0.75rem" }}>
          {symptoms.map((symptom) => {
            const links = linksFor(symptomLinks, symptom);
            return (
              <div
                key={symptom}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "0.3rem",
                  marginBottom: "0.5rem",
                  padding: "0.45rem 0.5rem 0.45rem 0.6rem",
                  borderRadius: "12px",
                  border: `2px solid ${symptomColor(symptom).border}`,
                  background: "#fff",
                }}
              >
                <span
                  style={{
                    flex: 1,
                    minWidth: 0,
                    fontSize: "16px",
                    fontWeight: 600,
                    overflowWrap: "anywhere",
                  }}
                >
                  🤒 {symptom}
                </span>
                {RELATIONS.map((relation) => {
                  const on = links.includes(relation.key);
                  return (
                    <button
                      key={relation.key}
                      type="button"
                      aria-pressed={on}
                      aria-label={`${symptom}: ${relation.label}`}
                      title={relation.label}
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          await onSaveLinks(
                            withLinks(
                              symptomLinks,
                              symptoms,
                              symptom,
                              on
                                ? links.filter((key) => key !== relation.key)
                                : [...links, relation.key],
                            ),
                          );
                        } finally {
                          setBusy(false);
                        }
                      }}
                      style={{
                        width: 34,
                        height: 32,
                        flexShrink: 0,
                        borderRadius: "9px",
                        border: `2px solid ${on ? "#6b46c1" : "#ddd"}`,
                        background: on ? "#eee6fb" : "#fff",
                        fontSize: "16px",
                        lineHeight: 1,
                        padding: 0,
                        cursor: "pointer",
                        filter: on ? "none" : "grayscale(1)",
                        opacity: on ? 1 : 0.45,
                      }}
                    >
                      {relation.icon}
                    </button>
                  );
                })}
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
                      fontSize: "16px",
                      cursor: "pointer",
                      padding: "0 0 0 0.2rem",
                      flexShrink: 0,
                    }}
                  >
                    ✕
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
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
  const chip = (symptom, selected) => {
    const color = symptomColor(symptom);
    return {
      padding: "0.55rem 0.9rem",
      borderRadius: "999px",
      border: `${selected ? 3 : 2}px solid ${selected ? color.strong : color.border}`,
      background: color.bg,
      color: "#333",
      fontFamily: "inherit",
      fontSize: "15px",
      fontWeight: selected ? 700 : 600,
      cursor: "pointer",
    };
  };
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
              style={chip(symptom, !other && sameName(symptom, value))}
            >
              {!other && sameName(symptom, value) && (
                <span aria-hidden="true">✓ </span>
              )}
              {symptom}
            </button>
          ))}
          <button
            type="button"
            aria-pressed={other}
            aria-label="Something else"
            title="Something else"
            onClick={() => {
              setOther(true);
              onChange("");
            }}
            style={{
              width: 44,
              height: 44,
              borderRadius: "50%",
              border: `2px solid ${other ? "#333" : "#cfcfcf"}`,
              background: other ? "#333" : "#fff",
              color: other ? "#fff" : "#333",
              fontFamily: "inherit",
              fontSize: "26px",
              fontWeight: 600,
              lineHeight: 1,
              cursor: "pointer",
              padding: 0,
            }}
          >
            ＋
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
