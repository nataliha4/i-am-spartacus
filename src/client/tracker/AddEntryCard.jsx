import { useEffect, useRef, useState } from "react";
import NoteLine from "./NoteLine";
import { SymptomPicker, relationChip } from "./TypicalSymptoms";
import { RELATIONS, contextLines, linksFor } from "./symptomContext";
import AddPhotoToMeal, { usePhotoImport } from "./AddPhotoToMeal";
import ScreenshotImport from "./ScreenshotImport";
import { EntryForm } from "./Family";
import { useTracker } from "../TrackerProvider";
import { keepCopies, keepPhotos } from "./EntryPhotos";
import { PendingPhotos, keepVisitPhotos } from "./KeptPhotos";
import { readNextSteps, useVisitReading } from "./NextSteps";
import { hoursMinutesToDecimal, toKg } from "../../shared/units";

/** A text box that starts one line tall and grows with what's typed. */
function GrowingText({ value, onChange, style, ...props }) {
  const ref = useRef(null);
  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    box.style.height = "auto";
    box.style.height = `${box.scrollHeight + 4}px`;
  }, [value]);
  return (
    <textarea
      {...props}
      ref={ref}
      rows={1}
      value={value || ""}
      onChange={(event) => onChange(event.target.value)}
      style={{
        ...style,
        minHeight: 0,
        padding: "0.75rem 1rem",
        fontSize: "18px",
        resize: "none",
        overflow: "hidden",
      }}
    />
  );
}
export default function AddEntryCard({ model, onClose }) {
  const {
    currentDate,
    styles,
    appSettings,
    setAppSettings,
    refresh,
    entries,
    recurringSupps,
    recurringGym,
    recurringMeals,
    formatTime12h,
    addEntryType,
    setAddEntryType,
    formData,
    setFormData,
    addEntry,
    getCurrentTimeHHMM,
    activeFast,
    isViewingToday,
    parseLocalDate,
    setCurrentDate,
    getTodayDateKey,
  } = model;
  const weightUnit = appSettings.weightUnit || "kg";
  // What this symptom relates to: set for this entry, or else from Settings
  // (food by default); its context lines are added to the notes.
  const symptomRelated =
    formData.symptomRelated ??
    linksFor(appSettings.symptomLinks, formData.symptom);
  const symptomLines = () =>
    contextLines(entries, {
      related: symptomRelated,
      dateKey: currentDate,
      timezone: appSettings.timezone,
      fastStartMs: activeFast ? Number(activeFast.startTimestampMs) : null,
    });
  const [untilError, setUntilError] = useState("");
  // 📷 Fill in from a photo (Food): only when the server can read pictures.
  // Photos are kept only on one's own account, for now.
  const ownPhotos = !model.shared;
  // Whether the server can read pictures at all (📸 Photo or screenshot).
  const pictureReading = usePhotoImport();
  const photoImport = pictureReading && ownPhotos;
  const tracker = useTracker();
  // 📸 Photo or screenshot is picking, reading or reviewing: the tiles wait.
  const [readingPictures, setReadingPictures] = useState(false);
  // Photos read into the Food form, kept with the meal once it's logged.
  const [pendingPhotos, setPendingPhotos] = useState([]);
  const [visitFiles, setVisitFiles] = useState([]);
  const visitReading = useVisitReading() && ownPhotos;
  // The Food form: after a photo, its result shows as one box until ✏️ Edit
  // opens the fields; Details stay folded until asked for or filled in.
  const [foodEditing, setFoodEditing] = useState(false);
  const [foodDetailsOpen, setFoodDetailsOpen] = useState(false);
  // The Symptom form keeps Time, Related to and Notes folded behind one link
  // until asked for; the automatic lines show under Notes once it's open.
  const [symptomMoreOpen, setSymptomMoreOpen] = useState(false);
  useEffect(() => {
    setFoodEditing(false);
    setFoodDetailsOpen(false);
    setSymptomMoreOpen(false);
  }, [addEntryType]);
  const foldLink = {
    border: 0,
    background: "none",
    padding: 0,
    fontFamily: "inherit",
    fontSize: "15px",
    fontWeight: 700,
    color: "#6c47c0",
    cursor: "pointer",
  };
  const SAVED_LABELS = {
    symptoms: "Symptom",
    food: "Food",
    supplements: "Pill",
    gym: "Activity",
    journal: "Journal entry",
    medical: "Visit",
    weight: "Weight",
    vitals: "Blood pressure",
    sleep: "Sleep",
  };
  // Added: back to the Timeline, with "Food logged" under its summary.
  const saved = (category, extra = "") => {
    onClose(`${SAVED_LABELS[category] || "Entry"} logged${extra}`);
    setAddEntryType(null);
  };
  useEffect(() => {
    setUntilError("");
    setPendingPhotos([]);
    setVisitFiles([]);
  }, [addEntryType]);
  // An optional "until" must be after the start time; returns whether ok.
  const untilOk = (time, until) => {
    if (until && time && until <= time) {
      setUntilError("The until time has to be after the start time.");
      return false;
    }
    setUntilError("");
    return true;
  };
  const untilField = (key, label = "Until (optional)") => (
    <div style={styles.formGroup}>
      <label style={styles.label} htmlFor={`add-${key}`}>
        {label}
      </label>
      <input
        id={`add-${key}`}
        type="time"
        value={formData[key] || ""}
        onChange={(e) => setFormData({ ...formData, [key]: e.target.value })}
        style={styles.input}
      />
      {untilError && (
        <div role="alert" style={{ color: "#c0392b", fontSize: "14px" }}>
          {untilError}
        </div>
      )}
    </div>
  );
  // A form's Cancel closes the whole Add entry section, as before.
  const hadForm = useRef(false);
  useEffect(() => {
    if (addEntryType) hadForm.current = true;
    else if (hadForm.current) {
      hadForm.current = false;
      onClose("");
    }
  }, [addEntryType, onClose]);
  return (
    <div id="add-entry-card" style={{ marginTop: "0.75rem" }}>
      {!isViewingToday && (
        <div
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
          ⚠️ This will be added to{" "}
          {parseLocalDate(currentDate).toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric",
          })}
          , not today.{" "}
          <span
            onClick={() => setCurrentDate(getTodayDateKey())}
            style={{
              fontWeight: "600",
              textDecoration: "underline",
              cursor: "pointer",
            }}
          >
            Add to today instead
          </span>
        </div>
      )}
      {!addEntryType ? (
        <>
          {pictureReading && model.canEdit && (
            <ScreenshotImport
              mode="pictures"
              owner={model.shared || undefined}
              state={tracker.state}
              rows={tracker.rows}
              styles={styles}
              viewedDate={currentDate}
              today={getTodayDateKey()}
              weightUnit={appSettings.weightUnit || "kg"}
              formatTime12h={model.formatTime12h}
              parseLocalDate={parseLocalDate}
              onActiveChange={setReadingPictures}
              onSaved={async (count, { photosKept } = {}) => {
                await tracker.refresh();
                onClose(
                  `Added ${count} ${count === 1 ? "entry" : "entries"} from the picture${photosKept === false ? " (its photo couldn't be kept)" : ""}`,
                );
              }}
              renderEditor={(item, onSubmit, onCancel) => (
                <EntryForm
                  styles={styles}
                  category={item.category}
                  initial={item.data}
                  initialDate={item.date}
                  busy={false}
                  weightUnit={appSettings.weightUnit || "kg"}
                  targetWeight={appSettings.targetWeight}
                  typicalSymptoms={appSettings.typicalSymptoms || []}
                  onCancel={onCancel}
                  onSubmit={onSubmit}
                />
              )}
            />
          )}
          {!readingPictures && (
            <>
              {pictureReading && model.canEdit && (
                <div
                  style={{
                    textAlign: "center",
                    fontSize: "13px",
                    color: "#888",
                    margin: "0.1rem 0 0.6rem",
                  }}
                >
                  or pick one
                </div>
              )}
              <div
                style={{
                  display: "flex",
                  gap: "0.75rem",
                  flexWrap: "wrap",
                }}
              >
                {[
                  {
                    type: "symptoms",
                    icon: "🤒",
                    label: "Symptom",
                  },
                  {
                    type: "food",
                    icon: "🍎",
                    label: "Food",
                  },
                  {
                    type: "supplements",
                    icon: "💊",
                    label: "Pills",
                  },
                  {
                    type: "gym",
                    icon: "🤸",
                    label: "Activity",
                  },
                  {
                    type: "medical",
                    icon: "⛑️",
                    label: "Visits",
                  },
                  {
                    type: "weight",
                    icon: "⚖️",
                    label: "Weight",
                  },
                  {
                    type: "vitals",
                    icon: "🩺",
                    label: "Blood Pressure",
                  },
                  {
                    type: "sleep",
                    icon: "😴",
                    label: "Sleep",
                  },
                  {
                    type: "journal",
                    icon: "📔",
                    label: "Journal",
                  },
                ].map((opt) => (
                  <button
                    key={opt.type}
                    onClick={() => setAddEntryType(opt.type)}
                    style={{
                      border: 0,
                      padding: 0,
                      background: "transparent",
                      textAlign: "inherit",
                      ...{
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        gap: "0.4rem",
                        padding: "1rem 0.5rem",
                        border: "2px solid #e0e0e0",
                        borderRadius: "8px",
                        cursor: "pointer",
                        minWidth: "80px",
                        flex: "1 1 80px",
                      },
                    }}
                    type="button"
                  >
                    <div
                      style={{
                        fontSize: "28px",
                      }}
                    >
                      {opt.icon}
                    </div>
                    <div
                      style={{
                        fontSize: "13px",
                        fontWeight: "600",
                        color: "#333",
                      }}
                    >
                      {opt.label}
                    </div>
                  </button>
                ))}
              </div>
              <div style={{ marginTop: "0.75rem" }}>
                <button
                  type="button"
                  onClick={() => onClose("")}
                  style={styles.cancelButton}
                >
                  Close
                </button>
              </div>
            </>
          )}
        </>
      ) : (
        <div>
          {addEntryType === "symptoms" && (
            <>
              <SymptomPicker
                symptoms={appSettings.typicalSymptoms || []}
                value={formData.symptom}
                onChange={(symptom) =>
                  setFormData({ ...formData, symptom, symptomRelated: null })
                }
                styles={styles}
                onAddTypical={(symptom) =>
                  setAppSettings({
                    ...appSettings,
                    typicalSymptoms: [
                      ...(appSettings.typicalSymptoms || []),
                      symptom,
                    ],
                  })
                }
              />
              <div style={{ marginBottom: "1rem" }}>
                <div style={styles.label} id="symptom-severity-label">
                  Severity{" "}
                  <span
                    style={{ fontWeight: 400, color: "#888", fontSize: "13px" }}
                  >
                    1 mild – 5 severe
                  </span>
                </div>
                <div
                  role="group"
                  aria-labelledby="symptom-severity-label"
                  style={{ display: "flex", gap: "0.4rem" }}
                >
                  {[1, 2, 3, 4, 5].map((level) => {
                    const on = formData.symptomLevel === level;
                    return (
                      <button
                        key={level}
                        type="button"
                        aria-pressed={on}
                        aria-label={`Severity ${level}`}
                        onClick={() =>
                          setFormData({ ...formData, symptomLevel: level })
                        }
                        style={{
                          flex: "1 1 0",
                          padding: "0.45rem 0",
                          borderRadius: "8px",
                          border: `2px solid ${on ? "#2f7de1" : "#ccc"}`,
                          background: on ? "#2f7de1" : "#fff",
                          color: on ? "#fff" : "#333",
                          fontFamily: "inherit",
                          fontSize: "16px",
                          fontWeight: 700,
                          cursor: "pointer",
                        }}
                      >
                        {level}
                      </button>
                    );
                  })}
                </div>
              </div>
              {(() => {
                const open = symptomMoreOpen || Boolean(formData.symptomNotes);
                return (
                  <>
                    <div style={{ marginBottom: "0.75rem" }}>
                      <button
                        type="button"
                        aria-expanded={open}
                        onClick={() => setSymptomMoreOpen(!open)}
                        style={foldLink}
                      >
                        ⚙️ Time, related to, notes {open ? "▲" : "▼"}
                      </button>
                    </div>
                    {open && (
                      <>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "0.5rem",
                            marginBottom: "1rem",
                          }}
                        >
                          <label
                            htmlFor="add-symptomTime"
                            style={{ ...styles.label, margin: 0 }}
                          >
                            Time
                          </label>
                          <input
                            id="add-symptomTime"
                            type="time"
                            value={formData.symptomTime || getCurrentTimeHHMM()}
                            onChange={(e) =>
                              setFormData({
                                ...formData,
                                symptomTime: e.target.value,
                              })
                            }
                            style={{
                              ...styles.input,
                              width: "7.5rem",
                              flex: "0 0 auto",
                              padding: "0.3rem 0.5rem",
                              fontSize: "15px",
                              minHeight: 0,
                            }}
                          />
                        </div>
                        {formData.symptom && (
                          <div style={{ marginBottom: "1rem" }}>
                            <label style={styles.label}>Related to</label>
                            <div
                              data-testid="symptom-related"
                              style={{
                                display: "flex",
                                gap: "0.4rem",
                                flexWrap: "wrap",
                              }}
                            >
                              {RELATIONS.map((relation) => {
                                const on = symptomRelated.includes(
                                  relation.key,
                                );
                                return (
                                  <button
                                    key={relation.key}
                                    type="button"
                                    aria-pressed={on}
                                    onClick={() =>
                                      setFormData({
                                        ...formData,
                                        symptomRelated: on
                                          ? symptomRelated.filter(
                                              (key) => key !== relation.key,
                                            )
                                          : [...symptomRelated, relation.key],
                                      })
                                    }
                                    style={relationChip(on)}
                                  >
                                    {relation.icon} {relation.label}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                        <div style={{ marginBottom: "1rem" }}>
                          <label
                            style={styles.label}
                            htmlFor="add-symptomNotes"
                          >
                            Notes
                          </label>
                          <textarea
                            id="add-symptomNotes"
                            placeholder="e.g., Started after lunch"
                            value={formData.symptomNotes}
                            onChange={(e) =>
                              setFormData({
                                ...formData,
                                symptomNotes: e.target.value,
                              })
                            }
                            style={styles.textarea}
                          />
                          {(() => {
                            // The automatic lines join these notes when it's logged.
                            const autoLines = symptomLines();
                            return (
                              autoLines.length > 0 && (
                                <div
                                  data-testid="symptom-auto-lines"
                                  style={styles.entryMeta}
                                >
                                  {autoLines.map((line, i) => (
                                    <div key={i}>
                                      <NoteLine line={line} />
                                    </div>
                                  ))}
                                  Also added to the notes.
                                </div>
                              )
                            );
                          })()}
                        </div>
                      </>
                    )}
                  </>
                );
              })()}
              <div
                style={{
                  display: "flex",
                  gap: "0.5rem",
                  alignItems: "stretch",
                  flexWrap: "wrap",
                }}
              >
                <button
                  onClick={async () => {
                    if (formData.symptom) {
                      const autoLines = symptomLines();
                      const notes = [formData.symptomNotes, ...autoLines]
                        .filter(Boolean)
                        .join("\n");
                      if (
                        !(await addEntry("symptoms", {
                          symptom: formData.symptom,
                          level: formData.symptomLevel,
                          notes,
                          time: formData.symptomTime || getCurrentTimeHHMM(),
                        }))
                      )
                        return false;
                      saved("symptoms");
                    }
                  }}
                  style={{
                    ...styles.button,
                    width: "auto",
                    flex: "1 1 auto",
                    padding: "0.9rem 0.75rem",
                    whiteSpace: "nowrap",
                  }}
                >
                  Log Symptom
                </button>
                <button
                  onClick={() => setAddEntryType(null)}
                  style={{
                    ...styles.cancelButton,
                    flex: "0 0 auto",
                    whiteSpace: "nowrap",
                  }}
                >
                  Cancel
                </button>
              </div>
            </>
          )}
          {addEntryType === "food" &&
            (() => {
              const fromPhoto = pendingPhotos.length > 0;
              const showFields = !fromPhoto || foodEditing;
              const compact = { marginBottom: "1rem" };
              return (
                <>
                  {photoImport && (
                    <div style={compact}>
                      {/* A photo fills in what was eaten (and details); the
                          meal is checked and logged as usual. */}
                      <AddPhotoToMeal
                        styles={styles}
                        photoFirst
                        showResult={!foodEditing}
                        onEdit={() => setFoodEditing(true)}
                        editData={{
                          note: formData.foodNote || "",
                          notes: formData.foodNotes || "",
                          time: formData.foodTime || getCurrentTimeHHMM(),
                          until: formData.foodUntil || "",
                        }}
                        setEditData={(meal) =>
                          setFormData((current) => ({
                            ...current,
                            foodNote: meal.note || "",
                            foodNotes: meal.notes || "",
                          }))
                        }
                        timezone={appSettings.timezone}
                        today={getTodayDateKey()}
                        isToday={false}
                        onPhotosRead={(files) =>
                          setPendingPhotos((current) => [...current, ...files])
                        }
                        onPhotosUndone={(files) =>
                          setPendingPhotos((current) =>
                            current.filter((file) => !files.includes(file)),
                          )
                        }
                      />
                    </div>
                  )}
                  {showFields && (
                    <>
                      {photoImport && !fromPhoto && (
                        <div
                          style={{
                            textAlign: "center",
                            color: "#888",
                            fontSize: "14px",
                            margin: "0 0 0.6rem",
                          }}
                        >
                          — or type it —
                        </div>
                      )}
                      <div style={compact}>
                        {(!photoImport || fromPhoto) && (
                          <label style={styles.label} htmlFor="add-foodNote">
                            What did you eat?
                          </label>
                        )}
                        <GrowingText
                          id="add-foodNote"
                          aria-label="What did you eat?"
                          placeholder="What did you eat?"
                          value={formData.foodNote}
                          onChange={(value) =>
                            setFormData({ ...formData, foodNote: value })
                          }
                          style={styles.textarea}
                        />
                      </div>
                    </>
                  )}
                  <div style={{ display: "flex", gap: "0.75rem" }}>
                    <div style={{ ...compact, flex: "1 1 0", minWidth: 0 }}>
                      <label style={styles.label} htmlFor="add-foodTime">
                        Time
                      </label>
                      <input
                        id="add-foodTime"
                        type="time"
                        value={formData.foodTime || getCurrentTimeHHMM()}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            foodTime: e.target.value,
                          })
                        }
                        style={{ ...styles.input, width: "100%" }}
                      />
                    </div>
                    <div style={{ ...compact, flex: "1 1 0", minWidth: 0 }}>
                      <label style={styles.label} htmlFor="add-foodUntil">
                        Until
                      </label>
                      <input
                        id="add-foodUntil"
                        aria-label="Until (optional)"
                        type="time"
                        value={formData.foodUntil || ""}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            foodUntil: e.target.value,
                          })
                        }
                        style={{ ...styles.input, width: "100%" }}
                      />
                    </div>
                  </div>
                  {untilError && (
                    <div
                      role="alert"
                      style={{
                        color: "#c0392b",
                        fontSize: "14px",
                        margin: "-0.5rem 0 1rem",
                      }}
                    >
                      {untilError}
                    </div>
                  )}
                  {showFields &&
                    (foodDetailsOpen || formData.foodNotes ? (
                      <div style={compact}>
                        <label style={styles.label} htmlFor="add-foodNotes">
                          Details
                        </label>
                        <GrowingText
                          id="add-foodNotes"
                          placeholder="e.g., Felt bloated after"
                          value={formData.foodNotes}
                          onChange={(value) =>
                            setFormData({ ...formData, foodNotes: value })
                          }
                          style={styles.textarea}
                        />
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setFoodDetailsOpen(true)}
                        style={{
                          border: 0,
                          background: "none",
                          padding: "0 0 1rem",
                          fontFamily: "inherit",
                          fontSize: "15px",
                          fontWeight: 700,
                          color: "#6c47c0",
                          cursor: "pointer",
                        }}
                      >
                        + Add details
                      </button>
                    ))}
                  <div
                    style={{
                      display: "flex",
                      gap: "0.5rem",
                      flexWrap: "wrap",
                    }}
                  >
                    <button
                      onClick={async () => {
                        if (formData.foodNote) {
                          const time =
                            formData.foodTime || getCurrentTimeHHMM();
                          if (!untilOk(time, formData.foodUntil)) return false;
                          const photos = pendingPhotos;
                          const id = await addEntry("food", {
                            note: formData.foodNote,
                            time,
                            ...(formData.foodUntil
                              ? { until: formData.foodUntil }
                              : {}),
                            notes: formData.foodNotes,
                          });
                          if (!id) return false;
                          // The meal is saved either way; a photo that can't
                          // be kept is only mentioned.
                          let extra = "";
                          if (photos.length)
                            try {
                              await keepPhotos([id], await keepCopies(photos));
                            } catch {
                              extra = ". The photo couldn't be kept.";
                            }
                          saved("food", extra);
                        }
                      }}
                      style={styles.button}
                    >
                      Log Food
                    </button>
                    <button
                      onClick={() => setAddEntryType(null)}
                      style={styles.cancelButton}
                    >
                      Cancel
                    </button>
                  </div>
                </>
              );
            })()}
          {addEntryType === "supplements" && (
            <>
              <div style={styles.formGroup}>
                <label style={styles.label}>Pill name</label>
                <input
                  type="text"
                  placeholder="e.g., Magnesium"
                  value={formData.supplement}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      supplement: e.target.value,
                    })
                  }
                  style={styles.input}
                />
              </div>
              <div style={styles.formGroup}>
                <label style={styles.label}>Time</label>
                <input
                  type="time"
                  value={formData.supplementTime || getCurrentTimeHHMM()}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      supplementTime: e.target.value,
                    })
                  }
                  style={styles.input}
                />
              </div>
              <div style={styles.formGroup}>
                <label style={styles.label}>Notes (optional)</label>
                <textarea
                  placeholder="e.g., Taken with food"
                  value={formData.supplementNotes}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      supplementNotes: e.target.value,
                    })
                  }
                  style={styles.textarea}
                />
              </div>
              <div
                style={{
                  display: "flex",
                  gap: "0.5rem",
                  flexWrap: "wrap",
                }}
              >
                <button
                  onClick={async () => {
                    if (formData.supplement) {
                      if (
                        !(await addEntry("supplements", {
                          name: formData.supplement,
                          time: formData.supplementTime || getCurrentTimeHHMM(),
                          notes: formData.supplementNotes,
                        }))
                      )
                        return false;
                      saved("supplements");
                    }
                  }}
                  style={styles.button}
                >
                  Log Pills
                </button>
                <button
                  onClick={() => setAddEntryType(null)}
                  style={styles.cancelButton}
                >
                  Cancel
                </button>
              </div>
            </>
          )}
          {addEntryType === "gym" && (
            <>
              <div style={styles.formGroup}>
                <label style={styles.label}>Activity</label>
                <input
                  type="text"
                  placeholder="e.g., Planet Fitness — Chest & Triceps"
                  value={formData.gymActivity}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      gymActivity: e.target.value,
                    })
                  }
                  style={styles.input}
                />
              </div>
              <div style={styles.formGroup}>
                <label style={styles.label}>Time</label>
                <input
                  type="time"
                  value={formData.gymTime || getCurrentTimeHHMM()}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      gymTime: e.target.value,
                    })
                  }
                  style={styles.input}
                />
              </div>
              <div style={styles.formGroup}>
                <label style={styles.label}>Notes (optional)</label>
                <textarea
                  placeholder="e.g., 60 min, felt strong"
                  value={formData.gymNotes}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      gymNotes: e.target.value,
                    })
                  }
                  style={styles.textarea}
                />
              </div>
              <div
                style={{
                  display: "flex",
                  gap: "0.5rem",
                  flexWrap: "wrap",
                }}
              >
                <button
                  onClick={async () => {
                    if (formData.gymActivity) {
                      if (
                        !(await addEntry("gym", {
                          activity: formData.gymActivity,
                          notes: formData.gymNotes,
                          time: formData.gymTime || getCurrentTimeHHMM(),
                        }))
                      )
                        return false;
                      saved("gym");
                    }
                  }}
                  style={styles.button}
                >
                  Log Activity
                </button>
                <button
                  onClick={() => setAddEntryType(null)}
                  style={styles.cancelButton}
                >
                  Cancel
                </button>
              </div>
            </>
          )}
          {addEntryType === "journal" && (
            <>
              <div style={styles.formGroup}>
                <label style={styles.label} htmlFor="add-journal-text">
                  What happened?
                </label>
                <textarea
                  id="add-journal-text"
                  placeholder="e.g., Took a nap, called the doctor about a refill"
                  value={formData.journalText}
                  onChange={(e) =>
                    setFormData({ ...formData, journalText: e.target.value })
                  }
                  style={styles.textarea}
                />
              </div>
              <div style={styles.formGroup}>
                <label style={styles.label} htmlFor="add-journal-time">
                  Time
                </label>
                <input
                  id="add-journal-time"
                  type="time"
                  value={formData.journalTime || getCurrentTimeHHMM()}
                  onChange={(e) =>
                    setFormData({ ...formData, journalTime: e.target.value })
                  }
                  style={styles.input}
                />
              </div>
              {untilField("journalUntil")}
              <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                <button
                  onClick={async () => {
                    if (!formData.journalText.trim()) return false;
                    const time = formData.journalTime || getCurrentTimeHHMM();
                    if (!untilOk(time, formData.journalUntil)) return false;
                    if (
                      !(await addEntry("journal", {
                        text: formData.journalText,
                        time,
                        ...(formData.journalUntil
                          ? { until: formData.journalUntil }
                          : {}),
                      }))
                    )
                      return false;
                    saved("journal");
                  }}
                  style={styles.button}
                >
                  Log Journal Entry
                </button>
                <button
                  onClick={() => setAddEntryType(null)}
                  style={styles.cancelButton}
                >
                  Cancel
                </button>
              </div>
            </>
          )}
          {addEntryType === "medical" && (
            <>
              <div style={styles.formGroup}>
                <label style={styles.label}>Visit</label>
                <input
                  type="text"
                  placeholder="e.g., Doctor visit, blood test, vaccination"
                  value={formData.medicalEvent}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      medicalEvent: e.target.value,
                    })
                  }
                  style={styles.input}
                />
              </div>
              <div style={styles.formGroup}>
                <label style={styles.label}>Time</label>
                <input
                  type="time"
                  value={formData.medicalTime || getCurrentTimeHHMM()}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      medicalTime: e.target.value,
                    })
                  }
                  style={styles.input}
                />
              </div>
              <div style={styles.formGroup}>
                <label style={styles.label}>Notes (optional)</label>
                <textarea
                  placeholder="e.g., Results showed..."
                  value={formData.medicalNotes}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      medicalNotes: e.target.value,
                    })
                  }
                  style={styles.textarea}
                />
              </div>
              {ownPhotos && (
                <div style={styles.formGroup}>
                  <div style={styles.label}>📷 Photos (optional)</div>
                  <PendingPhotos files={visitFiles} setFiles={setVisitFiles} />
                </div>
              )}
              <div
                style={{
                  display: "flex",
                  gap: "0.5rem",
                  flexWrap: "wrap",
                }}
              >
                <button
                  onClick={async () => {
                    if (formData.medicalEvent) {
                      const files = visitFiles;
                      const id = await addEntry("medical", {
                        event: formData.medicalEvent,
                        notes: formData.medicalNotes,
                        time: formData.medicalTime || getCurrentTimeHHMM(),
                      });
                      if (!id) return false;
                      // The visit is saved either way; photos that can't be
                      // kept are only mentioned.
                      let extra = "";
                      try {
                        await keepVisitPhotos(id, files);
                        // Next steps fill in on their own, after the form
                        // has closed; a failed read can be retried from
                        // the Visit or Past visits.
                        if (files.length && visitReading) {
                          extra = ". 📋 Reading next steps…";
                          readNextSteps(model.setTrackerState, id).catch(
                            () => {},
                          );
                        }
                      } catch {
                        extra = ". The photos couldn't be kept.";
                      }
                      setVisitFiles([]);
                      saved("medical", extra);
                    }
                  }}
                  style={styles.button}
                >
                  Log Visit
                </button>
                <button
                  onClick={() => setAddEntryType(null)}
                  style={styles.cancelButton}
                >
                  Cancel
                </button>
              </div>
            </>
          )}
          {addEntryType === "weight" && (
            <>
              <div style={styles.dateTimeRow}>
                <div style={styles.formGroup}>
                  <label style={styles.label} htmlFor="add-weight">
                    Weight ({weightUnit})
                  </label>
                  <input
                    id="add-weight"
                    type="number"
                    step="0.1"
                    inputMode="decimal"
                    placeholder="e.g., 72.4"
                    value={formData.weightEntry}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        weightEntry: e.target.value,
                      })
                    }
                    style={styles.input}
                  />
                </div>
                <div style={styles.formGroup}>
                  <label style={styles.label} htmlFor="add-weight-time">
                    Time
                  </label>
                  <input
                    id="add-weight-time"
                    type="time"
                    value={formData.weightTime || getCurrentTimeHHMM()}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        weightTime: e.target.value,
                      })
                    }
                    style={styles.input}
                  />
                </div>
              </div>
              <div
                style={{
                  display: "flex",
                  gap: "0.5rem",
                  flexWrap: "wrap",
                }}
              >
                <button
                  onClick={async () => {
                    const weight = Number(formData.weightEntry);
                    if (Number.isFinite(weight) && weight > 0) {
                      if (
                        !(await addEntry("weight", {
                          weight: toKg(weight, weightUnit),
                          time: formData.weightTime || getCurrentTimeHHMM(),
                        }))
                      )
                        return false;
                      saved("weight");
                    }
                  }}
                  style={styles.button}
                >
                  Log Weight
                </button>
                <button
                  onClick={() => setAddEntryType(null)}
                  style={styles.cancelButton}
                >
                  Cancel
                </button>
              </div>
            </>
          )}
          {addEntryType === "vitals" && (
            <>
              <div style={styles.twoColumnForm}>
                <div style={styles.formGroup}>
                  <label style={styles.label}>Systolic</label>
                  <input
                    type="number"
                    placeholder="e.g., 120"
                    value={formData.vitalsSystolic}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        vitalsSystolic: e.target.value,
                      })
                    }
                    style={styles.input}
                  />
                </div>
                <div style={styles.formGroup}>
                  <label style={styles.label}>Diastolic</label>
                  <input
                    type="number"
                    placeholder="e.g., 80"
                    value={formData.vitalsDiastolic}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        vitalsDiastolic: e.target.value,
                      })
                    }
                    style={styles.input}
                  />
                </div>
              </div>
              <div style={styles.formGroup}>
                <label style={styles.label}>Pulse (optional)</label>
                <input
                  type="number"
                  placeholder="e.g., 72"
                  value={formData.vitalsPulse}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      vitalsPulse: e.target.value,
                    })
                  }
                  style={styles.input}
                />
              </div>
              <div style={styles.formGroup}>
                <label style={styles.label}>Time</label>
                <input
                  type="time"
                  value={formData.vitalsTime || getCurrentTimeHHMM()}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      vitalsTime: e.target.value,
                    })
                  }
                  style={styles.input}
                />
              </div>
              <div style={styles.formGroup}>
                <label style={styles.label}>Notes (optional)</label>
                <textarea
                  placeholder="e.g., Taken while resting"
                  value={formData.vitalsNotes}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      vitalsNotes: e.target.value,
                    })
                  }
                  style={styles.textarea}
                />
              </div>
              <div
                style={{
                  display: "flex",
                  gap: "0.5rem",
                  flexWrap: "wrap",
                }}
              >
                <button
                  onClick={async () => {
                    const systolic = Number(formData.vitalsSystolic);
                    const diastolic = Number(formData.vitalsDiastolic);
                    if (
                      Number.isFinite(systolic) &&
                      systolic > 0 &&
                      Number.isFinite(diastolic) &&
                      diastolic > 0
                    ) {
                      const pulse = Number(formData.vitalsPulse);
                      if (
                        !(await addEntry("vitals", {
                          systolic,
                          diastolic,
                          pulse:
                            Number.isFinite(pulse) && pulse > 0
                              ? pulse
                              : undefined,
                          notes: formData.vitalsNotes,
                          time: formData.vitalsTime || getCurrentTimeHHMM(),
                        }))
                      )
                        return false;
                      saved("vitals");
                    }
                  }}
                  style={styles.button}
                >
                  Log Blood Pressure
                </button>
                <button
                  onClick={() => setAddEntryType(null)}
                  style={styles.cancelButton}
                >
                  Cancel
                </button>
              </div>
            </>
          )}
          {addEntryType === "sleep" && (
            <>
              <label style={styles.label}>Total sleep</label>
              <div style={styles.twoColumnForm}>
                <div style={styles.formGroup}>
                  <label style={styles.label}>Hours</label>
                  <input
                    type="number"
                    placeholder="e.g., 7"
                    value={formData.sleepHours}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        sleepHours: e.target.value,
                      })
                    }
                    style={styles.input}
                  />
                </div>
                <div style={styles.formGroup}>
                  <label style={styles.label}>Minutes</label>
                  <input
                    type="number"
                    placeholder="e.g., 30"
                    value={formData.sleepMinutes}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        sleepMinutes: e.target.value,
                      })
                    }
                    style={styles.input}
                  />
                </div>
              </div>
              <label style={styles.label}>Deep sleep (optional)</label>
              <div style={styles.twoColumnForm}>
                <div style={styles.formGroup}>
                  <label style={styles.label}>Hours</label>
                  <input
                    type="number"
                    placeholder="e.g., 0"
                    value={formData.sleepDeepHoursH}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        sleepDeepHoursH: e.target.value,
                      })
                    }
                    style={styles.input}
                  />
                </div>
                <div style={styles.formGroup}>
                  <label style={styles.label}>Minutes</label>
                  <input
                    type="number"
                    placeholder="e.g., 56"
                    value={formData.sleepDeepHoursM}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        sleepDeepHoursM: e.target.value,
                      })
                    }
                    style={styles.input}
                  />
                </div>
              </div>
              <label style={styles.label}>REM sleep (optional)</label>
              <div style={styles.twoColumnForm}>
                <div style={styles.formGroup}>
                  <label style={styles.label}>Hours</label>
                  <input
                    type="number"
                    placeholder="e.g., 1"
                    value={formData.sleepRemHoursH}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        sleepRemHoursH: e.target.value,
                      })
                    }
                    style={styles.input}
                  />
                </div>
                <div style={styles.formGroup}>
                  <label style={styles.label}>Minutes</label>
                  <input
                    type="number"
                    placeholder="e.g., 9"
                    value={formData.sleepRemHoursM}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        sleepRemHoursM: e.target.value,
                      })
                    }
                    style={styles.input}
                  />
                </div>
              </div>
              <div style={styles.formGroup}>
                <label style={styles.label}>Time</label>
                <input
                  type="time"
                  value={formData.sleepTime || getCurrentTimeHHMM()}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      sleepTime: e.target.value,
                    })
                  }
                  style={styles.input}
                />
              </div>
              <div style={styles.formGroup}>
                <label style={styles.label}>Notes (optional)</label>
                <textarea
                  placeholder="e.g., Nap after lunch"
                  value={formData.sleepNotes}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      sleepNotes: e.target.value,
                    })
                  }
                  style={styles.textarea}
                />
              </div>
              <div
                style={{
                  display: "flex",
                  gap: "0.5rem",
                  flexWrap: "wrap",
                }}
              >
                <button
                  onClick={async () => {
                    const hours = Number(formData.sleepHours) || 0;
                    const minutes = Number(formData.sleepMinutes) || 0;
                    const totalHours = hoursMinutesToDecimal(hours, minutes);
                    if (totalHours > 0) {
                      const deepHours = hoursMinutesToDecimal(
                        Number(formData.sleepDeepHoursH) || 0,
                        Number(formData.sleepDeepHoursM) || 0,
                      );
                      const remHours = hoursMinutesToDecimal(
                        Number(formData.sleepRemHoursH) || 0,
                        Number(formData.sleepRemHoursM) || 0,
                      );
                      if (
                        !(await addEntry("sleep", {
                          totalHours,
                          deepHours: deepHours > 0 ? deepHours : undefined,
                          remHours: remHours > 0 ? remHours : undefined,
                          notes: formData.sleepNotes,
                          time: formData.sleepTime || getCurrentTimeHHMM(),
                        }))
                      )
                        return false;
                      saved("sleep");
                    }
                  }}
                  style={styles.button}
                >
                  Log Sleep
                </button>
                <button
                  onClick={() => setAddEntryType(null)}
                  style={styles.cancelButton}
                >
                  Cancel
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
