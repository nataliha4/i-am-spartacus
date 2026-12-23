import { useState } from "react";
import { timeRangeLabel } from "../../shared/selectors";
import NoteLine from "./NoteLine";
import EntryEditPanel from "./EntryEditPanel";
export default function Timeline({ model }) {
  const {
    styles,
    dayTimeline,
    getTodayDateKey,
    timelineEditingKey,
    setTimelineEditingKey,
    startEdit,
    formatTime12h,
    activeFast,
    setActiveFastDraft,
    setEditingActiveFastStart,
    editActiveFastTime,
    setEditActiveFastTime,
    editActiveFastDate,
    setEditActiveFastDate,
    saveActiveFastStartTime,
  } = model;
  // Folded to one summary line each time the Dashboard opens; tapping the
  // title shows the entries. An entry being edited keeps it open.
  const [open, setOpen] = useState(false);
  const expanded = open || timelineEditingKey !== null;
  const latest = [...dayTimeline].reverse().find((item) => item.time);
  const summary = [
    `${dayTimeline.length} ${dayTimeline.length === 1 ? "entry" : "entries"}`,
    latest &&
      `latest: ${String(latest.label).split(" — ")[0]}, ${formatTime12h(latest.time)}`,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <>
      {dayTimeline.length > 0 && (
        <div id="day-timeline-card" style={styles.card}>
          <div
            style={{
              ...styles.cardTitle,
              cursor: "pointer",
              ...(expanded ? {} : { marginBottom: "0.5rem" }),
            }}
            onClick={() => {
              if (timelineEditingKey !== null) return;
              setOpen((v) => !v);
            }}
          >
            <span>🧾 Day Timeline</span>
            <span style={{ fontSize: "14px", color: "#666" }}>
              {expanded ? "▲" : "▼"}
            </span>
          </div>
          {!expanded && (
            <div
              onClick={() => setOpen(true)}
              style={{ fontSize: "16px", color: "#333", cursor: "pointer" }}
            >
              {summary}
            </div>
          )}
          {expanded && (
            <div>
              {dayTimeline.map((item) => {
                const editingThis = timelineEditingKey === item.id;
                if (editingThis && item.milestone) {
                  return (
                    <div
                      key={item.id}
                      style={{
                        padding: "1rem 1.25rem",
                        backgroundColor: "#fff",
                        border: "2px solid #333",
                        borderRadius: "8px",
                        marginBottom: "0.75rem",
                      }}
                    >
                      <label style={{ fontSize: "13px", color: "#666" }}>
                        Actual fast start date
                      </label>
                      <input
                        type="date"
                        value={editActiveFastDate}
                        max={getTodayDateKey()}
                        onChange={(e) => setEditActiveFastDate(e.target.value)}
                        style={styles.editInput}
                      />
                      <label style={{ fontSize: "13px", color: "#666" }}>
                        Actual fast start time
                      </label>
                      <input
                        type="time"
                        value={editActiveFastTime}
                        onChange={(e) => setEditActiveFastTime(e.target.value)}
                        style={styles.editInput}
                      />
                      <div
                        style={{
                          display: "flex",
                          gap: "0.5rem",
                          marginTop: "0.5rem",
                          flexWrap: "wrap",
                        }}
                      >
                        <button
                          onClick={async () => {
                            if (
                              !(await saveActiveFastStartTime(
                                editActiveFastDate,
                                editActiveFastTime,
                              ))
                            )
                              return false;
                            setTimelineEditingKey(null);
                          }}
                          style={styles.saveButton}
                        >
                          Save
                        </button>
                        <button
                          onClick={() => setTimelineEditingKey(null)}
                          style={styles.cancelButton}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  );
                }
                if (editingThis) {
                  return (
                    <EntryEditPanel
                      key={item.id}
                      model={model}
                      item={item}
                      onClose={() => setTimelineEditingKey(null)}
                    />
                  );
                }
                return (
                  <div
                    key={item.id}
                    style={{
                      ...styles.entry,
                      cursor:
                        item.milestone || (item.category && item.entry)
                          ? "pointer"
                          : "default",
                      ...(item.milestone
                        ? {
                            backgroundColor: "#eafaf1",
                            border: "2px solid #27ae60",
                          }
                        : {}),
                    }}
                    onClick={() => {
                      if (item.milestone) {
                        setEditingActiveFastStart(false);
                        setActiveFastDraft({ ...activeFast });
                        setEditActiveFastTime(activeFast.startTime);
                        setEditActiveFastDate(activeFast.startDateKey);
                        setTimelineEditingKey(item.id);
                        return;
                      }
                      if (!item.category || !item.entry) return;
                      startEdit(item.category, item.entry, item.sourceDate);
                      setTimelineEditingKey(item.id);
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        gap: "0.75rem",
                        alignItems: "flex-start",
                      }}
                    >
                      <div
                        style={{
                          fontSize: "20px",
                          minWidth: "28px",
                        }}
                      >
                        {item.icon}
                      </div>
                      <div
                        style={{
                          flex: 1,
                          minWidth: 0,
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "flex-start",
                            gap: "0.75rem",
                          }}
                        >
                          <strong
                            style={{
                              flex: 1,
                              minWidth: 0,
                              color: item.milestone ? "#1e7e4f" : "inherit",
                            }}
                          >
                            {item.label}
                          </strong>
                          <span
                            style={{
                              color: item.milestone ? "#1e7e4f" : "#666",
                              fontWeight: "600",
                              fontSize: "16px",
                              whiteSpace: "nowrap",
                              flexShrink: 0,
                            }}
                          >
                            {timeRangeLabel(
                              item.time,
                              item.until,
                              formatTime12h,
                            )}
                          </span>
                        </div>
                        {item.detail && (
                          <div
                            style={{
                              marginTop: "0.3rem",
                              fontSize: "14px",
                              color: "#666",
                            }}
                          >
                            {item.detail.split("\n").map((line, i) => (
                              <div key={i}>
                                <NoteLine line={line} collapsible />
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
      {dayTimeline.length === 0 && (
        <div id="day-timeline-card" style={styles.card}>
          <div style={{ ...styles.cardTitle, marginBottom: "0.5rem" }}>
            🧾 Day Timeline
          </div>
          <div style={{ fontSize: "16px", color: "#666" }}>
            Nothing logged yet
          </div>
        </div>
      )}
    </>
  );
}
