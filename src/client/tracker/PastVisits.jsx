import { useEffect, useState } from "react";
import { api } from "../api";
import { PhotosButton, visitSource } from "./KeptPhotos";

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
export default function PastVisits({ entries, formatTime12h }) {
  const [open, setOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [counts, setCounts] = useState({});
  const visits = pastVisits(entries);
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
                display: "flex",
                alignItems: "flex-start",
                justifyContent: "space-between",
                gap: "0.6rem",
                background: "#fff",
                border: "2px solid #e0e0e0",
                borderRadius: "10px",
                padding: "0.6rem 0.75rem",
                marginBottom: "0.5rem",
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: "16px" }}>
                  ⛑️ {entry.event}
                </div>
                <div
                  style={{ fontSize: "13px", color: "#666", marginTop: "2px" }}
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
              {counts[entry.id] > 0 && (
                <PhotosButton
                  source={visitSource(entry.id)}
                  name={entry.event}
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
