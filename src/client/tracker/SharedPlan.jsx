import { useState } from "react";
import { api, ApiError } from "../api";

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

function ScheduleSection({
  ownerUserId,
  isEditor,
  items,
  category,
  icon,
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
    <div style={styles.card}>
      <div style={styles.cardTitle}>
        {icon} Recurring {label}
      </div>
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

export default function SharedPlan({
  owner,
  state,
  styles,
  formatTime12h,
  onChanged,
}) {
  const isEditor = owner.role === "editor";
  return (
    <>
      <ScheduleSection
        ownerUserId={owner.userId}
        isEditor={isEditor}
        items={state.recurringSupps}
        category="supplements"
        icon="💊"
        label="Pills"
        placeholder="e.g., Magnesium"
        styles={styles}
        formatTime12h={formatTime12h}
        onChanged={onChanged}
      />
      <ScheduleSection
        ownerUserId={owner.userId}
        isEditor={isEditor}
        items={state.recurringGym}
        category="gym"
        icon="🏋️"
        label="Activities"
        placeholder="e.g., Light walk"
        styles={styles}
        formatTime12h={formatTime12h}
        onChanged={onChanged}
      />
    </>
  );
}
