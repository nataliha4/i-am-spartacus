import { useEffect, useState } from "react";
import NoteLine from "./NoteLine";
import { SymptomPicker } from "./TypicalSymptoms";
import ScreenshotImport from "./ScreenshotImport";
import { api } from "../api";
import { hoursMinutesToDecimal, toKg } from "../../shared/units";
/** Fixing a meal read from a photo before it's added: name, time, notes. */
function PhotoFoodEditor({ item, styles, onSubmit, onCancel }) {
  const [note, setNote] = useState(String(item.data.note || ""));
  const [time, setTime] = useState(String(item.data.time || ""));
  const [notes, setNotes] = useState(String(item.data.notes || ""));
  return (
    <div style={{ marginBottom: "0.75rem" }}>
      <label style={styles.label} htmlFor="photo-food-note">
        What did you eat?
      </label>
      <textarea
        id="photo-food-note"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        style={styles.textarea}
      />
      <label style={styles.label} htmlFor="photo-food-time">
        Time
      </label>
      <input
        id="photo-food-time"
        type="time"
        value={time}
        onChange={(e) => setTime(e.target.value)}
        style={styles.input}
      />
      <label style={styles.label} htmlFor="photo-food-notes">
        Notes (optional)
      </label>
      <textarea
        id="photo-food-notes"
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        style={styles.textarea}
      />
      <div style={{ display: "flex", gap: "0.5rem" }}>
        <button
          type="button"
          disabled={!note.trim()}
          onClick={() =>
            onSubmit(
              {
                ...item.data,
                note: note.trim(),
                time,
                ...(notes.trim() ? { notes: notes.trim() } : { notes: "" }),
              },
              item.date,
            )
          }
          style={styles.saveButton}
        >
          Save
        </button>
        <button type="button" onClick={onCancel} style={styles.cancelButton}>
          Cancel
        </button>
      </div>
    </div>
  );
}

export default function AddEntryCard({ model }) {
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
    getElapsedFastHoursLabel,
    getMealNoteLines,
    isViewingToday,
    parseLocalDate,
    setCurrentDate,
    getTodayDateKey,
  } = model;
  const weightUnit = appSettings.weightUnit || "kg";
  // Folded to its title by default; tapping it shows the tiles. Once an
  // entry is saved or cancelled, it folds back to keep the Dashboard short.
  const [open, setOpen] = useState(false);
  const [untilError, setUntilError] = useState("");
  // 📷 From a photo: only offered when the server can read pictures.
  const [photoImport, setPhotoImport] = useState(false);
  const [importing, setImporting] = useState(false);
  // "Food logged" or "Added 1 meal from the photo.", shown under the
  // folded title once an entry is added, until the card is opened again.
  const [notice, setNotice] = useState("");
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
  const saved = (category) => {
    setNotice(`${SAVED_LABELS[category] || "Entry"} logged`);
    setAddEntryType(null);
    setOpen(false);
  };
  useEffect(() => {
    let cancelled = false;
    api("/features")
      .then((features) => {
        if (!cancelled) setPhotoImport(Boolean(features.screenshotImport));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  useEffect(() => {
    setUntilError("");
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
  useEffect(() => {
    if (!addEntryType) setOpen(false);
  }, [addEntryType]);
  const expanded = open || Boolean(addEntryType);
  return (
    <div id="add-entry-card" style={styles.card}>
      <div
        style={{
          ...styles.cardTitle,
          cursor: addEntryType ? "default" : "pointer",
          ...(expanded ? {} : { marginBottom: 0 }),
        }}
        onClick={
          addEntryType
            ? undefined
            : () => {
                setNotice("");
                setOpen((v) => !v);
              }
        }
      >
        <span>➕ Add Entry</span>
        {!addEntryType && (
          <span style={{ fontSize: "14px", color: "#666" }}>
            {open ? "▲" : "▼"}
          </span>
        )}
      </div>
      {expanded && !isViewingToday && (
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
      {!expanded && notice && (
        <div
          role="status"
          style={{
            marginTop: "0.6rem",
            fontSize: "15px",
            color: "#1e7e4f",
          }}
        >
          ✓ {notice}
        </div>
      )}
      {open && !addEntryType && photoImport && (
        <ScreenshotImport
          mode="food"
          state={{
            entries,
            recurringSupps,
            recurringGym,
            recurringMeals,
            appSettings,
          }}
          styles={styles}
          viewedDate={currentDate}
          today={getTodayDateKey()}
          weightUnit={weightUnit}
          formatTime12h={formatTime12h}
          parseLocalDate={parseLocalDate}
          onActiveChange={setImporting}
          onSaved={async (count, { photosKept = true } = {}) => {
            await refresh();
            setNotice(
              `Added ${count} ${count === 1 ? "meal" : "meals"} from the photo.` +
                (photosKept ? "" : " The photo couldn't be kept."),
            );
            setOpen(false);
          }}
          renderEditor={(item, onSubmit, onCancel) => (
            <PhotoFoodEditor
              item={item}
              styles={styles}
              onSubmit={onSubmit}
              onCancel={onCancel}
            />
          )}
        />
      )}
      {!addEntryType ? (
        open &&
        !importing && (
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
        )
      ) : (
        <div>
          {addEntryType === "symptoms" && (
            <>
              <SymptomPicker
                symptoms={appSettings.typicalSymptoms || []}
                value={formData.symptom}
                onChange={(symptom) => setFormData({ ...formData, symptom })}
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
              <div style={styles.formGroup}>
                <label style={styles.label}>Severity (1-5)</label>
                <input
                  type="range"
                  min="1"
                  max="5"
                  value={formData.symptomLevel}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      symptomLevel: parseInt(e.target.value),
                    })
                  }
                  style={{
                    width: "100%",
                  }}
                />
                <div
                  style={{
                    textAlign: "center",
                    fontSize: "13px",
                    color: "#666",
                    marginTop: "0.3rem",
                  }}
                >
                  Level: {formData.symptomLevel} / 5
                </div>
              </div>
              <div style={styles.formGroup}>
                <label style={styles.label}>Time</label>
                <input
                  type="time"
                  value={formData.symptomTime || getCurrentTimeHHMM()}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      symptomTime: e.target.value,
                    })
                  }
                  style={styles.input}
                />
              </div>
              <div style={styles.formGroup}>
                <label style={styles.label}>Notes (optional)</label>
                <textarea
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
                  const fastLabel = getElapsedFastHoursLabel();
                  const autoLines = [
                    fastLabel ? `⌛ Fasting for ${fastLabel}` : "",
                    ...getMealNoteLines(),
                  ].filter(Boolean);
                  return (
                    autoLines.length > 0 && (
                      <div style={styles.entryMeta}>
                        {autoLines.map((line, i) => (
                          <div key={i}>
                            <NoteLine line={line} />
                          </div>
                        ))}
                        This will be added to your notes.
                      </div>
                    )
                  );
                })()}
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
                    if (formData.symptom) {
                      const fastLabel = getElapsedFastHoursLabel();
                      const autoLines = [
                        fastLabel ? `⌛ Fasting for ${fastLabel}` : "",
                        ...getMealNoteLines(),
                      ].filter(Boolean);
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
                  style={styles.button}
                >
                  Log Symptom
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
          {addEntryType === "food" && (
            <>
              <div style={styles.formGroup}>
                <label style={styles.label}>What did you eat?</label>
                <textarea
                  placeholder="e.g., Grilled chicken, rice, and broccoli"
                  value={formData.foodNote}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      foodNote: e.target.value,
                    })
                  }
                  style={styles.textarea}
                />
              </div>
              <div style={styles.formGroup}>
                <label style={styles.label}>Time</label>
                <input
                  type="time"
                  value={formData.foodTime || getCurrentTimeHHMM()}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      foodTime: e.target.value,
                    })
                  }
                  style={styles.input}
                />
              </div>
              {untilField("foodUntil")}
              <div style={styles.formGroup}>
                <label style={styles.label}>Notes (optional)</label>
                <textarea
                  placeholder="e.g., Felt bloated after"
                  value={formData.foodNotes}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      foodNotes: e.target.value,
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
                    if (formData.foodNote) {
                      const time = formData.foodTime || getCurrentTimeHHMM();
                      if (!untilOk(time, formData.foodUntil)) return false;
                      if (
                        !(await addEntry("food", {
                          note: formData.foodNote,
                          time,
                          ...(formData.foodUntil
                            ? { until: formData.foodUntil }
                            : {}),
                          notes: formData.foodNotes,
                        }))
                      )
                        return false;
                      saved("food");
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
          )}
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
                      if (
                        !(await addEntry("medical", {
                          event: formData.medicalEvent,
                          notes: formData.medicalNotes,
                          time: formData.medicalTime || getCurrentTimeHHMM(),
                        }))
                      )
                        return false;
                      saved("medical");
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
