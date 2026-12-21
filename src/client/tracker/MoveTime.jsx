import { useState } from "react";

/** "Tue, Dec 22" for a YYYY-MM-DD date. */
export function dayLabel(date) {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

function addDays(date, days) {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** How far ahead an item can be moved, so a typo can't send it months away. */
export const MAX_MOVE_DAYS = 7;

/** The short note under a moved item's name on the Plan. */
export function movedNote(item, formatTime12h) {
  if (item.movedAway)
    return `→ moved to ${dayLabel(item.movedToDate)} · ${formatTime12h(item.movedToTime)}`;
  if (item.fromDate) return `moved from ${dayLabel(item.fromDate)}`;
  if (item.moved) return `moved from ${formatTime12h(item.scheduledTime)}`;
  return "";
}

/**
 * Inside a planned item's panel: move it to another time, on its own day or
 * up to a week later, or put it back. The recurring schedule never changes.
 * `scheduledDate` is the item's own day; `viewedDate` the day on screen.
 * `onMove(time, date)` moves it; `onMove(null, null)` puts it back.
 * `children` is the panel's confirm part (fields, Confirm, Skip): opening
 * Move to later swaps it out, so only one set of buttons shows at a time.
 */
export default function MoveTime({
  item,
  styles,
  formatTime12h,
  scheduledDate,
  viewedDate,
  onMove,
  children,
}) {
  const usualTime = item.scheduledTime || item.time || "";
  const latest = addDays(scheduledDate, MAX_MOVE_DAYS);
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(item.movedToDate || viewedDate);
  const [time, setTime] = useState(item.movedToTime || item.time || "");
  const [busy, setBusy] = useState(false);
  const run = async (newTime, newDate) => {
    setBusy(true);
    try {
      const back =
        !newTime || (newDate === scheduledDate && newTime === usualTime);
      await onMove(back ? null : newTime, back ? null : newDate);
    } finally {
      setBusy(false);
    }
  };
  const linkStyle = {
    border: 0,
    background: "none",
    padding: "0.4rem 0",
    fontFamily: "inherit",
    fontSize: "14px",
    fontWeight: 700,
    color: "#3d5a80",
    cursor: "pointer",
  };
  const usual = `${scheduledDate !== viewedDate || item.movedAway ? `${dayLabel(scheduledDate)} · ` : ""}${formatTime12h(usualTime)}`;
  const note = item.movedAway
    ? `Moved to ${dayLabel(item.movedToDate)} · ${formatTime12h(item.movedToTime)}.`
    : item.fromDate
      ? `Moved here from ${dayLabel(item.fromDate)} · ${formatTime12h(usualTime)}.`
      : `Moved from ${formatTime12h(usualTime)} for this day.`;
  const field = { fontSize: "13px", color: "#666" };
  const valid =
    !!time && !!date && date >= scheduledDate && date <= latest && !busy;
  if (open)
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
        <div style={{ fontSize: "14px", fontWeight: 700, color: "#3d5a80" }}>
          🕒 Move to later
        </div>
        <label style={field}>
          Move to date
          <input
            type="date"
            value={date}
            min={scheduledDate}
            max={latest}
            onChange={(event) => setDate(event.target.value)}
            style={{ ...styles.editInput, marginBottom: 0 }}
          />
        </label>
        <label style={field}>
          Move to time
          <input
            type="time"
            value={time}
            onChange={(event) => setTime(event.target.value)}
            style={{ ...styles.editInput, marginBottom: 0 }}
          />
        </label>
        <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.25rem" }}>
          <button
            type="button"
            disabled={!valid}
            onClick={() => void run(time, date)}
            style={styles.saveButton}
          >
            Move
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => setOpen(false)}
            style={styles.cancelButton}
          >
            Cancel
          </button>
        </div>
      </div>
    );
  return (
    <>
      {children}
      <div
        style={{
          marginTop: "0.75rem",
          paddingTop: "0.6rem",
          borderTop: "1px solid #eee",
          display: "flex",
          flexDirection: "column",
          gap: "0.4rem",
        }}
      >
        {item.moved && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.75rem",
              flexWrap: "wrap",
            }}
          >
            <span style={{ fontSize: "13px", color: "#666" }}>{note}</span>
            <button
              type="button"
              disabled={busy}
              onClick={() => void run(null, null)}
              style={linkStyle}
            >
              Back to {usual}
            </button>
          </div>
        )}
        <button
          type="button"
          onClick={() => setOpen(true)}
          style={{ ...linkStyle, alignSelf: "flex-start" }}
        >
          🕒 Move to later
        </button>
      </div>
    </>
  );
}
