import { useState } from "react";
import {
  PillPhotosButton,
  PillPhotosEditor,
  usePillPhotoCounts,
} from "./KeptPhotos";

/** The three kinds of recurring things, in tab order. */
export const RECURRING_KINDS = [
  { key: "pills", icon: "💊", label: "Pills", one: "pill", many: "pills" },
  {
    key: "activities",
    icon: "🏃",
    label: "Activities",
    one: "activity",
    many: "activities",
  },
  { key: "meals", icon: "🍽️", label: "Meals", one: "meal", many: "meals" },
];

/** "9 pills · 2 activities · 1 meal", or "Nothing recurring yet". */
export function recurringSummary(counts) {
  const parts = RECURRING_KINDS.filter((kind) => counts[kind.key]).map(
    (kind) =>
      `${counts[kind.key]} ${counts[kind.key] === 1 ? kind.one : kind.many}`,
  );
  return parts.length ? parts.join(" · ") : "Nothing recurring yet";
}

/**
 * One card for everything recurring: folded to a one-line summary, and
 * open, a tab per kind (Pills / Activities / Meals) with its own list and
 * + Add. `open`/`tab` can be handed in, so "Edit plan ›" can open it.
 */
export function RecurringCard({
  id = "recurring-card",
  styles,
  color,
  counts,
  open: openProp,
  setOpen: setOpenProp,
  tab: tabProp,
  setTab: setTabProp,
  children,
}) {
  const [openState, setOpenState] = useState(false);
  const [tabState, setTabState] = useState("pills");
  const open = openProp ?? openState;
  const setOpen = setOpenProp ?? setOpenState;
  const tab = tabProp ?? tabState;
  const setTab = setTabProp ?? setTabState;
  return (
    <div id={id} style={styles.card}>
      <div
        style={{ ...styles.cardTitle, cursor: "pointer" }}
        onClick={() => setOpen(!open)}
      >
        <span>🔁 Recurring</span>
        <span style={{ fontSize: "14px", color: "#666" }}>
          {open ? "▲" : "▼"}
        </span>
      </div>
      {!open ? (
        <div
          onClick={() => setOpen(true)}
          style={{ fontSize: "16px", color: "#333", cursor: "pointer" }}
        >
          {recurringSummary(counts)}
        </div>
      ) : (
        <>
          <div
            role="tablist"
            aria-label="Recurring"
            style={{
              display: "flex",
              border: `2px solid ${color}`,
              borderRadius: "10px",
              overflow: "hidden",
              marginBottom: "0.75rem",
            }}
          >
            {RECURRING_KINDS.map((kind) => {
              const on = tab === kind.key;
              return (
                <button
                  key={kind.key}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  aria-label={`${kind.label} (${counts[kind.key] || 0})`}
                  onClick={() => setTab(kind.key)}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    border: 0,
                    padding: "0.35rem 0.1rem",
                    cursor: "pointer",
                    lineHeight: 1.2,
                    background: on ? color : "#fff",
                    color: on ? "#fff" : color,
                  }}
                >
                  <span
                    style={{
                      display: "block",
                      fontSize: "15px",
                      fontWeight: 700,
                    }}
                  >
                    {kind.icon} {counts[kind.key] || 0}
                  </span>
                  <span
                    style={{
                      display: "block",
                      fontSize: "12px",
                      fontWeight: 700,
                    }}
                  >
                    {kind.label}
                  </span>
                </button>
              );
            })}
          </div>
          <div role="tabpanel">{children(tab)}</div>
        </>
      )}
    </div>
  );
}

/** An add form inside the Recurring card: a box, not a whole card. */
export const addBox = {
  marginTop: "1rem",
  padding: "1rem",
  border: "1.5px solid #e3e3e3",
  borderRadius: "10px",
  background: "#fff",
};

/** My own recurring pills, activities and meals, for the Plan tab. */
export function OwnRecurring({ model, open, setOpen, tab, setTab }) {
  const {
    styles,
    recurringSupps,
    editingRecurringId,
    editRecurringData,
    setEditRecurringData,
    dayNames,
    saveEditRecurring,
    cancelEditRecurring,
    deleteRecurring,
    startEditRecurring,
    formatTime12h,
    showAddRecurringSupp,
    setShowAddRecurringSupp,
    formData,
    setFormData,
    setRecurringSupps,
    recurringGym,
    editingGymRecurringId,
    editGymRecurringData,
    setEditGymRecurringData,
    saveEditRecurringGym,
    cancelEditRecurringGym,
    deleteRecurringGym,
    startEditRecurringGym,
    showAddRecurringGym,
    setShowAddRecurringGym,
    setRecurringGym,
    recurringMeals,
    editingMealRecurringId,
    editMealRecurringData,
    setEditMealRecurringData,
    saveEditRecurringMeal,
    cancelEditRecurringMeal,
    deleteRecurringMeal,
    startEditRecurringMeal,
    showAddRecurringMeal,
    setShowAddRecurringMeal,
    setRecurringMeals,
    getTodayDateKey,
  } = model;
  const [pillPhotoCounts, refreshPillPhotoCounts] = usePillPhotoCounts();
  const counts = {
    pills: Object.keys(recurringSupps).length,
    activities: Object.keys(recurringGym).length,
    meals: Object.keys(recurringMeals).length,
  };
  return (
    <RecurringCard
      styles={styles}
      color={model.accent}
      counts={counts}
      open={open}
      setOpen={setOpen}
      tab={tab}
      setTab={setTab}
    >
      {(tab) => (
        <>
          {tab === "pills" && (
            <>
              <>
                {Object.keys(recurringSupps).length === 0 &&
                  !showAddRecurringSupp && (
                    <div style={styles.emptyState}>No recurring pills yet.</div>
                  )}
                {Object.keys(recurringSupps).length > 0 && (
                  <>
                    {Object.values(recurringSupps)
                      .slice()
                      .sort((a, b) =>
                        (a.time || "").localeCompare(b.time || ""),
                      )
                      .map((supp) => {
                        const isEditingThis = editingRecurringId === supp.id;
                        if (isEditingThis) {
                          return (
                            <div
                              key={supp.id}
                              style={{
                                padding: "1rem 1.25rem",
                                backgroundColor: "#fff",
                                border: "2px solid #333",
                                borderRadius: "8px",
                                marginBottom: "0.75rem",
                              }}
                            >
                              <label
                                style={{
                                  fontSize: "13px",
                                  color: "#666",
                                }}
                              >
                                Pill name
                              </label>
                              <input
                                type="text"
                                value={editRecurringData.name}
                                onChange={(e) =>
                                  setEditRecurringData({
                                    ...editRecurringData,
                                    name: e.target.value,
                                  })
                                }
                                style={styles.editInput}
                              />
                              <label
                                style={{
                                  fontSize: "13px",
                                  color: "#666",
                                }}
                              >
                                Frequency
                              </label>
                              <select
                                value={editRecurringData.frequency || "daily"}
                                onChange={(e) =>
                                  setEditRecurringData({
                                    ...editRecurringData,
                                    frequency: e.target.value,
                                  })
                                }
                                style={styles.editInput}
                              >
                                <option value="daily">Daily</option>
                                <option value="weekly">Weekly</option>
                              </select>
                              {editRecurringData.frequency === "weekly" && (
                                <>
                                  <label
                                    style={{
                                      fontSize: "13px",
                                      color: "#666",
                                    }}
                                  >
                                    Day of week
                                  </label>
                                  <select
                                    value={editRecurringData.dayOfWeek ?? "1"}
                                    onChange={(e) =>
                                      setEditRecurringData({
                                        ...editRecurringData,
                                        dayOfWeek: e.target.value,
                                      })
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
                              <label
                                style={{
                                  fontSize: "13px",
                                  color: "#666",
                                }}
                              >
                                Time to remind me
                              </label>
                              <input
                                type="time"
                                value={editRecurringData.time}
                                onChange={(e) =>
                                  setEditRecurringData({
                                    ...editRecurringData,
                                    time: e.target.value,
                                  })
                                }
                                style={styles.editInput}
                              />
                              <label
                                style={{
                                  fontSize: "13px",
                                  color: "#666",
                                }}
                              >
                                Created on (leave blank if it's always applied)
                              </label>
                              <input
                                type="date"
                                value={editRecurringData.createdDate || ""}
                                onChange={(e) =>
                                  setEditRecurringData({
                                    ...editRecurringData,
                                    createdDate: e.target.value || undefined,
                                  })
                                }
                                style={styles.editInput}
                              />
                              <PillPhotosEditor
                                scheduleId={supp.id}
                                name={supp.name}
                                onChange={refreshPillPhotoCounts}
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
                                  onClick={saveEditRecurring}
                                  style={styles.saveButton}
                                >
                                  Save
                                </button>
                                <button
                                  onClick={cancelEditRecurring}
                                  style={styles.cancelButton}
                                >
                                  Cancel
                                </button>
                                <button
                                  onClick={async () =>
                                    await deleteRecurring(
                                      supp.id,
                                      supp._revision,
                                    )
                                  }
                                  style={styles.deleteButton}
                                >
                                  Delete
                                </button>
                              </div>
                            </div>
                          );
                        }
                        return (
                          <div
                            key={supp.id}
                            onClick={() => startEditRecurring(supp)}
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
                              cursor: "pointer",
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
                              {supp.name}
                              {pillPhotoCounts[supp.id] > 0 && (
                                <span style={{ marginLeft: "0.5rem" }}>
                                  <PillPhotosButton
                                    scheduleId={supp.id}
                                    name={supp.name}
                                  />
                                </span>
                              )}
                            </div>
                            <div
                              style={{
                                fontSize: "15px",
                                color: "#666",
                                fontWeight: "600",
                                flexShrink: 1,
                              }}
                            >
                              {supp.frequency === "weekly"
                                ? `Weekly (${dayNames[parseInt(supp.dayOfWeek, 10)]}) at ${formatTime12h(supp.time)}`
                                : `Daily at ${formatTime12h(supp.time)}`}
                            </div>
                          </div>
                        );
                      })}
                  </>
                )}
                {!showAddRecurringSupp && (
                  <div
                    onClick={() => setShowAddRecurringSupp(true)}
                    style={{
                      textAlign: "center",
                      color: "#666",
                      fontWeight: "600",
                      fontSize: "14px",
                      cursor: "pointer",
                      marginTop: "0.5rem",
                    }}
                  >
                    + Add Recurring Pills
                  </div>
                )}
              </>

              {showAddRecurringSupp && (
                <div id="add-recurring-pills-card" style={addBox}>
                  <div style={styles.cardTitle}>🔁 Add Recurring Pills</div>
                  <div style={styles.formGroup}>
                    <label style={styles.label}>Pill name</label>
                    <input
                      type="text"
                      placeholder="e.g., Magnesium"
                      value={formData.recurringName}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          recurringName: e.target.value,
                        })
                      }
                      style={styles.input}
                    />
                  </div>
                  <div style={styles.formGroup}>
                    <label style={styles.label}>Frequency</label>
                    <select
                      value={formData.recurringFrequency}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          recurringFrequency: e.target.value,
                        })
                      }
                      style={styles.select}
                    >
                      <option value="daily">Daily</option>
                      <option value="weekly">Weekly</option>
                    </select>
                  </div>
                  {formData.recurringFrequency === "weekly" && (
                    <div style={styles.formGroup}>
                      <label style={styles.label}>Day of week</label>
                      <select
                        value={formData.recurringDayOfWeek}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            recurringDayOfWeek: e.target.value,
                          })
                        }
                        style={styles.select}
                      >
                        {dayNames.map((day, idx) => (
                          <option key={idx} value={idx}>
                            {day}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div style={styles.formGroup}>
                    <label style={styles.label}>Time to remind me</label>
                    <input
                      type="time"
                      value={formData.recurringTime}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          recurringTime: e.target.value,
                        })
                      }
                      style={styles.input}
                    />
                  </div>
                  <div
                    style={{
                      display: "flex",
                      gap: "0.75rem",
                      flexWrap: "wrap",
                    }}
                  >
                    <button
                      onClick={async () => {
                        if (formData.recurringName && formData.recurringTime) {
                          if (
                            !(await setRecurringSupps((prev) => {
                              const id = crypto.randomUUID();
                              return {
                                ...prev,
                                [id]: {
                                  id,
                                  name: formData.recurringName,
                                  time: formData.recurringTime,
                                  frequency: formData.recurringFrequency,
                                  dayOfWeek:
                                    formData.recurringFrequency === "weekly"
                                      ? formData.recurringDayOfWeek
                                      : undefined,
                                  createdDate: getTodayDateKey(),
                                },
                              };
                            }))
                          )
                            return false;
                          setFormData({
                            ...formData,
                            recurringName: "",
                            recurringTime: "",
                            recurringFrequency: "daily",
                            recurringDayOfWeek: "1",
                          });
                          setShowAddRecurringSupp(false);
                        }
                      }}
                      style={styles.button}
                    >
                      Add Recurring Pills
                    </button>
                    <button
                      onClick={() => setShowAddRecurringSupp(false)}
                      style={styles.cancelButton}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
          {tab === "activities" && (
            <>
              <>
                {Object.keys(recurringGym).length === 0 &&
                  !showAddRecurringGym && (
                    <div style={styles.emptyState}>
                      No physical activities yet.
                    </div>
                  )}
                {Object.keys(recurringGym).length > 0 && (
                  <>
                    {Object.values(recurringGym)
                      .slice()
                      .sort((a, b) =>
                        (a.time || "").localeCompare(b.time || ""),
                      )
                      .map((item) => {
                        const isEditingThis = editingGymRecurringId === item.id;
                        if (isEditingThis) {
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
                              <label
                                style={{
                                  fontSize: "13px",
                                  color: "#666",
                                }}
                              >
                                Activity name
                              </label>
                              <input
                                type="text"
                                value={editGymRecurringData.name}
                                onChange={(e) =>
                                  setEditGymRecurringData({
                                    ...editGymRecurringData,
                                    name: e.target.value,
                                  })
                                }
                                style={styles.editInput}
                              />
                              <label
                                style={{
                                  fontSize: "13px",
                                  color: "#666",
                                }}
                              >
                                Frequency
                              </label>
                              <select
                                value={
                                  editGymRecurringData.frequency || "daily"
                                }
                                onChange={(e) =>
                                  setEditGymRecurringData({
                                    ...editGymRecurringData,
                                    frequency: e.target.value,
                                  })
                                }
                                style={styles.editInput}
                              >
                                <option value="daily">Daily</option>
                                <option value="weekly">Weekly</option>
                              </select>
                              {editGymRecurringData.frequency === "weekly" && (
                                <>
                                  <label
                                    style={{
                                      fontSize: "13px",
                                      color: "#666",
                                    }}
                                  >
                                    Day of week
                                  </label>
                                  <select
                                    value={
                                      editGymRecurringData.dayOfWeek ?? "1"
                                    }
                                    onChange={(e) =>
                                      setEditGymRecurringData({
                                        ...editGymRecurringData,
                                        dayOfWeek: e.target.value,
                                      })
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
                              <label
                                style={{
                                  fontSize: "13px",
                                  color: "#666",
                                }}
                              >
                                Time to remind me
                              </label>
                              <input
                                type="time"
                                value={editGymRecurringData.time}
                                onChange={(e) =>
                                  setEditGymRecurringData({
                                    ...editGymRecurringData,
                                    time: e.target.value,
                                  })
                                }
                                style={styles.editInput}
                              />
                              <label
                                style={{
                                  fontSize: "13px",
                                  color: "#666",
                                }}
                              >
                                Created on (leave blank if it's always applied)
                              </label>
                              <input
                                type="date"
                                value={editGymRecurringData.createdDate || ""}
                                onChange={(e) =>
                                  setEditGymRecurringData({
                                    ...editGymRecurringData,
                                    createdDate: e.target.value || undefined,
                                  })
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
                                  onClick={saveEditRecurringGym}
                                  style={styles.saveButton}
                                >
                                  Save
                                </button>
                                <button
                                  onClick={cancelEditRecurringGym}
                                  style={styles.cancelButton}
                                >
                                  Cancel
                                </button>
                                <button
                                  onClick={async () =>
                                    await deleteRecurringGym(
                                      item.id,
                                      item._revision,
                                    )
                                  }
                                  style={styles.deleteButton}
                                >
                                  Delete
                                </button>
                              </div>
                            </div>
                          );
                        }
                        return (
                          <div
                            key={item.id}
                            onClick={() => startEditRecurringGym(item)}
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
                              cursor: "pointer",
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
                            <div
                              style={{
                                fontSize: "15px",
                                color: "#666",
                                fontWeight: "600",
                                flexShrink: 1,
                              }}
                            >
                              {item.frequency === "weekly"
                                ? `Weekly (${dayNames[parseInt(item.dayOfWeek, 10)]}) at ${formatTime12h(item.time)}`
                                : `Daily at ${formatTime12h(item.time)}`}
                            </div>
                          </div>
                        );
                      })}
                  </>
                )}
                {!showAddRecurringGym && (
                  <div
                    onClick={() => setShowAddRecurringGym(true)}
                    style={{
                      textAlign: "center",
                      color: "#666",
                      fontWeight: "600",
                      fontSize: "14px",
                      cursor: "pointer",
                      marginTop: "0.5rem",
                    }}
                  >
                    + Add Physical Activity
                  </div>
                )}
              </>

              {showAddRecurringGym && (
                <div style={addBox}>
                  <div style={styles.cardTitle}>🔁 Add Physical Activity</div>
                  <div style={styles.formGroup}>
                    <label style={styles.label}>Activity name</label>
                    <input
                      type="text"
                      placeholder="e.g., Planet Fitness — Leg Day"
                      value={formData.recurringGymName}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          recurringGymName: e.target.value,
                        })
                      }
                      style={styles.input}
                    />
                  </div>
                  <div style={styles.formGroup}>
                    <label style={styles.label}>Frequency</label>
                    <select
                      value={formData.recurringGymFrequency}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          recurringGymFrequency: e.target.value,
                        })
                      }
                      style={styles.select}
                    >
                      <option value="daily">Daily</option>
                      <option value="weekly">Weekly</option>
                    </select>
                  </div>
                  {formData.recurringGymFrequency === "weekly" && (
                    <div style={styles.formGroup}>
                      <label style={styles.label}>Day of week</label>
                      <select
                        value={formData.recurringGymDayOfWeek}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            recurringGymDayOfWeek: e.target.value,
                          })
                        }
                        style={styles.select}
                      >
                        {dayNames.map((day, idx) => (
                          <option key={idx} value={idx}>
                            {day}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div style={styles.formGroup}>
                    <label style={styles.label}>Time to remind me</label>
                    <input
                      type="time"
                      value={formData.recurringGymTime}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          recurringGymTime: e.target.value,
                        })
                      }
                      style={styles.input}
                    />
                  </div>
                  <div
                    style={{
                      display: "flex",
                      gap: "0.75rem",
                      flexWrap: "wrap",
                    }}
                  >
                    <button
                      onClick={async () => {
                        if (
                          formData.recurringGymName &&
                          formData.recurringGymTime
                        ) {
                          if (
                            !(await setRecurringGym((prev) => {
                              const id = crypto.randomUUID();
                              return {
                                ...prev,
                                [id]: {
                                  id,
                                  name: formData.recurringGymName,
                                  time: formData.recurringGymTime,
                                  frequency: formData.recurringGymFrequency,
                                  dayOfWeek:
                                    formData.recurringGymFrequency === "weekly"
                                      ? formData.recurringGymDayOfWeek
                                      : undefined,
                                  createdDate: getTodayDateKey(),
                                },
                              };
                            }))
                          )
                            return false;
                          setFormData({
                            ...formData,
                            recurringGymName: "",
                            recurringGymTime: "",
                            recurringGymFrequency: "daily",
                            recurringGymDayOfWeek: "1",
                          });
                          setShowAddRecurringGym(false);
                        }
                      }}
                      style={styles.button}
                    >
                      Add Physical Activity
                    </button>
                    <button
                      onClick={() => setShowAddRecurringGym(false)}
                      style={styles.cancelButton}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
          {tab === "meals" && (
            <>
              <>
                {Object.keys(recurringMeals).length === 0 &&
                  !showAddRecurringMeal && (
                    <div style={styles.emptyState}>No recurring meals yet.</div>
                  )}
                {Object.keys(recurringMeals).length > 0 && (
                  <>
                    {Object.values(recurringMeals)
                      .slice()
                      .sort((a, b) =>
                        (a.time || "").localeCompare(b.time || ""),
                      )
                      .map((item) => {
                        const isEditingThis =
                          editingMealRecurringId === item.id;
                        if (isEditingThis) {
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
                              <label
                                style={{
                                  fontSize: "13px",
                                  color: "#666",
                                }}
                              >
                                Meal name
                              </label>
                              <input
                                type="text"
                                value={editMealRecurringData.name}
                                onChange={(e) =>
                                  setEditMealRecurringData({
                                    ...editMealRecurringData,
                                    name: e.target.value,
                                  })
                                }
                                style={styles.editInput}
                              />
                              <label
                                style={{
                                  fontSize: "13px",
                                  color: "#666",
                                }}
                              >
                                Frequency
                              </label>
                              <select
                                value={
                                  editMealRecurringData.frequency || "daily"
                                }
                                onChange={(e) =>
                                  setEditMealRecurringData({
                                    ...editMealRecurringData,
                                    frequency: e.target.value,
                                  })
                                }
                                style={styles.editInput}
                              >
                                <option value="daily">Daily</option>
                                <option value="weekly">Weekly</option>
                              </select>
                              {editMealRecurringData.frequency === "weekly" && (
                                <>
                                  <label
                                    style={{
                                      fontSize: "13px",
                                      color: "#666",
                                    }}
                                  >
                                    Day of week
                                  </label>
                                  <select
                                    value={
                                      editMealRecurringData.dayOfWeek ?? "1"
                                    }
                                    onChange={(e) =>
                                      setEditMealRecurringData({
                                        ...editMealRecurringData,
                                        dayOfWeek: e.target.value,
                                      })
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
                              <label
                                style={{
                                  fontSize: "13px",
                                  color: "#666",
                                }}
                              >
                                Time to remind me
                              </label>
                              <input
                                type="time"
                                value={editMealRecurringData.time}
                                onChange={(e) =>
                                  setEditMealRecurringData({
                                    ...editMealRecurringData,
                                    time: e.target.value,
                                  })
                                }
                                style={styles.editInput}
                              />
                              <label
                                style={{
                                  fontSize: "13px",
                                  color: "#666",
                                }}
                              >
                                Created on (leave blank if it's always applied)
                              </label>
                              <input
                                type="date"
                                value={editMealRecurringData.createdDate || ""}
                                onChange={(e) =>
                                  setEditMealRecurringData({
                                    ...editMealRecurringData,
                                    createdDate: e.target.value || undefined,
                                  })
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
                                  onClick={saveEditRecurringMeal}
                                  style={styles.saveButton}
                                >
                                  Save
                                </button>
                                <button
                                  onClick={cancelEditRecurringMeal}
                                  style={styles.cancelButton}
                                >
                                  Cancel
                                </button>
                                <button
                                  onClick={async () =>
                                    await deleteRecurringMeal(
                                      item.id,
                                      item._revision,
                                    )
                                  }
                                  style={styles.deleteButton}
                                >
                                  Delete
                                </button>
                              </div>
                            </div>
                          );
                        }
                        return (
                          <div
                            key={item.id}
                            onClick={() => startEditRecurringMeal(item)}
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
                              cursor: "pointer",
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
                            <div
                              style={{
                                fontSize: "15px",
                                color: "#666",
                                fontWeight: "600",
                                flexShrink: 1,
                              }}
                            >
                              {item.frequency === "weekly"
                                ? `Weekly (${dayNames[parseInt(item.dayOfWeek, 10)]}) at ${formatTime12h(item.time)}`
                                : `Daily at ${formatTime12h(item.time)}`}
                            </div>
                          </div>
                        );
                      })}
                  </>
                )}
                {!showAddRecurringMeal && (
                  <div
                    onClick={() => setShowAddRecurringMeal(true)}
                    style={{
                      textAlign: "center",
                      color: "#666",
                      fontWeight: "600",
                      fontSize: "14px",
                      cursor: "pointer",
                      marginTop: "0.5rem",
                    }}
                  >
                    + Add Recurring Meal
                  </div>
                )}
              </>

              {showAddRecurringMeal && (
                <div id="add-recurring-meal-card" style={addBox}>
                  <div style={styles.cardTitle}>🍽️ Add Recurring Meal</div>
                  <div style={styles.formGroup}>
                    <label style={styles.label}>Meal name</label>
                    <input
                      type="text"
                      placeholder="e.g., Lunch"
                      value={formData.recurringMealName}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          recurringMealName: e.target.value,
                        })
                      }
                      style={styles.input}
                    />
                  </div>
                  <div style={styles.formGroup}>
                    <label style={styles.label}>Frequency</label>
                    <select
                      value={formData.recurringMealFrequency}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          recurringMealFrequency: e.target.value,
                        })
                      }
                      style={styles.select}
                    >
                      <option value="daily">Daily</option>
                      <option value="weekly">Weekly</option>
                    </select>
                  </div>
                  {formData.recurringMealFrequency === "weekly" && (
                    <div style={styles.formGroup}>
                      <label style={styles.label}>Day of week</label>
                      <select
                        value={formData.recurringMealDayOfWeek}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            recurringMealDayOfWeek: e.target.value,
                          })
                        }
                        style={styles.select}
                      >
                        {dayNames.map((day, idx) => (
                          <option key={idx} value={idx}>
                            {day}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div style={styles.formGroup}>
                    <label style={styles.label}>Time to remind me</label>
                    <input
                      type="time"
                      value={formData.recurringMealTime}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          recurringMealTime: e.target.value,
                        })
                      }
                      style={styles.input}
                    />
                  </div>
                  <div
                    style={{
                      display: "flex",
                      gap: "0.75rem",
                      flexWrap: "wrap",
                    }}
                  >
                    <button
                      onClick={async () => {
                        if (
                          formData.recurringMealName &&
                          formData.recurringMealTime
                        ) {
                          if (
                            !(await setRecurringMeals((prev) => {
                              const id = crypto.randomUUID();
                              return {
                                ...prev,
                                [id]: {
                                  id,
                                  name: formData.recurringMealName,
                                  time: formData.recurringMealTime,
                                  frequency: formData.recurringMealFrequency,
                                  dayOfWeek:
                                    formData.recurringMealFrequency === "weekly"
                                      ? formData.recurringMealDayOfWeek
                                      : undefined,
                                  createdDate: getTodayDateKey(),
                                },
                              };
                            }))
                          )
                            return false;
                          setFormData({
                            ...formData,
                            recurringMealName: "",
                            recurringMealTime: "",
                            recurringMealFrequency: "daily",
                            recurringMealDayOfWeek: "1",
                          });
                          setShowAddRecurringMeal(false);
                        }
                      }}
                      style={styles.button}
                    >
                      Add Recurring Meal
                    </button>
                    <button
                      onClick={() => setShowAddRecurringMeal(false)}
                      style={styles.cancelButton}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </>
      )}
    </RecurringCard>
  );
}
