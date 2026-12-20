import { useState } from "react";

/**
 * Inside a planned item's panel: move it to another time for this day only,
 * or put it back to its usual time. The recurring schedule never changes.
 * `item.time` is the time it stands at that day; `item.scheduledTime` is
 * its usual time when it was moved.
 */
export default function MoveTime({ item, styles, formatTime12h, onMove }) {
  const [open, setOpen] = useState(false);
  const [time, setTime] = useState(item.time || "");
  const [busy, setBusy] = useState(false);
  const run = async (value) => {
    setBusy(true);
    try {
      await onMove(value);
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
  return (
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
          <span style={{ fontSize: "13px", color: "#666" }}>
            Moved from {formatTime12h(item.scheduledTime)} for this day.
          </span>
          <button
            type="button"
            disabled={busy}
            onClick={() => void run(null)}
            style={linkStyle}
          >
            Back to {formatTime12h(item.scheduledTime)}
          </button>
        </div>
      )}
      {open ? (
        <div
          style={{
            display: "flex",
            alignItems: "flex-end",
            gap: "0.5rem",
            flexWrap: "wrap",
          }}
        >
          <label style={{ fontSize: "13px", color: "#666", flex: "1 1 140px" }}>
            New time for this day
            <input
              type="time"
              value={time}
              onChange={(event) => setTime(event.target.value)}
              style={{ ...styles.editInput, marginBottom: 0 }}
            />
          </label>
          <button
            type="button"
            disabled={busy || !time}
            onClick={() => void run(time)}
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
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          style={{ ...linkStyle, alignSelf: "flex-start" }}
        >
          🕒 Move to later
        </button>
      )}
    </div>
  );
}
