import { useCallback, useEffect, useState } from "react";
import { hoursMinutes, lastMealEnd } from "./lastMeal";
import { timeRangeLabel } from "../../shared/selectors";
import NoteLine from "./NoteLine";
import EntryEditPanel from "./EntryEditPanel";
import EntryPhotos from "./EntryPhotos";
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
    deleteActiveFast,
    entries,
    appSettings,
    currentDate,
  } = model;
  // Folded to one summary line each time the Dashboard opens; tapping the
  // title shows the entries. An entry being edited keeps it open.
  const [open, setOpen] = useState(false);
  // Each entry is folded to its name and time; tapping one opens it for
  // reading (details, notes and an Edit button). One open at a time.
  const [openId, setOpenId] = useState(null);
  // ➕ Add entry opens the tiles inside this card; once added (or closed)
  // they go away, leaving "✓ Food logged" under the summary.
  // A form left open (say, while on another tab) is still there on return.
  const { addEntryPlace, setAddEntryPlace } = model;
  const adding = addEntryPlace === "today";
  const setAdding = (open) => setAddEntryPlace(open ? "today" : null);
  const [notice, setNotice] = useState("");
  const closeAdding = useCallback(
    (message) => {
      setAddEntryPlace(null);
      if (message) setNotice(message);
    },
    [setAddEntryPlace],
  );
  const addSection = (
    <>
      {notice && !adding && (
        <div
          role="status"
          style={{ marginTop: "0.4rem", fontSize: "15px", color: "#1e7e4f" }}
        >
          ✓ {notice}
        </div>
      )}
      {adding ? (
        model.renderAddEntryCard({ onClose: closeAdding })
      ) : (
        <button
          type="button"
          onClick={() => {
            setNotice("");
            model.setAddEntryType(null);
            setAdding(true);
          }}
          style={{
            display: "block",
            marginTop: "0.6rem",
            marginBottom: "0.25rem",
            border: 0,
            padding: 0,
            background: "transparent",
            color: model.accent || "#6b46c1",
            fontSize: "16px",
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          ➕ Add entry
        </button>
      )}
    </>
  );
  const expanded = open || timelineEditingKey !== null;
  // Today: how long since the last meal ended, kept up to date each minute.
  // A fasting idea, so only when Fasting is tracked.
  const [, setTick] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setTick((tick) => tick + 1), 60000);
    return () => clearInterval(timer);
  }, []);
  const nowMs = Date.now();
  const lastMeal =
    currentDate === getTodayDateKey() && !appSettings.hideFastingCard
      ? lastMealEnd(entries, { timezone: appSettings.timezone, nowMs })
      : null;
  const sinceMeal =
    lastMeal === null
      ? null
      : `🍎 ${hoursMinutes(nowMs - lastMeal)} since last meal`;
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
          {sinceMeal ? (
            <div
              data-testid="since-last-meal"
              onClick={() => setOpen(true)}
              style={{ fontSize: "16px", color: "#333", cursor: "pointer" }}
            >
              {sinceMeal} · {dayTimeline.length}{" "}
              {dayTimeline.length === 1 ? "entry" : "entries"}
            </div>
          ) : (
            !expanded && (
              <div
                onClick={() => setOpen(true)}
                style={{ fontSize: "16px", color: "#333", cursor: "pointer" }}
              >
                {summary}
              </div>
            )
          )}
          {model.canEdit && addSection}
          {expanded && (
            <div style={{ marginTop: "0.75rem" }}>
              {dayTimeline.map((item) => {
                const editingThis = timelineEditingKey === item.id;
                // The running fast's "Fast started" has its own start-time
                // editor; a timezone change (also shaded) edits like an entry.
                const fastStart = item.milestone && !item.category;
                if (editingThis && fastStart) {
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
                        <button
                          onClick={async () => {
                            if (!(await deleteActiveFast())) return false;
                            setTimelineEditingKey(null);
                          }}
                          style={styles.deleteButton}
                        >
                          Delete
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
                // On someone else's Home: only with edit access, and never
                // a fast (only its owner starts, stops or corrects one).
                const editable =
                  model.canEdit &&
                  !(
                    model.shared &&
                    (item.milestone || item.category === "fasting")
                  ) &&
                  Boolean(item.milestone || (item.category && item.entry));
                const isOpen = openId === item.id;
                const startEditing = () => {
                  setOpenId(null);
                  if (fastStart) {
                    setEditingActiveFastStart(false);
                    setActiveFastDraft({ ...activeFast });
                    setEditActiveFastTime(activeFast.startTime);
                    setEditActiveFastDate(activeFast.startDateKey);
                    setTimelineEditingKey(item.id);
                    return;
                  }
                  startEdit(item.category, item.entry, item.sourceDate);
                  setTimelineEditingKey(item.id);
                };
                // Fasting milestones are green; a timezone change (travel) is
                // shaded slate grey, so it isn't mistaken for fasting.
                const travel = item.category === "timezone";
                const accent = travel
                  ? "#3d4852"
                  : item.milestone
                    ? "#1e7e4f"
                    : "#333";
                return (
                  <div
                    key={item.id}
                    data-open={isOpen ? "true" : "false"}
                    style={{
                      ...styles.entry,
                      padding: "1rem 1.1rem",
                      marginBottom: "0.75rem",
                      lineHeight: 1.35,
                      cursor: "pointer",
                      ...(travel
                        ? {
                            backgroundColor: "#f1f3f6",
                            border: "2px solid #9aa5b1",
                          }
                        : item.milestone
                          ? {
                              backgroundColor: "#eafaf1",
                              border: "2px solid #27ae60",
                            }
                          : {}),
                      ...(isOpen ? { border: "2px solid #6b46c1" } : {}),
                    }}
                    onClick={() => setOpenId(isOpen ? null : item.id)}
                  >
                    <div
                      style={{
                        display: "flex",
                        gap: "0.75rem",
                        alignItems: "flex-start",
                      }}
                    >
                      <div style={{ fontSize: "20px", minWidth: "28px" }}>
                        {item.icon}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        {/* Folded, a long name stops after two lines. */}
                        <strong
                          style={{
                            display: isOpen ? "block" : "-webkit-box",
                            WebkitLineClamp: isOpen ? "none" : 2,
                            WebkitBoxOrient: "vertical",
                            overflow: isOpen ? "visible" : "hidden",
                            overflowWrap: "anywhere",
                            color: item.milestone ? accent : "inherit",
                          }}
                        >
                          {item.label}
                        </strong>
                        {item.time && (
                          <div
                            style={{
                              marginTop: "0.2rem",
                              color: item.milestone ? accent : "#777",
                              fontSize: "15px",
                              fontWeight: 500,
                            }}
                          >
                            {timeRangeLabel(
                              item.time,
                              item.until,
                              formatTime12h,
                            )}
                          </div>
                        )}
                        {isOpen && item.detail && (
                          <div
                            style={{
                              marginTop: "0.5rem",
                              fontSize: "14px",
                              color: "#666",
                              lineHeight: 1.6,
                            }}
                          >
                            {item.detail.split("\n").map((line, i) => (
                              <div key={i}>
                                <NoteLine line={line} collapsible />
                              </div>
                            ))}
                          </div>
                        )}
                        {isOpen &&
                          !model.shared &&
                          item.category === "food" &&
                          item.entry?.id && (
                            <EntryPhotos entryId={item.entry.id} />
                          )}
                        {isOpen && item.addedBy && (
                          <div
                            style={{
                              marginTop: "0.5rem",
                              fontSize: "12px",
                              color: "#999",
                            }}
                          >
                            Added by {item.addedBy}
                          </div>
                        )}
                        {isOpen && editable && (
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              startEditing();
                            }}
                            style={{
                              ...styles.saveButton,
                              backgroundColor: "#333",
                              borderRadius: "6px",
                              marginTop: "0.75rem",
                              padding: "0.45rem 1.1rem",
                              fontSize: "15px",
                            }}
                          >
                            Edit
                          </button>
                        )}
                      </div>
                      <span
                        aria-hidden="true"
                        style={{
                          color: "#aaa",
                          fontSize: "13px",
                          alignSelf: isOpen ? "flex-start" : "center",
                        }}
                      >
                        {isOpen ? "▾" : "▸"}
                      </span>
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
          <div
            data-testid={sinceMeal ? "since-last-meal" : undefined}
            style={{ fontSize: "16px", color: "#666" }}
          >
            {sinceMeal
              ? `${sinceMeal} · nothing logged yet`
              : "Nothing logged yet"}
          </div>
          {model.canEdit && addSection}
        </div>
      )}
    </>
  );
}
