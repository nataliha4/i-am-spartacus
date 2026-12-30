import { useEffect, useState } from "react";
import { api } from "../api";
import { PhotosButton, visitSource } from "./KeptPhotos";
import {
  NextStepsList,
  ReadNextStepsButton,
  readNextSteps,
  stepsFromText,
} from "./NextSteps";

const PURPLE = "#6b46c1";
const FIRST = 10;

/** Every logged ⛑️ Visit, newest first. */
export function pastVisits(entries) {
  const found = [];
  for (const [date, day] of Object.entries(entries || {}))
    for (const entry of Array.isArray(day?.medical) ? day.medical : [])
      if (entry?.id) found.push({ date, entry });
  return found.sort(
    (a, b) =>
      b.date.localeCompare(a.date) ||
      String(b.entry.time || "").localeCompare(String(a.entry.time || "")),
  );
}

const dateText = (date) => {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
};

/**
 * "🗂️ Past visits", folded at the bottom of Medical Visits: each logged
 * visit with its date and notes, and a 📷 that opens the papers kept with it.
 */
export default function PastVisits({
  entries,
  formatTime12h,
  setTrackerState,
  visitReading,
}) {
  const [open, setOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [counts, setCounts] = useState({});
  // ✏️ Edit: a visit's Notes and 📋 Next steps, changed in place.
  const [editing, setEditing] = useState(null);
  const [saveError, setSaveError] = useState("");
  const visits = pastVisits(entries);
  const startEdit = (entry) => {
    setSaveError("");
    setEditing({
      id: entry.id,
      notes: entry.notes || "",
      stepsText: (entry.nextSteps || []).join("\n"),
      originalSteps: (entry.nextSteps || []).join("\n"),
    });
  };
  const saveEdit = async () => {
    const draft = editing;
    const steps = stepsFromText(draft.stepsText);
    const stepsChanged = steps.join("\n") !== draft.originalSteps;
    const saved = await setTrackerState((prev) => {
      for (const [date, day] of Object.entries(prev.entries)) {
        const list = Array.isArray(day?.medical) ? day.medical : [];
        const index = list.findIndex((item) => item.id === draft.id);
        if (index < 0) continue;
        const entry = { ...list[index] };
        const notes = draft.notes.trim();
        if (notes) entry.notes = notes;
        else delete entry.notes;
        if (stepsChanged) {
          if (steps.length) entry.nextSteps = steps;
          else delete entry.nextSteps;
          // Edited by hand: a later read adds below instead of replacing.
          entry.nextStepsEdited = true;
        }
        const medical = [...list];
        medical[index] = entry;
        return { entries: { ...prev.entries, [date]: { ...day, medical } } };
      }
      return {};
    });
    if (saved) setEditing(null);
    else setSaveError("Couldn't save. Check your connection and try again.");
  };
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    api("/visit-photo-counts")
      .then(({ counts: found }) => {
        if (!cancelled) setCounts(found);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [open, visits.length]);
  if (visits.length === 0) return null;
  const shown = showAll ? visits : visits.slice(0, FIRST);
  const field = {
    width: "100%",
    boxSizing: "border-box",
    border: "2px solid #ccc",
    borderRadius: "8px",
    padding: "0.5rem 0.65rem",
    fontSize: "15px",
    fontFamily: "inherit",
    lineHeight: 1.4,
  };
  const link = {
    border: 0,
    padding: 0,
    background: "transparent",
    color: PURPLE,
    fontSize: "15px",
    fontWeight: 700,
    cursor: "pointer",
  };
  return (
    <div
      id="past-visits"
      style={{
        borderTop: "1px solid #e2e2e2",
        marginTop: "1rem",
        paddingTop: "0.75rem",
      }}
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        style={{ ...link, color: "#444" }}
      >
        🗂️ Past visits ({visits.length}) {open ? "▲" : "▼"}
      </button>
      {open && (
        <div style={{ marginTop: "0.6rem" }}>
          {shown.map(({ date, entry }) => (
            <div
              key={entry.id}
              data-testid="past-visit"
              style={{
                background: "#fff",
                border: "2px solid #e0e0e0",
                borderRadius: "10px",
                padding: "0.6rem 0.75rem",
                marginBottom: "0.5rem",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  justifyContent: "space-between",
                  gap: "0.6rem",
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: "16px" }}>
                    ⛑️ {entry.event}
                  </div>
                  <div
                    style={{
                      fontSize: "13px",
                      color: "#666",
                      marginTop: "2px",
                    }}
                  >
                    {[
                      dateText(date),
                      entry.time ? formatTime12h(entry.time) : null,
                      entry.notes || null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </div>
                </div>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "0.6rem",
                    flexShrink: 0,
                  }}
                >
                  {editing?.id !== entry.id && (
                    <button
                      type="button"
                      aria-label={`Edit ${entry.event}`}
                      onClick={() => startEdit(entry)}
                      style={{ ...link, fontSize: "14px" }}
                    >
                      ✏️ Edit
                    </button>
                  )}
                  {counts[entry.id] > 0 && (
                    <PhotosButton
                      source={visitSource(entry.id)}
                      name={entry.event}
                    />
                  )}
                </div>
              </div>
              {editing?.id === entry.id ? (
                <div data-testid="past-visit-edit">
                  <label
                    htmlFor="past-visit-notes"
                    style={{
                      display: "block",
                      fontSize: "13px",
                      color: "#666",
                      margin: "0.6rem 0 0.25rem",
                    }}
                  >
                    Notes
                  </label>
                  <textarea
                    id="past-visit-notes"
                    value={editing.notes}
                    onChange={(e) =>
                      setEditing({ ...editing, notes: e.target.value })
                    }
                    style={{ ...field, minHeight: "60px" }}
                  />
                  <label
                    htmlFor="past-visit-steps"
                    style={{
                      display: "block",
                      fontSize: "13px",
                      color: "#666",
                      margin: "0.6rem 0 0.25rem",
                    }}
                  >
                    📋 Next steps (one per line)
                  </label>
                  <textarea
                    id="past-visit-steps"
                    value={editing.stepsText}
                    onChange={(e) =>
                      setEditing({ ...editing, stepsText: e.target.value })
                    }
                    placeholder="e.g., Book a follow-up in 6 weeks"
                    style={{ ...field, minHeight: "170px" }}
                  />
                  {saveError && (
                    <div
                      role="alert"
                      style={{ color: "#c0392b", fontSize: "14px" }}
                    >
                      {saveError}
                    </div>
                  )}
                  <div
                    style={{
                      display: "flex",
                      gap: "0.5rem",
                      marginTop: "0.6rem",
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => void saveEdit()}
                      style={{
                        border: 0,
                        borderRadius: "8px",
                        background: "#27ae60",
                        color: "#fff",
                        fontWeight: 700,
                        fontSize: "15px",
                        padding: "0.5rem 1.1rem",
                        cursor: "pointer",
                      }}
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditing(null)}
                      style={{
                        border: "2px solid #ccc",
                        borderRadius: "8px",
                        background: "#eee",
                        color: "#555",
                        fontWeight: 700,
                        fontSize: "15px",
                        padding: "0.45rem 1rem",
                        cursor: "pointer",
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <NextStepsList steps={entry.nextSteps} compact />
              )}
              {editing?.id !== entry.id &&
                visitReading &&
                counts[entry.id] > 0 &&
                !entry.nextSteps?.length && (
                  <ReadNextStepsButton
                    onRead={() => readNextSteps(setTrackerState, entry.id)}
                  />
                )}
            </div>
          ))}
          {!showAll && visits.length > FIRST && (
            <button type="button" onClick={() => setShowAll(true)} style={link}>
              Show all {visits.length}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
