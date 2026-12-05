import NoteLine from "./NoteLine";
import { formatWeight } from "../../shared/units";
export default function Timeline({ model }) {
  const {
    styles,
    dayTimeline,
    getTodayDateKey,
    timelineEditingKey,
    editData,
    setEditData,
    setEditFastStart,
    setEditFastEnd,
    saveEdit,
    setTimelineEditingKey,
    cancelEdit,
    deleteEntry,
    startEdit,
    formatTime12h,
    appSettings,
    activeFast,
    setActiveFastDraft,
    editActiveFastTime,
    setEditActiveFastTime,
    editActiveFastDate,
    setEditActiveFastDate,
    saveActiveFastStartTime,
  } = model;
  const weightUnit = appSettings.weightUnit || "kg";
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
                        <div style={styles.twoColumnForm}>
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
                              onChange={(e) =>
                                model.setEditDate(e.target.value)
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
                        <div style={styles.twoColumnForm}>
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
                              onChange={(e) =>
                                model.setEditDate(e.target.value)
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
                        <div style={styles.twoColumnForm}>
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
                              onChange={(e) =>
                                model.setEditDate(e.target.value)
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
                    {item.category === "gym" && (
                      <>
                        <label
                          style={{
                            fontSize: "13px",
                            color: "#666",
                          }}
                        >
                          Gym activity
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
                        <div style={styles.twoColumnForm}>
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
                              onChange={(e) =>
                                model.setEditDate(e.target.value)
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
                    {item.category === "fasting" &&
                      (item.id.startsWith("fast-end") ? (
                        <div style={styles.twoColumnForm}>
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
                              onChange={(e) =>
                                setEditFastEnd(e.target.value, editData.end)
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
                              End time
                            </label>
                            <input
                              type="time"
                              value={editData.end}
                              onChange={(e) =>
                                setEditFastEnd(editData.endDate, e.target.value)
                              }
                              style={styles.editInput}
                            />
                          </div>
                        </div>
                      ) : (
                        <div style={styles.twoColumnForm}>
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
                              onChange={(e) =>
                                setEditFastStart(e.target.value, editData.start)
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
                              Start time
                            </label>
                            <input
                              type="time"
                              value={editData.start}
                              onChange={(e) =>
                                setEditFastStart(
                                  editData.startDate,
                                  e.target.value,
                                )
                              }
                              style={styles.editInput}
                            />
                          </div>
                        </div>
                      ))}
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
                        <div style={styles.twoColumnForm}>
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
                              onChange={(e) =>
                                model.setEditDate(e.target.value)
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
                        <div style={styles.twoColumnForm}>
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
                              onChange={(e) =>
                                model.setEditDate(e.target.value)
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
                        <div style={styles.twoColumnForm}>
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
                              onChange={(e) =>
                                model.setEditDate(e.target.value)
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
                        <div style={styles.twoColumnForm}>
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
                              onChange={(e) =>
                                model.setEditDate(e.target.value)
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
                        <div style={styles.twoColumnForm}>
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
                              onChange={(e) =>
                                model.setEditDate(e.target.value)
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
                          if (!(await saveEdit(item.category))) return false;
                          setTimelineEditingKey(null);
                        }}
                        style={styles.saveButton}
                      >
                        Save
                      </button>
                      <button
                        onClick={() => {
                          cancelEdit();
                          setTimelineEditingKey(null);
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
                            ))
                          )
                            return false;
                          cancelEdit();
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
