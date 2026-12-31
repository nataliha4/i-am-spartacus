import { useEffect, useState } from "react";
import { AccountTools } from "../AccountTools";
import {
  TypicalSymptomsEditor,
  typicalSymptomsSummary,
} from "./TypicalSymptoms";
import { toKg, weightInputValue, formatWeight } from "../../shared/units";
import { PhotoNotesEditor, photoNotesSummary } from "./PhotoNotes";
import { HeightEditor, formatHeight } from "./Height";
import {
  PillPhotosButton,
  PillPhotosEditor,
  usePillPhotoCounts,
} from "./KeptPhotos";
import { usePhotoImport } from "./AddPhotoToMeal";
import { HomeCardsEditor, homeCardsSummary } from "./HomeCards";
import { FamilySharing, familySummary } from "./Family";

/**
 * A Settings card folded to its title and a one-line summary; tapping it
 * opens the card. Every card starts folded when Settings opens.
 */
export function FoldCard({ id, styles, title, summary, children }) {
  const [open, setOpen] = useState(false);
  return (
    <div id={id} style={styles.card}>
      <div
        style={{ ...styles.cardTitle, cursor: "pointer" }}
        onClick={() => setOpen((v) => !v)}
      >
        <span>{title}</span>
        <span style={{ fontSize: "14px", color: "#666" }}>
          {open ? "▲" : "▼"}
        </span>
      </div>
      {open ? (
        children
      ) : (
        <div
          onClick={() => setOpen(true)}
          style={{ fontSize: "16px", color: "#333", cursor: "pointer" }}
        >
          {summary}
        </div>
      )}
    </div>
  );
}

/** "6 pills: Nail treatment, Magnesium, +4 more" for a set of schedules. */
function summaryOf(schedules, one, many, none) {
  const names = Object.values(schedules || {})
    .sort((a, b) => String(a.time || "").localeCompare(String(b.time || "")))
    .map((item) => item.name);
  if (names.length === 0) return none;
  const shown = names.slice(0, 2).join(", ");
  const more = names.length > 2 ? `, +${names.length - 2} more` : "";
  return `${names.length} ${names.length === 1 ? one : many}: ${shown}${more}`;
}

export default function Settings({ model, email, onLogout, onDeleted }) {
  const {
    styles,
    appSettings: savedSettings,
    setAppSettings: persistSettings,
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
  const [appSettings, setDraftSettings] = useState(savedSettings);
  const [dirty, setDirty] = useState(false);
  const [targetWeightExpanded, setTargetWeightExpanded] = useState(false);
  const [fastingGoalExpanded, setFastingGoalExpanded] = useState(false);
  // Persisted immediately on toggle (no Save button), so the checkbox needs
  // its own optimistic state: without a synchronous local update, React's
  // controlled `checked` keeps the pre-click value until the save round
  // trip resolves, and the click appears to do nothing.
  const [hideVitalsCard, setHideVitalsCard] = useState(
    !!savedSettings.hideVitalsCard,
  );
  const [hideSleepCard, setHideSleepCard] = useState(
    !!savedSettings.hideSleepCard,
  );
  useEffect(() => {
    setHideVitalsCard(!!savedSettings.hideVitalsCard);
    setHideSleepCard(!!savedSettings.hideSleepCard);
  }, [savedSettings.hideVitalsCard, savedSettings.hideSleepCard]);
  const notTracked = [
    hideVitalsCard && "Blood Pressure",
    hideSleepCard && "Sleep",
  ].filter(Boolean);
  const trackedSummary = notTracked.length
    ? `Not tracking: ${notTracked.join(", ")}`
    : "Tracking everything";
  const weightUnit = appSettings.weightUnit || "kg";
  // Shown/typed in the current unit; converted to kg only when saved, so
  // the stored value never depends on which unit happened to be selected
  // while editing.
  const [targetWeightInput, setTargetWeightInput] = useState(() =>
    savedSettings.targetWeight
      ? String(
          weightInputValue(
            parseFloat(savedSettings.targetWeight),
            savedSettings.weightUnit || "kg",
          ),
        )
      : "",
  );
  useEffect(() => {
    if (!dirty) {
      setDraftSettings(savedSettings);
      setTargetWeightInput(
        savedSettings.targetWeight
          ? String(
              weightInputValue(
                parseFloat(savedSettings.targetWeight),
                savedSettings.weightUnit || "kg",
              ),
            )
          : "",
      );
    }
  }, [savedSettings, dirty]);
  const [settingsSavedFlash, setSettingsSavedFlash] = useState(null);
  const setAppSettings = async (value) => {
    setDraftSettings(value);
    setDirty(true);
    setSettingsSavedFlash(null);
    return true;
  };
  // Photo reading notes only matter where the server can read photos.
  const photoImport = usePhotoImport();
  const [pillPhotoCounts, refreshPillPhotoCounts] = usePillPhotoCounts();
  return (
    <div style={styles.content}>
      <FoldCard
        id="home-cards-card"
        styles={styles}
        title="🏠 Home cards"
        summary={homeCardsSummary(savedSettings)}
      >
        <HomeCardsEditor
          settings={savedSettings}
          onSave={persistSettings}
          color={model.accent}
          whose="your"
        />
      </FoldCard>
      <div id="target-weight-card" style={styles.card}>
        <div
          style={{ ...styles.cardTitle, cursor: "pointer" }}
          onClick={() => setTargetWeightExpanded((v) => !v)}
        >
          <span>⚖️ Target Weight</span>
          <span style={{ fontSize: "14px", color: "#666" }}>
            {targetWeightExpanded ? "▲" : "▼"}
          </span>
        </div>
        {settingsSavedFlash === "targetWeight" && (
          <div
            style={{
              fontSize: "13px",
              color: "#27ae60",
              fontWeight: "600",
              marginBottom: "0.4rem",
            }}
          >
            ✓ Saved
          </div>
        )}
        {!targetWeightExpanded && (
          <div
            onClick={() => setTargetWeightExpanded(true)}
            style={{ fontSize: "16px", color: "#333", cursor: "pointer" }}
          >
            {savedSettings.targetWeight
              ? `Target: ${formatWeight(parseFloat(savedSettings.targetWeight), savedSettings.weightUnit || "kg")}`
              : "Not set"}
          </div>
        )}
        {targetWeightExpanded && (
          <>
            <div style={styles.twoColumnForm}>
              <div style={styles.formGroup}>
                <label style={styles.label}>Target weight ({weightUnit})</label>
                <input
                  type="number"
                  step="0.1"
                  placeholder="e.g., 70"
                  value={targetWeightInput}
                  onChange={(e) => {
                    setTargetWeightInput(e.target.value);
                    setDirty(true);
                    setSettingsSavedFlash(null);
                  }}
                  style={styles.input}
                />
              </div>
              <div style={styles.formGroup}>
                <label style={styles.label} htmlFor="settings-weight-unit">
                  Unit
                </label>
                <select
                  id="settings-weight-unit"
                  value={weightUnit}
                  onChange={async (e) => {
                    const newUnit = e.target.value;
                    const currentKg = targetWeightInput
                      ? toKg(parseFloat(targetWeightInput), weightUnit)
                      : null;
                    if (
                      !(await setAppSettings({
                        ...appSettings,
                        weightUnit: newUnit,
                      }))
                    )
                      return false;
                    setTargetWeightInput(
                      currentKg !== null
                        ? String(weightInputValue(currentKg, newUnit))
                        : "",
                    );
                  }}
                  style={styles.select}
                >
                  <option value="kg">kg</option>
                  <option value="lbs">lbs</option>
                </select>
              </div>
            </div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.5rem",
                marginTop: "0.75rem",
                marginBottom: "0.75rem",
              }}
            >
              <input
                id="settings-hide-weight-card"
                type="checkbox"
                checked={!!appSettings.hideWeightCard}
                onChange={async (e) => {
                  if (
                    !(await setAppSettings({
                      ...appSettings,
                      hideWeightCard: e.target.checked,
                    }))
                  )
                    return false;
                }}
              />
              <label
                htmlFor="settings-hide-weight-card"
                style={{ fontSize: "14px" }}
              >
                Do not track
              </label>
            </div>
            <button
              style={styles.saveButton}
              onClick={async () => {
                const toSave = {
                  ...appSettings,
                  targetWeight: targetWeightInput
                    ? toKg(parseFloat(targetWeightInput), weightUnit)
                    : "",
                };
                if (await persistSettings(toSave)) {
                  setDraftSettings(toSave);
                  setDirty(false);
                  setSettingsSavedFlash("targetWeight");
                  setTargetWeightExpanded(false);
                }
              }}
            >
              Save
            </button>
          </>
        )}
      </div>

      <FoldCard
        id="height-card"
        styles={styles}
        title="📏 Height"
        summary={
          formatHeight(savedSettings.heightCm, savedSettings.weightUnit) ||
          "Not set"
        }
      >
        <HeightEditor
          heightCm={savedSettings.heightCm}
          weightUnit={savedSettings.weightUnit || "kg"}
          styles={styles}
          onSave={(heightCm) => persistSettings({ ...savedSettings, heightCm })}
        />
      </FoldCard>

      <div id="fasting-goal-card" style={styles.card}>
        <div
          style={{ ...styles.cardTitle, cursor: "pointer" }}
          onClick={() => setFastingGoalExpanded((v) => !v)}
        >
          <span>⏳ Fasting Goal</span>
          <span style={{ fontSize: "14px", color: "#666" }}>
            {fastingGoalExpanded ? "▲" : "▼"}
          </span>
        </div>
        {settingsSavedFlash === "fastingGoal" && (
          <div
            style={{
              fontSize: "13px",
              color: "#27ae60",
              fontWeight: "600",
              marginBottom: "0.4rem",
            }}
          >
            ✓ Saved
          </div>
        )}
        {!fastingGoalExpanded && (
          <div
            onClick={() => setFastingGoalExpanded(true)}
            style={{ fontSize: "16px", color: "#333", cursor: "pointer" }}
          >
            {`Goal: ${savedSettings.fastingGoalHours}h, starts at ${formatTime12h(savedSettings.fastingStartTime)}`}
          </div>
        )}
        {fastingGoalExpanded && (
          <>
            <div style={styles.twoColumnForm}>
              <div style={styles.formGroup}>
                <label style={styles.label}>Goal hours</label>
                <input
                  type="number"
                  step="0.5"
                  value={appSettings.fastingGoalHours}
                  onChange={async (e) => {
                    if (
                      !(await setAppSettings({
                        ...appSettings,
                        fastingGoalHours: parseFloat(e.target.value) || 0,
                      }))
                    )
                      return false;
                  }}
                  style={styles.input}
                />
              </div>
              <div style={styles.formGroup}>
                <label style={styles.label}>Daily start time</label>
                <input
                  type="time"
                  value={appSettings.fastingStartTime}
                  onChange={async (e) => {
                    if (
                      !(await setAppSettings({
                        ...appSettings,
                        fastingStartTime: e.target.value,
                      }))
                    )
                      return false;
                  }}
                  style={styles.input}
                />
              </div>
            </div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.5rem",
                marginTop: "0.75rem",
                marginBottom: "0.75rem",
              }}
            >
              <input
                id="settings-hide-fasting-card"
                type="checkbox"
                checked={!!appSettings.hideFastingCard}
                onChange={async (e) => {
                  if (
                    !(await setAppSettings({
                      ...appSettings,
                      hideFastingCard: e.target.checked,
                    }))
                  )
                    return false;
                }}
              />
              <label
                htmlFor="settings-hide-fasting-card"
                style={{ fontSize: "14px" }}
              >
                Do not track
              </label>
            </div>
            <button
              style={styles.saveButton}
              onClick={async () => {
                const toSave = {
                  ...appSettings,
                  targetWeight: targetWeightInput
                    ? toKg(parseFloat(targetWeightInput), weightUnit)
                    : "",
                };
                if (await persistSettings(toSave)) {
                  setDraftSettings(toSave);
                  setDirty(false);
                  setSettingsSavedFlash("fastingGoal");
                  setFastingGoalExpanded(false);
                }
              }}
            >
              Save
            </button>
          </>
        )}
      </div>
      <FoldCard
        id="tracked-categories-card"
        styles={styles}
        title="📋 Tracked Categories"
        summary={trackedSummary}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "0.5rem",
            marginTop: "0.5rem",
          }}
        >
          <input
            id="settings-hide-vitals-card"
            type="checkbox"
            checked={hideVitalsCard}
            onChange={async (e) => {
              const checked = e.target.checked;
              setHideVitalsCard(checked);
              if (
                !(await persistSettings({
                  ...savedSettings,
                  hideVitalsCard: checked,
                }))
              )
                setHideVitalsCard(!checked);
            }}
          />
          <label
            htmlFor="settings-hide-vitals-card"
            style={{ fontSize: "14px" }}
          >
            Do not track Blood Pressure
          </label>
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "0.5rem",
            marginTop: "0.5rem",
            marginBottom: "0.5rem",
          }}
        >
          <input
            id="settings-hide-sleep-card"
            type="checkbox"
            checked={hideSleepCard}
            onChange={async (e) => {
              const checked = e.target.checked;
              setHideSleepCard(checked);
              if (
                !(await persistSettings({
                  ...savedSettings,
                  hideSleepCard: checked,
                }))
              )
                setHideSleepCard(!checked);
            }}
          />
          <label
            htmlFor="settings-hide-sleep-card"
            style={{ fontSize: "14px" }}
          >
            Do not track Sleep
          </label>
        </div>
      </FoldCard>
      <FoldCard
        id="typical-symptoms-card"
        styles={styles}
        title="🤒 Typical Symptoms"
        summary={typicalSymptomsSummary(savedSettings.typicalSymptoms)}
      >
        <TypicalSymptomsEditor
          symptoms={savedSettings.typicalSymptoms || []}
          styles={styles}
          onSave={(typicalSymptoms) =>
            persistSettings({ ...savedSettings, typicalSymptoms })
          }
          symptomLinks={savedSettings.symptomLinks}
          onSaveLinks={(symptomLinks) =>
            persistSettings({ ...savedSettings, symptomLinks })
          }
        />
      </FoldCard>
      {photoImport && (
        <FoldCard
          id="photo-notes-card"
          styles={styles}
          title="📷 Photo reading notes"
          summary={photoNotesSummary(savedSettings.photoNotes)}
        >
          <PhotoNotesEditor
            notes={savedSettings.photoNotes || ""}
            styles={styles}
            onSave={(photoNotes) =>
              persistSettings({
                ...savedSettings,
                photoNotes: photoNotes || undefined,
              })
            }
          />
        </FoldCard>
      )}

      <FoldCard
        id="recurring-pills-card"
        styles={styles}
        title="🔁 Recurring Pills"
        summary={summaryOf(
          recurringSupps,
          "pill",
          "pills",
          "No recurring pills yet",
        )}
      >
        {Object.keys(recurringSupps).length === 0 && !showAddRecurringSupp && (
          <div style={styles.emptyState}>No recurring pills yet.</div>
        )}
        {Object.keys(recurringSupps).length > 0 && (
          <>
            {Object.values(recurringSupps)
              .slice()
              .sort((a, b) => (a.time || "").localeCompare(b.time || ""))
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
                            await deleteRecurring(supp.id, supp._revision)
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
      </FoldCard>

      {showAddRecurringSupp && (
        <div id="add-recurring-pills-card" style={styles.card}>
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

      <FoldCard
        id="physical-activities-card"
        styles={styles}
        title="🔁 Physical Activities"
        summary={summaryOf(
          recurringGym,
          "activity",
          "activities",
          "No physical activities yet",
        )}
      >
        {Object.keys(recurringGym).length === 0 && !showAddRecurringGym && (
          <div style={styles.emptyState}>No physical activities yet.</div>
        )}
        {Object.keys(recurringGym).length > 0 && (
          <>
            {Object.values(recurringGym)
              .slice()
              .sort((a, b) => (a.time || "").localeCompare(b.time || ""))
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
                        value={editGymRecurringData.frequency || "daily"}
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
                            value={editGymRecurringData.dayOfWeek ?? "1"}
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
                            await deleteRecurringGym(item.id, item._revision)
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
      </FoldCard>

      {showAddRecurringGym && (
        <div style={styles.card}>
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
                if (formData.recurringGymName && formData.recurringGymTime) {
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

      <FoldCard
        id="recurring-meals-card"
        styles={styles}
        title="🍽️ Recurring Meals"
        summary={summaryOf(
          recurringMeals,
          "meal",
          "meals",
          "No recurring meals yet",
        )}
      >
        {Object.keys(recurringMeals).length === 0 && !showAddRecurringMeal && (
          <div style={styles.emptyState}>No recurring meals yet.</div>
        )}
        {Object.keys(recurringMeals).length > 0 && (
          <>
            {Object.values(recurringMeals)
              .slice()
              .sort((a, b) => (a.time || "").localeCompare(b.time || ""))
              .map((item) => {
                const isEditingThis = editingMealRecurringId === item.id;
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
                        value={editMealRecurringData.frequency || "daily"}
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
                            value={editMealRecurringData.dayOfWeek ?? "1"}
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
                            await deleteRecurringMeal(item.id, item._revision)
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
      </FoldCard>

      {showAddRecurringMeal && (
        <div id="add-recurring-meal-card" style={styles.card}>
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
                if (formData.recurringMealName && formData.recurringMealTime) {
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

      <FoldCard
        id="family-sharing-card"
        styles={styles}
        title="👪 Family sharing"
        summary={familySummary(model.shares)}
      >
        <FamilySharing model={model} />
      </FoldCard>

      <AccountTools email={email} onLogout={onLogout} onDeleted={onDeleted} />
    </div>
  );
}

/**
 * Settings while on someone who shares: for now just their Home cards
 * (their other settings stay with them).
 */
export function SharedSettings({ model, whose }) {
  const { styles, appSettings, setAppSettings, canEdit } = model;
  return (
    <div style={styles.content}>
      <FoldCard
        id="home-cards-card"
        styles={styles}
        title="🏠 Home cards"
        summary={homeCardsSummary(appSettings)}
      >
        {canEdit ? (
          <HomeCardsEditor
            settings={appSettings}
            onSave={setAppSettings}
            color={model.accent}
            whose={whose}
            canTrack={false}
          />
        ) : (
          <div style={{ fontSize: "14px", color: "#666" }}>
            Only someone with edit access can change these.
          </div>
        )}
      </FoldCard>
    </div>
  );
}
