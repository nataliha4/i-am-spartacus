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
  return (
    <>
      {dayTimeline.length > 0 && (
        <div id="day-timeline-card" style={styles.card}>
          <div style={styles.cardTitle}>🧾 Day Timeline</div>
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
                          {formatTime12h(item.time)}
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
                      {item.addedBy && (
                        <div
                          style={{
                            marginTop: "0.3rem",
                            fontSize: "12px",
                            color: "#999",
                          }}
                        >
                          Added by {item.addedBy}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
      {dayTimeline.length === 0 && (
        <div style={styles.card}>
          <div style={styles.emptyState}>No entries yet. Start tracking!</div>
        </div>
      )}
    </>
  );
}
