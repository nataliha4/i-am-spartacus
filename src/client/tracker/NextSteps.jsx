import { useEffect, useState } from "react";
import { api } from "../api";
import { MAX_NEXT_STEP_TEXT, MAX_NEXT_STEPS } from "../../shared/limits";
import { photoFeatures } from "./AddPhotoToMeal";

const PURPLE = "#6b46c1";

/** Whether the server can read a visit's papers for next steps. */
export function useVisitReading() {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    let cancelled = false;
    photoFeatures().then((features) => {
      if (!cancelled) setEnabled(Boolean(features.visitReading));
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return enabled;
}

/**
 * The steps a visit keeps after a read: the new ones in place of the old,
 * unless the old were edited by hand; then the new ones go below them.
 */
export function mergeSteps(entry, steps) {
  const old = Array.isArray(entry?.nextSteps) ? entry.nextSteps : [];
  if (!entry?.nextStepsEdited) return steps.slice(0, MAX_NEXT_STEPS);
  const known = new Set(old.map((step) => step.toLowerCase()));
  return [
    ...old,
    ...steps.filter((step) => !known.has(step.toLowerCase())),
  ].slice(0, MAX_NEXT_STEPS);
}

/** Steps typed one per line, as kept with the entry. */
export function stepsFromText(value) {
  return value
    .split("\n")
    .map((line) => line.replace(/^[\s•\-*]+/, "").trim())
    .filter(Boolean)
    .map((line) => line.slice(0, MAX_NEXT_STEP_TEXT))
    .slice(0, MAX_NEXT_STEPS);
}

/**
 * Reads a visit's photos and saves the steps with its entry. Returns the
 * steps read and the entry's steps as kept; throws when either fails.
 */
export async function readNextSteps(setTrackerState, entryId) {
  const { steps } = await api(
    "/visits/next-steps",
    { entryId },
    crypto.randomUUID(),
  );
  let kept = steps;
  const saved = await setTrackerState((prev) => {
    for (const [date, day] of Object.entries(prev.entries)) {
      const list = Array.isArray(day?.medical) ? day.medical : [];
      const index = list.findIndex((item) => item.id === entryId);
      if (index < 0) continue;
      kept = mergeSteps(list[index], steps);
      const medical = [...list];
      medical[index] = { ...list[index], nextSteps: kept };
      if (kept.length === 0) delete medical[index].nextSteps;
      return { entries: { ...prev.entries, [date]: { ...day, medical } } };
    }
    return {};
  });
  if (!saved) throw new Error("Couldn't save the next steps.");
  return { steps, kept };
}

/** A visit's 📋 Next steps as a bullet list (nothing when it has none). */
export function NextStepsList({ steps, compact = false }) {
  if (!Array.isArray(steps) || steps.length === 0) return null;
  return (
    <div
      data-testid="next-steps"
      style={{
        border: `2px solid ${PURPLE}`,
        borderRadius: "10px",
        background: "#fbf9ff",
        padding: compact ? "0.45rem 0.65rem" : "0.6rem 0.8rem",
        marginTop: "0.5rem",
      }}
    >
      <div style={{ fontWeight: 700, color: "#3d2a70", fontSize: "15px" }}>
        📋 Next steps
      </div>
      <ul
        style={{
          margin: "0.3rem 0 0",
          paddingLeft: "1.2rem",
          fontSize: compact ? "14px" : "15px",
          lineHeight: 1.45,
        }}
      >
        {steps.map((step, index) => (
          <li key={index}>{step}</li>
        ))}
      </ul>
    </div>
  );
}

/** "📋 Read next steps" (or "Read again"), with its own busy and error text. */
export function ReadNextStepsButton({ again = false, onRead }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <div style={{ marginTop: "0.5rem" }}>
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError("");
          try {
            await onRead();
          } catch (caught) {
            setError(
              caught?.message || "Couldn't read the photos. Please try again.",
            );
          } finally {
            setBusy(false);
          }
        }}
        style={{
          border: `2px solid ${PURPLE}`,
          borderRadius: "10px",
          background: "#fff",
          color: "#3d2a70",
          fontWeight: 700,
          fontSize: "14px",
          padding: "0.4rem 0.75rem",
          cursor: busy ? "default" : "pointer",
          opacity: busy ? 0.6 : 1,
        }}
      >
        {busy
          ? "📋 Reading the photos…"
          : again
            ? "📋 Read next steps again"
            : "📋 Read next steps"}
      </button>
      {error && (
        <div role="alert" style={{ color: "#c0392b", fontSize: "14px" }}>
          {error}
        </div>
      )}
    </div>
  );
}
