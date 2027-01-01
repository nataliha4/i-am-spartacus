import { useState } from "react";
import { RecurringCard } from "./Recurring";
import { api, ApiError } from "../api";
import { localTime, scheduledOn } from "../../shared/model";
import {
  actualCompletionTime,
  PLAN_CATEGORY,
  PLAN_ICON,
  planForDay,
} from "../../shared/checklist";
import MoveTime, { movedNote } from "./MoveTime";
import { TypicalSymptomsEditor } from "./TypicalSymptoms";

const dayNames = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

const emptyDraft = {
  name: "",
  time: "",
  frequency: "daily",
  dayOfWeek: "1",
  createdDate: "",
};

// One kind's list and + Add, as a tab of the Recurring card.
function ScheduleSection({
  ownerUserId,
  isEditor,
  items,
  category,
  label,
  placeholder,
  styles,
  formatTime12h,
  onChanged,
}) {
  const [editingId, setEditingId] = useState(null);
  const [editData, setEditData] = useState({});
  const [showAdd, setShowAdd] = useState(false);
  const [addData, setAddData] = useState(emptyDraft);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const startEdit = (item) => {
    setEditingId(item.id);
    setEditData({ ...item });
    setError("");
  };
  const cancelEdit = () => {
    setEditingId(null);
    setEditData({});
  };

  async function save(id, revision, data) {
    if (!data.name.trim() || !data.time) {
      setError("Name and time are required");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const row = {
        id,
        kind: "schedule",
        date: null,
        category,
        revision,
        data: {
          name: data.name,
          time: data.time,
          frequency: data.frequency || "daily",
          dayOfWeek:
            data.frequency === "weekly" ? Number(data.dayOfWeek) : undefined,
          createdDate: data.createdDate || undefined,
        },
      };
      await api(
        `/shared/${ownerUserId}/commit`,
        { operations: [{ action: "put", row }] },
        crypto.randomUUID(),
      );
      await onChanged();
      setEditingId(null);
      setShowAdd(false);
      setAddData(emptyDraft);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Unable to save");
    } finally {
      setBusy(false);
    }
  }

  async function remove(id, revision) {
    setBusy(true);
    setError("");
    try {
      await api(
        `/shared/${ownerUserId}/commit`,
        { operations: [{ action: "delete", kind: "schedule", id, revision }] },
        crypto.randomUUID(),
      );
      await onChanged();
      setEditingId(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Unable to delete");
    } finally {
      setBusy(false);
    }
  }

  const sorted = Object.values(items)
    .slice()
    .sort((a, b) => (a.time || "").localeCompare(b.time || ""));

  return (
    <div id={`shared-schedule-${category}`}>
      {error && (
        <p role="alert" style={{ color: "#e74c3c" }}>
          {error}
        </p>
      )}
      {sorted.length === 0 && !showAdd && (
        <div style={styles.emptyState}>
          No recurring {label.toLowerCase()} set up yet.
        </div>
      )}
      {sorted.map((item) => {
        if (editingId === item.id)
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
                {label} name
              </label>
              <input
                type="text"
                value={editData.name}
                onChange={(e) =>
                  setEditData({ ...editData, name: e.target.value })
                }
                style={styles.editInput}
              />
              <label style={{ fontSize: "13px", color: "#666" }}>
                Frequency
              </label>
              <select
                value={editData.frequency || "daily"}
                onChange={(e) =>
                  setEditData({ ...editData, frequency: e.target.value })
                }
                style={styles.editInput}
              >
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
              </select>
              {editData.frequency === "weekly" && (
                <>
                  <label style={{ fontSize: "13px", color: "#666" }}>
                    Day of week
                  </label>
                  <select
                    value={editData.dayOfWeek ?? "1"}
                    onChange={(e) =>
                      setEditData({ ...editData, dayOfWeek: e.target.value })
                    }
                    style={styles.editInput}
                  >
                    {dayNames.map((day, idx) => (
                      <option key={idx} value={idx}>
                        {day}
                      </option>
                    ))}
                  </select>
                </>
              )}
              <label style={{ fontSize: "13px", color: "#666" }}>
                Time to remind
              </label>
              <input
                type="time"
                value={editData.time}
                onChange={(e) =>
                  setEditData({ ...editData, time: e.target.value })
                }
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
                  disabled={busy}
                  onClick={() => save(item.id, item._revision, editData)}
                  style={styles.saveButton}
                >
                  Save
                </button>
                <button
                  disabled={busy}
                  onClick={cancelEdit}
                  style={styles.cancelButton}
                >
                  Cancel
                </button>
                <button
                  disabled={busy}
                  onClick={() => remove(item.id, item._revision)}
                  style={styles.deleteButton}
                >
                  Delete
                </button>
              </div>
            </div>
          );
        return (
          <div
            key={item.id}
            onClick={isEditor ? () => startEdit(item) : undefined}
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              gap: "0.75rem",
              padding: "1rem 1.25rem",
              backgroundColor: "#fff",
              border: "2px solid #e0e0e0",
              borderRadius: "8px",
              marginBottom: "0.75rem",
              cursor: isEditor ? "pointer" : "default",
            }}
          >
            <div
              style={{
                flex: "1 1 10rem",
                minWidth: 0,
                fontWeight: "600",
                fontSize: "17px",
                color: "#333",
              }}
            >
              {item.name}
            </div>
            <div style={{ fontSize: "15px", color: "#666", fontWeight: "600" }}>
              {item.frequency === "weekly"
                ? `Weekly (${dayNames[parseInt(item.dayOfWeek, 10)]}) at ${formatTime12h(item.time)}`
                : `Daily at ${formatTime12h(item.time)}`}
            </div>
          </div>
        );
      })}
      {isEditor && !showAdd && (
        <div
          onClick={() => setShowAdd(true)}
          style={{
            textAlign: "center",
            color: "#666",
            fontWeight: "600",
            fontSize: "14px",
            cursor: "pointer",
            marginTop: "0.5rem",
          }}
        >
          + Add Recurring {label}
        </div>
      )}
      {isEditor && showAdd && (
        <div
          style={{
            padding: "1rem 1.25rem",
            backgroundColor: "#fff",
            border: "2px solid #333",
            borderRadius: "8px",
            marginTop: "0.5rem",
          }}
        >
          <label style={{ fontSize: "13px", color: "#666" }}>
            {label} name
          </label>
          <input
            type="text"
            placeholder={placeholder}
            value={addData.name}
            onChange={(e) => setAddData({ ...addData, name: e.target.value })}
            style={styles.editInput}
          />
          <label style={{ fontSize: "13px", color: "#666" }}>Frequency</label>
          <select
            value={addData.frequency}
            onChange={(e) =>
              setAddData({ ...addData, frequency: e.target.value })
            }
            style={styles.editInput}
          >
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
          </select>
          {addData.frequency === "weekly" && (
            <>
              <label style={{ fontSize: "13px", color: "#666" }}>
                Day of week
              </label>
              <select
                value={addData.dayOfWeek}
                onChange={(e) =>
                  setAddData({ ...addData, dayOfWeek: e.target.value })
                }
                style={styles.editInput}
              >
                {dayNames.map((day, idx) => (
                  <option key={idx} value={idx}>
                    {day}
                  </option>
                ))}
              </select>
            </>
          )}
          <label style={{ fontSize: "13px", color: "#666" }}>
            Time to remind
          </label>
          <input
            type="time"
            value={addData.time}
            onChange={(e) => setAddData({ ...addData, time: e.target.value })}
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
              disabled={busy}
              onClick={() => save(crypto.randomUUID(), 0, addData)}
              style={styles.button}
            >
              Add Recurring {label}
            </button>
            <button
              disabled={busy}
              onClick={() => {
                setShowAdd(false);
                setAddData(emptyDraft);
                setError("");
              }}
              style={styles.cancelButton}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function PlanForToday({
  owner,
  state,
  styles,
  formatTime12h,
  isEditor,
  today,
  date,
  setDate,
  parseLocalDate,
  formatDateLocal,
  confirmUpcomingDone,
  markUpcomingSkipped,
  clearPlanMark,
  movePlanItem,
}) {
  const [confirmingId, setConfirmingId] = useState(null);
  const [confirmingUnmarkId, setConfirmingUnmarkId] = useState(null);
  const [confirmTime, setConfirmTime] = useState("");
  const [confirmNotes, setConfirmNotes] = useState("");
  const [busy, setBusy] = useState(false);

  // Follows the day picked on the shared Timeline tab, so a missed day
  // can be caught up here and checked there.
  const isToday = date === today;
  const dayData = state.entries[date] || {};
  const planItems = planForDay(state, date, scheduledOn);
  const shiftDay = (days) => {
    const d = parseLocalDate(date);
    d.setDate(d.getDate() + days);
    setConfirmingId(null);
    setConfirmingUnmarkId(null);
    setDate(formatDateLocal(d));
  };
  const dayLabel = (options) =>
    parseLocalDate(date).toLocaleDateString("en-US", options);
  const arrowStyle = (disabled) => ({
    width: "44px",
    height: "44px",
    border: `2px solid ${disabled ? "#eee" : "#e0e0e0"}`,
    borderRadius: "10px",
    background: disabled ? "#f4f4f4" : "#fff",
    color: disabled ? "#c8c8c8" : "#333",
    fontSize: "22px",
    cursor: disabled ? "default" : "pointer",
    flexShrink: 0,
  });

  return (
    <div style={styles.card} id="shared-plan-for-today">
      <div
        style={{
          ...styles.cardTitle,
          justifyContent: "space-between",
          gap: "0.5rem",
        }}
      >
        <button
          type="button"
          aria-label="Previous day"
          onClick={() => shiftDay(-1)}
          style={arrowStyle(false)}
        >
          ‹
        </button>
        <span style={{ textAlign: "center" }}>
          {isToday
            ? "📋 Plan for Today"
            : `📋 Plan for ${dayLabel({ month: "short", day: "numeric" })}`}
        </span>
        <button
          type="button"
          aria-label="Next day"
          disabled={date >= today}
          onClick={() => shiftDay(1)}
          style={arrowStyle(date >= today)}
        >
          ›
        </button>
      </div>
      {!isToday && (
        <div
          role="status"
          style={{
            backgroundColor: "#fff3cd",
            border: "1px solid #f0c36d",
            borderRadius: "8px",
            padding: "0.6rem 0.9rem",
            fontSize: "13px",
            color: "#856404",
            marginBottom: "1rem",
          }}
        >
          ⚠️ You're viewing{" "}
          {dayLabel({ weekday: "short", month: "short", day: "numeric" })}, not
          today. Anything you confirm or skip is saved to{" "}
          {dayLabel({ month: "short", day: "numeric" })}.{" "}
          <button
            type="button"
            onClick={() => {
              setConfirmingId(null);
              setDate(today);
            }}
            style={{
              border: 0,
              padding: 0,
              background: "transparent",
              color: "#856404",
              fontSize: "13px",
              fontWeight: "600",
              textDecoration: "underline",
              cursor: "pointer",
            }}
          >
            Back to today
          </button>
        </div>
      )}
      {planItems.length === 0 && (
        <div style={styles.emptyState}>
          {isToday
            ? "No recurring activities scheduled for today."
            : "No recurring activities scheduled for this day."}
        </div>
      )}
      {planItems.map(({ item, type, scheduledDate, rowId, done, failed }) => {
        const category = PLAN_CATEGORY[type];
        const typeIcon = PLAN_ICON[category];
        if (isEditor && confirmingId === rowId) {
          return (
            <div
              key={rowId}
              style={{
                padding: "1rem 1.25rem",
                backgroundColor: "#fff",
                border: "2px solid #333",
                borderRadius: "8px",
                marginBottom: "0.75rem",
              }}
            >
              <div
                style={{
                  fontWeight: "600",
                  fontSize: "17px",
                  marginBottom: "0.75rem",
                }}
              >
                {typeIcon} {item.name}
              </div>
              <MoveTime
                item={item}
                styles={styles}
                formatTime12h={formatTime12h}
                scheduledDate={scheduledDate}
                viewedDate={date}
                onMove={async (time, moveDate) => {
                  if (
                    await movePlanItem(
                      item,
                      type,
                      scheduledDate,
                      time,
                      moveDate,
                    )
                  ) {
                    setConfirmingId(null);
                    setConfirmNotes("");
                  }
                }}
              >
                <label style={{ fontSize: "13px", color: "#666" }}>Time</label>
                <input
                  type="time"
                  value={confirmTime}
                  onChange={(e) => setConfirmTime(e.target.value)}
                  style={styles.editInput}
                />
                <label style={{ fontSize: "13px", color: "#666" }}>
                  Notes (optional)
                </label>
                <textarea
                  placeholder="e.g., dosage, duration..."
                  value={confirmNotes}
                  onChange={(e) => setConfirmNotes(e.target.value)}
                  style={{ ...styles.editInput, minHeight: "60px" }}
                />
                <div
                  style={{
                    display: "flex",
                    gap: "0.5rem",
                    marginTop: "0.5rem",
                    flexWrap: "wrap",
                    alignItems: "center",
                  }}
                >
                  <button
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        await confirmUpcomingDone(
                          item,
                          type,
                          confirmTime,
                          confirmNotes,
                          date,
                          scheduledDate,
                        );
                        setConfirmingId(null);
                        setConfirmNotes("");
                      } finally {
                        setBusy(false);
                      }
                    }}
                    style={styles.saveButton}
                  >
                    Confirm
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => {
                      setConfirmingId(null);
                      setConfirmNotes("");
                    }}
                    style={styles.cancelButton}
                  >
                    Cancel
                  </button>
                  <span
                    onClick={async () => {
                      if (busy) return;
                      setBusy(true);
                      try {
                        await markUpcomingSkipped(item, type, scheduledDate);
                        setConfirmingId(null);
                        setConfirmNotes("");
                      } finally {
                        setBusy(false);
                      }
                    }}
                    style={{
                      color: "#e74c3c",
                      fontWeight: "700",
                      fontSize: "15px",
                      cursor: "pointer",
                      marginLeft: "auto",
                    }}
                  >
                    Mark as Skipped
                  </span>
                </div>
              </MoveTime>
            </div>
          );
        }
        if (isEditor && done && confirmingUnmarkId === rowId) {
          return (
            <div
              key={rowId}
              style={{
                padding: "1rem 1.25rem",
                backgroundColor: "#fff",
                border: "2px solid #e74c3c",
                borderRadius: "8px",
                marginBottom: "0.75rem",
              }}
            >
              <div
                style={{
                  fontWeight: "600",
                  fontSize: "17px",
                  marginBottom: "0.5rem",
                }}
              >
                Unmark {typeIcon} {item.name}?
              </div>
              <div
                style={{
                  fontSize: "14px",
                  color: "#666",
                  marginBottom: "0.75rem",
                }}
              >
                This won't remove it from the Timeline log — you can delete that
                entry separately if needed.
              </div>
              <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                <button
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      if (
                        await clearPlanMark(item, type, scheduledDate, "done")
                      )
                        setConfirmingUnmarkId(null);
                    } finally {
                      setBusy(false);
                    }
                  }}
                  style={styles.deleteButton}
                >
                  Yes, Unmark
                </button>
                <button
                  onClick={() => setConfirmingUnmarkId(null)}
                  style={styles.cancelButton}
                >
                  Cancel
                </button>
              </div>
            </div>
          );
        }
        if (failed) {
          return (
            <div
              key={rowId}
              onClick={
                isEditor && !busy
                  ? async () => {
                      setBusy(true);
                      try {
                        await clearPlanMark(
                          item,
                          type,
                          scheduledDate,
                          "failed",
                        );
                      } finally {
                        setBusy(false);
                      }
                    }
                  : undefined
              }
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.75rem",
                padding: "1rem 1.25rem",
                backgroundColor: "#fdecea",
                border: "2px solid #e74c3c",
                borderRadius: "8px",
                marginBottom: "0.75rem",
                cursor: isEditor ? "pointer" : "default",
              }}
            >
              <div
                style={{
                  width: "28px",
                  height: "28px",
                  minWidth: "28px",
                  borderRadius: "50%",
                  border: "2px solid #e74c3c",
                  backgroundColor: "#e74c3c",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#fff",
                  fontSize: "16px",
                  fontWeight: "700",
                }}
              >
                ✕
              </div>
              <div style={{ fontSize: "18px" }}>{typeIcon}</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    fontWeight: "600",
                    fontSize: "17px",
                    color: "#c0392b",
                    textDecoration: "line-through",
                  }}
                >
                  {item.name}
                </div>
              </div>
              <div
                style={{
                  fontSize: "15px",
                  color: "#c0392b",
                  fontWeight: "600",
                  flexShrink: 0,
                }}
              >
                Skipped
              </div>
            </div>
          );
        }
        return (
          <div
            key={rowId}
            onClick={
              isEditor && done
                ? () => {
                    setConfirmingId(null);
                    setConfirmingUnmarkId(rowId);
                  }
                : isEditor
                  ? () => {
                      setConfirmingUnmarkId(null);
                      setConfirmingId(rowId);
                      setConfirmTime(
                        isToday || !item.time
                          ? localTime(Date.now(), state.appSettings.timezone)
                          : item.time,
                      );
                    }
                  : undefined
            }
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.75rem",
              padding: "1rem 1.25rem",
              backgroundColor: done ? "#eafaf1" : "#fff",
              border: `2px solid ${done ? "#27ae60" : "#e0e0e0"}`,
              borderRadius: "8px",
              marginBottom: "0.75rem",
              cursor: isEditor ? "pointer" : "default",
              opacity: item.movedAway && !done ? 0.6 : 1,
            }}
          >
            <div
              style={{
                width: "28px",
                height: "28px",
                minWidth: "28px",
                borderRadius: "50%",
                border: `2px solid ${done ? "#27ae60" : "#ccc"}`,
                backgroundColor: done ? "#27ae60" : "transparent",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#fff",
                fontSize: "16px",
                fontWeight: "700",
              }}
            >
              {done ? "✓" : ""}
            </div>
            <div style={{ fontSize: "18px" }}>{typeIcon}</div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                style={{
                  fontWeight: "600",
                  fontSize: "17px",
                  color: done ? "#7a9e8c" : "#333",
                  textDecoration: done ? "line-through" : "none",
                }}
              >
                {item.name}
              </div>
              {item.moved && !done && (
                <div
                  style={{ fontSize: "13px", color: "#888", marginTop: "2px" }}
                >
                  {movedNote(item, formatTime12h)}
                </div>
              )}
            </div>
            <div
              style={{
                fontSize: "15px",
                color: "#666",
                fontWeight: "600",
                flexShrink: 0,
              }}
            >
              {formatTime12h(
                (done && actualCompletionTime(dayData, item, category)) ||
                  item.time,
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default function SharedPlan({
  owner,
  state,
  styles,
  formatTime12h,
  onChanged,
  today,
  date,
  setDate,
  parseLocalDate,
  formatDateLocal,
  confirmUpcomingDone,
  markUpcomingSkipped,
  clearPlanMark,
  movePlanItem,
  saveTypicalSymptoms,
  color,
}) {
  const isEditor = owner.role === "editor";
  return (
    <>
      <PlanForToday
        owner={owner}
        state={state}
        styles={styles}
        formatTime12h={formatTime12h}
        isEditor={isEditor}
        today={today}
        date={date ?? today}
        setDate={setDate}
        parseLocalDate={parseLocalDate}
        formatDateLocal={formatDateLocal}
        confirmUpcomingDone={confirmUpcomingDone}
        markUpcomingSkipped={markUpcomingSkipped}
        clearPlanMark={clearPlanMark}
        movePlanItem={movePlanItem}
      />
      <RecurringCard
        id="shared-recurring-card"
        styles={styles}
        color={color}
        counts={{
          pills: Object.keys(state.recurringSupps || {}).length,
          activities: Object.keys(state.recurringGym || {}).length,
          meals: Object.keys(state.recurringMeals || {}).length,
        }}
      >
        {(tab) => (
          <>
            {tab === "pills" && (
              <ScheduleSection
                key="supplements"
                ownerUserId={owner.userId}
                isEditor={isEditor}
                items={state.recurringSupps}
                category="supplements"
                label="Pills"
                placeholder="e.g., Magnesium"
                styles={styles}
                formatTime12h={formatTime12h}
                onChanged={onChanged}
              />
            )}
            {tab === "activities" && (
              <ScheduleSection
                key="gym"
                ownerUserId={owner.userId}
                isEditor={isEditor}
                items={state.recurringGym}
                category="gym"
                label="Activities"
                placeholder="e.g., Light walk"
                styles={styles}
                formatTime12h={formatTime12h}
                onChanged={onChanged}
              />
            )}
            {tab === "meals" && (
              <ScheduleSection
                key="food"
                ownerUserId={owner.userId}
                isEditor={isEditor}
                items={state.recurringMeals ?? {}}
                category="food"
                label="Meals"
                placeholder="e.g., Lunch"
                styles={styles}
                formatTime12h={formatTime12h}
                onChanged={onChanged}
              />
            )}
          </>
        )}
      </RecurringCard>
      <div id="shared-typical-symptoms" style={styles.card}>
        <div style={styles.cardTitle}>🤒 Typical Symptoms</div>
        <TypicalSymptomsEditor
          symptoms={state.appSettings.typicalSymptoms || []}
          styles={styles}
          onSave={isEditor ? saveTypicalSymptoms : undefined}
        />
      </div>
    </>
  );
}
