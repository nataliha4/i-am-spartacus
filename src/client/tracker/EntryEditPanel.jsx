import { useState } from "react";
import { ApiError } from "../api";
import { formatWeight } from "../../shared/units";
import AddPhotoToMeal, { usePhotoImport } from "./AddPhotoToMeal";
import EntryPhotos, { keepCopies, keepPhotos } from "./EntryPhotos";
import { PhotosEditor, visitSource } from "./KeptPhotos";
import {
  ReadNextStepsButton,
  mergeSteps,
  readNextSteps,
  stepsFromText,
  useVisitReading,
} from "./NextSteps";
export default function EntryEditPanel({ model, item, onClose, saveOptions }) {
  const {
    styles,
    editData,
    setEditData,
    setEditFastStart,
    setEditFastEnd,
    saveEdit,
    cancelEdit,
    deleteEntry,
    appSettings,
    getTodayDateKey,
  } = model;
  const weightUnit = appSettings.weightUnit || "kg";
  const [untilError, setUntilError] = useState("");
  // Photos are kept only on one's own account, for now.
  const ownPhotos = !model.shared;
  const photoImport = usePhotoImport() && ownPhotos;
  // Photos read with "Add from a photo", kept with the meal on Save.
  const [pendingPhotos, setPendingPhotos] = useState([]);
  const [photoError, setPhotoError] = useState("");
  // A visit's 📋 Next steps, typed one per line; read from its photos too.
  const visitReading = useVisitReading() && ownPhotos;
  const [stepsText, setStepsText] = useState(() =>
    (editData.nextSteps || []).join("\n"),
  );
  const [visitPhotoCount, setVisitPhotoCount] = useState(0);
  const [stepsStatus, setStepsStatus] = useState("");
  const readSteps = async () => {
    const { steps } = await readNextSteps(model.setTrackerState, item.entry.id);
    // The open form gets them too, so its Save doesn't put back the old.
    const nextSteps = mergeSteps(editData, steps);
    setStepsText(nextSteps.join("\n"));
    setEditData((prev) => ({ ...prev, nextSteps }));
    return steps;
  };
  const labelStyle = { fontSize: "13px", color: "#666" };
  // Optional "until" for a meal or journal entry that took a while.
  const untilInput = (
    <>
      <label style={labelStyle} htmlFor="edit-until">
        Until (optional)
      </label>
      <input
        id="edit-until"
        type="time"
        value={editData.until || ""}
        onChange={(e) => setEditData({ ...editData, until: e.target.value })}
        style={styles.editInput}
      />
      {untilError && (
        <div role="alert" style={{ color: "#c0392b", fontSize: "14px" }}>
          {untilError}
        </div>
      )}
    </>
  );
  return (
    <div
      style={{
        padding: "1rem 1.25rem",
        backgroundColor: "#fff",
        border: "2px solid #333",
        borderRadius: "8px",
        marginBottom: "0.75rem",
      }}
    >
      {item.addedBy && (
        <div
          style={{
            fontSize: "12px",
            color: "#999",
            marginBottom: "0.5rem",
          }}
        >
          Added by {item.addedBy}
        </div>
      )}
      {item.category === "supplements" && (
        <>
          <label
            style={{
              fontSize: "13px",
              color: "#666",
            }}
          >
            Name
          </label>
          <input
            type="text"
            value={editData.name}
            onChange={(e) =>
              setEditData({
                ...editData,
                name: e.target.value,
              })
            }
            style={styles.editInput}
          />
          <div style={styles.dateTimeRow}>
            <div>
              <label
                style={{
                  fontSize: "13px",
                  color: "#666",
                }}
              >
                Date
              </label>
              <input
                type="date"
                value={model.editDate}
                onChange={(e) => model.setEditDate(e.target.value)}
                style={styles.editInput}
              />
            </div>
            <div>
              <label
                style={{
                  fontSize: "13px",
                  color: "#666",
                }}
              >
                Time
              </label>
              <input
                type="time"
                value={editData.time}
                onChange={(e) =>
                  setEditData({
                    ...editData,
                    time: e.target.value,
                  })
                }
                style={styles.editInput}
              />
            </div>
          </div>
          <label
            style={{
              fontSize: "13px",
              color: "#666",
            }}
          >
            Notes
          </label>
          <textarea
            value={editData.notes || ""}
            onChange={(e) =>
              setEditData({
                ...editData,
                notes: e.target.value,
              })
            }
            style={{
              ...styles.editInput,
              minHeight: "60px",
            }}
          />
        </>
      )}
      {item.category === "symptoms" && (
        <>
          <label
            style={{
              fontSize: "13px",
              color: "#666",
            }}
          >
            Symptom
          </label>
          <input
            type="text"
            value={editData.symptom}
            onChange={(e) =>
              setEditData({
                ...editData,
                symptom: e.target.value,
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
            Severity (1-5)
          </label>
          <input
            type="range"
            min="1"
            max="5"
            value={editData.level}
            onChange={(e) =>
              setEditData({
                ...editData,
                level: parseInt(e.target.value),
              })
            }
            style={{
              width: "100%",
              marginBottom: "0.5rem",
            }}
          />
          <div
            style={{
              textAlign: "center",
              fontSize: "13px",
              color: "#666",
              marginBottom: "0.5rem",
            }}
          >
            Level: {editData.level} / 5
          </div>
          <div style={styles.dateTimeRow}>
            <div>
              <label
                style={{
                  fontSize: "13px",
                  color: "#666",
                }}
              >
                Date
              </label>
              <input
                type="date"
                value={model.editDate}
                onChange={(e) => model.setEditDate(e.target.value)}
                style={styles.editInput}
              />
            </div>
            <div>
              <label
                style={{
                  fontSize: "13px",
                  color: "#666",
                }}
              >
                Time
              </label>
              <input
                type="time"
                value={editData.time}
                onChange={(e) =>
                  setEditData({
                    ...editData,
                    time: e.target.value,
                  })
                }
                style={styles.editInput}
              />
            </div>
          </div>
          <label
            style={{
              fontSize: "13px",
              color: "#666",
            }}
          >
            Notes
          </label>
          <textarea
            value={editData.notes || ""}
            onChange={(e) =>
              setEditData({
                ...editData,
                notes: e.target.value,
              })
            }
            style={{
              ...styles.editInput,
              minHeight: "60px",
            }}
          />
        </>
      )}
      {item.category === "food" && (
        <>
          <label
            style={{
              fontSize: "13px",
              color: "#666",
            }}
          >
            What did you eat?
          </label>
          <textarea
            value={editData.note}
            onChange={(e) =>
              setEditData({
                ...editData,
                note: e.target.value,
              })
            }
            style={{
              ...styles.editInput,
              minHeight: "60px",
            }}
          />
          <div style={styles.dateTimeRow}>
            <div>
              <label
                style={{
                  fontSize: "13px",
                  color: "#666",
                }}
              >
                Date
              </label>
              <input
                type="date"
                value={model.editDate}
                onChange={(e) => model.setEditDate(e.target.value)}
                style={styles.editInput}
              />
            </div>
            <div>
              <label
                style={{
                  fontSize: "13px",
                  color: "#666",
                }}
              >
                Time
              </label>
              <input
                type="time"
                value={editData.time}
                onChange={(e) =>
                  setEditData({
                    ...editData,
                    time: e.target.value,
                  })
                }
                style={styles.editInput}
              />
            </div>
          </div>
          {untilInput}
          <label
            style={{
              fontSize: "13px",
              color: "#666",
            }}
          >
            Notes
          </label>
          <textarea
            value={editData.notes || ""}
            onChange={(e) =>
              setEditData({
                ...editData,
                notes: e.target.value,
              })
            }
            style={{
              ...styles.editInput,
              minHeight: "60px",
            }}
          />
          {ownPhotos && item.entry?.id && (
            <EntryPhotos entryId={item.entry.id} removable />
          )}
          {photoImport && (
            <AddPhotoToMeal
              styles={styles}
              editData={editData}
              setEditData={setEditData}
              timezone={appSettings.timezone}
              today={getTodayDateKey()}
              isToday={model.editDate === getTodayDateKey()}
              onPhotosRead={(files) =>
                setPendingPhotos((current) => [...current, ...files])
              }
              onPhotosUndone={(files) =>
                setPendingPhotos((current) =>
                  current.filter((file) => !files.includes(file)),
                )
              }
            />
          )}
          {photoError && (
            <div role="alert" style={{ color: "#c0392b", fontSize: "14px" }}>
              {photoError}
            </div>
          )}
        </>
      )}
      {item.category === "gym" && (
        <>
          <label
            style={{
              fontSize: "13px",
              color: "#666",
            }}
          >
            Activity
          </label>
          <input
            type="text"
            value={editData.activity}
            onChange={(e) =>
              setEditData({
                ...editData,
                activity: e.target.value,
              })
            }
            style={styles.editInput}
          />
          <div style={styles.dateTimeRow}>
            <div>
              <label
                style={{
                  fontSize: "13px",
                  color: "#666",
                }}
              >
                Date
              </label>
              <input
                type="date"
                value={model.editDate}
                onChange={(e) => model.setEditDate(e.target.value)}
                style={styles.editInput}
              />
            </div>
            <div>
              <label
                style={{
                  fontSize: "13px",
                  color: "#666",
                }}
              >
                Time
              </label>
              <input
                type="time"
                value={editData.time || ""}
                onChange={(e) =>
                  setEditData({
                    ...editData,
                    time: e.target.value,
                  })
                }
                style={styles.editInput}
              />
            </div>
          </div>
          <label
            style={{
              fontSize: "13px",
              color: "#666",
            }}
          >
            Notes
          </label>
          <textarea
            value={editData.notes || ""}
            onChange={(e) =>
              setEditData({
                ...editData,
                notes: e.target.value,
              })
            }
            style={{
              ...styles.editInput,
              minHeight: "60px",
            }}
          />
        </>
      )}
      {item.category === "fasting" && !item.id.startsWith("fast-end") && (
        <div style={styles.dateTimeRow}>
          <div>
            <label
              style={{
                fontSize: "13px",
                color: "#666",
              }}
            >
              Start date
            </label>
            <input
              type="date"
              value={editData.startDate}
              max={editData.endDate}
              onChange={(e) => setEditFastStart(e.target.value, editData.start)}
              style={styles.editInput}
            />
          </div>
          <div>
            <label
              style={{
                fontSize: "13px",
                color: "#666",
              }}
            >
              Start time
            </label>
            <input
              type="time"
              value={editData.start}
              onChange={(e) =>
                setEditFastStart(editData.startDate, e.target.value)
              }
              style={styles.editInput}
            />
          </div>
        </div>
      )}
      {item.category === "fasting" && !item.id.startsWith("fast-start") && (
        <div style={styles.dateTimeRow}>
          <div>
            <label
              style={{
                fontSize: "13px",
                color: "#666",
              }}
            >
              End date
            </label>
            <input
              type="date"
              value={editData.endDate}
              min={editData.startDate}
              max={getTodayDateKey()}
              onChange={(e) => setEditFastEnd(e.target.value, editData.end)}
              style={styles.editInput}
            />
          </div>
          <div>
            <label
              style={{
                fontSize: "13px",
                color: "#666",
              }}
            >
              End time
            </label>
            <input
              type="time"
              value={editData.end}
              onChange={(e) => setEditFastEnd(editData.endDate, e.target.value)}
              style={styles.editInput}
            />
          </div>
        </div>
      )}
      {item.category === "journal" && (
        <>
          <label style={labelStyle} htmlFor="edit-journal-text">
            What happened?
          </label>
          <textarea
            id="edit-journal-text"
            value={editData.text || ""}
            onChange={(e) => setEditData({ ...editData, text: e.target.value })}
            style={{ ...styles.editInput, minHeight: "60px" }}
          />
          <div style={styles.dateTimeRow}>
            <div>
              <label style={labelStyle}>Date</label>
              <input
                type="date"
                value={model.editDate}
                onChange={(e) => model.setEditDate(e.target.value)}
                style={styles.editInput}
              />
            </div>
            <div>
              <label style={labelStyle}>Time</label>
              <input
                type="time"
                value={editData.time || ""}
                onChange={(e) =>
                  setEditData({ ...editData, time: e.target.value })
                }
                style={styles.editInput}
              />
            </div>
          </div>
          {untilInput}
        </>
      )}
      {item.category === "medical" && (
        <>
          <label
            style={{
              fontSize: "13px",
              color: "#666",
            }}
          >
            Visit
          </label>
          <input
            type="text"
            value={editData.event}
            onChange={(e) =>
              setEditData({
                ...editData,
                event: e.target.value,
              })
            }
            style={styles.editInput}
          />
          <div style={styles.dateTimeRow}>
            <div>
              <label
                style={{
                  fontSize: "13px",
                  color: "#666",
                }}
              >
                Date
              </label>
              <input
                type="date"
                value={model.editDate}
                onChange={(e) => model.setEditDate(e.target.value)}
                style={styles.editInput}
              />
            </div>
            <div>
              <label
                style={{
                  fontSize: "13px",
                  color: "#666",
                }}
              >
                Time
              </label>
              <input
                type="time"
                value={editData.time || ""}
                onChange={(e) =>
                  setEditData({
                    ...editData,
                    time: e.target.value,
                  })
                }
                style={styles.editInput}
              />
            </div>
          </div>
          <label
            style={{
              fontSize: "13px",
              color: "#666",
            }}
          >
            Notes
          </label>
          <textarea
            value={editData.notes || ""}
            onChange={(e) =>
              setEditData({
                ...editData,
                notes: e.target.value,
              })
            }
            style={{
              ...styles.editInput,
              minHeight: "60px",
            }}
          />
          {ownPhotos && item.entry?.id && (
            <PhotosEditor
              source={visitSource(item.entry.id)}
              name={editData.event || "Visit"}
              onCount={setVisitPhotoCount}
              onAdded={() => {
                if (!visitReading) return;
                setStepsStatus("📋 Reading next steps…");
                readSteps()
                  .then(() => setStepsStatus(""))
                  .catch(() =>
                    setStepsStatus(
                      "Couldn't read next steps. Try 📋 Read next steps.",
                    ),
                  );
              }}
            />
          )}
          {(stepsText || visitPhotoCount > 0) && (
            <>
              <label
                htmlFor="visit-next-steps"
                style={{ fontSize: "13px", color: "#666" }}
              >
                📋 Next steps (one per line)
              </label>
              <textarea
                id="visit-next-steps"
                value={stepsText}
                onChange={(e) => {
                  setStepsText(e.target.value);
                  const nextSteps = stepsFromText(e.target.value);
                  setEditData({
                    ...editData,
                    nextSteps: nextSteps.length ? nextSteps : undefined,
                    nextStepsEdited: true,
                  });
                }}
                placeholder="Read from the visit's photos, or type your own"
                style={{ ...styles.editInput, minHeight: "170px" }}
              />
              {editData.nextSteps?.length > 0 && !editData.nextStepsEdited && (
                <div style={{ fontSize: "12px", color: "#888" }}>
                  Read from your photos · check them against the paper
                </div>
              )}
            </>
          )}
          {stepsStatus && (
            <div role="status" style={{ fontSize: "14px", color: "#3d2a70" }}>
              {stepsStatus}
            </div>
          )}
          {visitReading && visitPhotoCount > 0 && (
            <ReadNextStepsButton
              again={Boolean(editData.nextSteps?.length)}
              onRead={readSteps}
            />
          )}
        </>
      )}
      {item.category === "timezone" && (
        <>
          <label
            style={{
              fontSize: "13px",
              color: "#666",
            }}
          >
            From
          </label>
          <input
            type="text"
            value={editData.from}
            onChange={(e) =>
              setEditData({
                ...editData,
                from: e.target.value,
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
            To
          </label>
          <input
            type="text"
            value={editData.to}
            onChange={(e) =>
              setEditData({
                ...editData,
                to: e.target.value,
              })
            }
            style={styles.editInput}
          />
          <div style={styles.dateTimeRow}>
            <div>
              <label
                style={{
                  fontSize: "13px",
                  color: "#666",
                }}
              >
                Date
              </label>
              <input
                type="date"
                value={model.editDate}
                onChange={(e) => model.setEditDate(e.target.value)}
                style={styles.editInput}
              />
            </div>
            <div>
              <label
                style={{
                  fontSize: "13px",
                  color: "#666",
                }}
              >
                Time
              </label>
              <input
                type="time"
                value={editData.time || ""}
                onChange={(e) =>
                  setEditData({
                    ...editData,
                    time: e.target.value,
                  })
                }
                style={styles.editInput}
              />
            </div>
          </div>
        </>
      )}
      {item.category === "weight" && (
        <>
          <div style={styles.twoColumnForm}>
            <div>
              <label
                style={{
                  fontSize: "13px",
                  color: "#666",
                }}
              >
                Weight ({weightUnit})
              </label>
              <input
                type="number"
                step="0.1"
                value={editData.weight}
                onChange={(e) =>
                  setEditData({
                    ...editData,
                    weight: e.target.value,
                  })
                }
                style={styles.editInput}
              />
            </div>
            <div>
              <label
                style={{
                  fontSize: "13px",
                  color: "#666",
                }}
              >
                Target
              </label>
              <div
                style={{
                  ...styles.editInput,
                  color: "#666",
                  boxSizing: "border-box",
                }}
              >
                {appSettings.targetWeight
                  ? formatWeight(
                      parseFloat(appSettings.targetWeight),
                      weightUnit,
                    )
                  : "Not set"}
              </div>
            </div>
          </div>
          <div style={styles.dateTimeRow}>
            <div>
              <label
                style={{
                  fontSize: "13px",
                  color: "#666",
                }}
              >
                Date
              </label>
              <input
                type="date"
                value={model.editDate}
                onChange={(e) => model.setEditDate(e.target.value)}
                style={styles.editInput}
              />
            </div>
            <div>
              <label
                style={{
                  fontSize: "13px",
                  color: "#666",
                }}
              >
                Time
              </label>
              <input
                type="time"
                value={editData.time || ""}
                onChange={(e) =>
                  setEditData({
                    ...editData,
                    time: e.target.value,
                  })
                }
                style={styles.editInput}
              />
            </div>
          </div>
        </>
      )}
      {item.category === "vitals" && (
        <>
          <div style={styles.twoColumnForm}>
            <div>
              <label
                style={{
                  fontSize: "13px",
                  color: "#666",
                }}
              >
                Systolic
              </label>
              <input
                type="number"
                value={editData.systolic}
                onChange={(e) =>
                  setEditData({
                    ...editData,
                    systolic: e.target.value,
                  })
                }
                style={styles.editInput}
              />
            </div>
            <div>
              <label
                style={{
                  fontSize: "13px",
                  color: "#666",
                }}
              >
                Diastolic
              </label>
              <input
                type="number"
                value={editData.diastolic}
                onChange={(e) =>
                  setEditData({
                    ...editData,
                    diastolic: e.target.value,
                  })
                }
                style={styles.editInput}
              />
            </div>
          </div>
          <label
            style={{
              fontSize: "13px",
              color: "#666",
            }}
          >
            Pulse (optional)
          </label>
          <input
            type="number"
            value={editData.pulse || ""}
            onChange={(e) =>
              setEditData({
                ...editData,
                pulse: e.target.value,
              })
            }
            style={styles.editInput}
          />
          <div style={styles.dateTimeRow}>
            <div>
              <label
                style={{
                  fontSize: "13px",
                  color: "#666",
                }}
              >
                Date
              </label>
              <input
                type="date"
                value={model.editDate}
                onChange={(e) => model.setEditDate(e.target.value)}
                style={styles.editInput}
              />
            </div>
            <div>
              <label
                style={{
                  fontSize: "13px",
                  color: "#666",
                }}
              >
                Time
              </label>
              <input
                type="time"
                value={editData.time || ""}
                onChange={(e) =>
                  setEditData({
                    ...editData,
                    time: e.target.value,
                  })
                }
                style={styles.editInput}
              />
            </div>
          </div>
          <label
            style={{
              fontSize: "13px",
              color: "#666",
            }}
          >
            Notes
          </label>
          <textarea
            value={editData.notes || ""}
            onChange={(e) =>
              setEditData({
                ...editData,
                notes: e.target.value,
              })
            }
            style={{
              ...styles.editInput,
              minHeight: "60px",
            }}
          />
        </>
      )}
      {item.category === "sleep" && (
        <>
          <label
            style={{
              fontSize: "13px",
              color: "#666",
            }}
          >
            Total sleep
          </label>
          <div style={styles.twoColumnForm}>
            <div>
              <label
                style={{
                  fontSize: "13px",
                  color: "#666",
                }}
              >
                Hours
              </label>
              <input
                type="number"
                value={editData.totalHoursH}
                onChange={(e) =>
                  setEditData({
                    ...editData,
                    totalHoursH: e.target.value,
                  })
                }
                style={styles.editInput}
              />
            </div>
            <div>
              <label
                style={{
                  fontSize: "13px",
                  color: "#666",
                }}
              >
                Minutes
              </label>
              <input
                type="number"
                value={editData.totalHoursM}
                onChange={(e) =>
                  setEditData({
                    ...editData,
                    totalHoursM: e.target.value,
                  })
                }
                style={styles.editInput}
              />
            </div>
          </div>
          <label
            style={{
              fontSize: "13px",
              color: "#666",
            }}
          >
            Deep sleep (optional)
          </label>
          <div style={styles.twoColumnForm}>
            <div>
              <label
                style={{
                  fontSize: "13px",
                  color: "#666",
                }}
              >
                Hours
              </label>
              <input
                type="number"
                value={editData.deepHoursH || ""}
                onChange={(e) =>
                  setEditData({
                    ...editData,
                    deepHoursH: e.target.value,
                  })
                }
                style={styles.editInput}
              />
            </div>
            <div>
              <label
                style={{
                  fontSize: "13px",
                  color: "#666",
                }}
              >
                Minutes
              </label>
              <input
                type="number"
                value={editData.deepHoursM || ""}
                onChange={(e) =>
                  setEditData({
                    ...editData,
                    deepHoursM: e.target.value,
                  })
                }
                style={styles.editInput}
              />
            </div>
          </div>
          <label
            style={{
              fontSize: "13px",
              color: "#666",
            }}
          >
            REM sleep (optional)
          </label>
          <div style={styles.twoColumnForm}>
            <div>
              <label
                style={{
                  fontSize: "13px",
                  color: "#666",
                }}
              >
                Hours
              </label>
              <input
                type="number"
                value={editData.remHoursH || ""}
                onChange={(e) =>
                  setEditData({
                    ...editData,
                    remHoursH: e.target.value,
                  })
                }
                style={styles.editInput}
              />
            </div>
            <div>
              <label
                style={{
                  fontSize: "13px",
                  color: "#666",
                }}
              >
                Minutes
              </label>
              <input
                type="number"
                value={editData.remHoursM || ""}
                onChange={(e) =>
                  setEditData({
                    ...editData,
                    remHoursM: e.target.value,
                  })
                }
                style={styles.editInput}
              />
            </div>
          </div>
          <div style={styles.dateTimeRow}>
            <div>
              <label
                style={{
                  fontSize: "13px",
                  color: "#666",
                }}
              >
                Date
              </label>
              <input
                type="date"
                value={model.editDate}
                onChange={(e) => model.setEditDate(e.target.value)}
                style={styles.editInput}
              />
            </div>
            <div>
              <label
                style={{
                  fontSize: "13px",
                  color: "#666",
                }}
              >
                Time
              </label>
              <input
                type="time"
                value={editData.time || ""}
                onChange={(e) =>
                  setEditData({
                    ...editData,
                    time: e.target.value,
                  })
                }
                style={styles.editInput}
              />
            </div>
          </div>
          <label
            style={{
              fontSize: "13px",
              color: "#666",
            }}
          >
            Notes
          </label>
          <textarea
            value={editData.notes || ""}
            onChange={(e) =>
              setEditData({
                ...editData,
                notes: e.target.value,
              })
            }
            style={{
              ...styles.editInput,
              minHeight: "60px",
            }}
          />
        </>
      )}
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
              editData.until &&
              editData.time &&
              editData.until <= editData.time
            ) {
              setUntilError("The until time has to be after the start time.");
              return false;
            }
            setUntilError("");
            // The photos go first: if they can't be kept, nothing is saved
            // yet and Save can simply be tapped again.
            if (pendingPhotos.length && item.entry?.id) {
              setPhotoError("");
              try {
                await keepPhotos(
                  [item.entry.id],
                  await keepCopies(pendingPhotos),
                );
                setPendingPhotos([]);
              } catch (caught) {
                setPhotoError(
                  caught instanceof ApiError && caught.status
                    ? caught.message
                    : "Couldn't keep the photo. Check your connection and tap Save again.",
                );
                return false;
              }
            }
            if (!(await saveEdit(item.category, saveOptions))) return false;
            onClose();
          }}
          style={styles.saveButton}
        >
          Save
        </button>
        <button
          onClick={() => {
            cancelEdit();
            onClose();
          }}
          style={styles.cancelButton}
        >
          Cancel
        </button>
        <button
          onClick={async () => {
            if (
              !(await deleteEntry(
                item.category,
                item.entry.id,
                editData._revision,
                saveOptions,
              ))
            )
              return false;
            cancelEdit();
            onClose();
          }}
          style={styles.deleteButton}
        >
          Delete
        </button>
      </div>
    </div>
  );
}
