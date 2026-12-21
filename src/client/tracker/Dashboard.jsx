import { latestByTime } from "../../shared/selectors";
import { planForDay } from "../../shared/checklist";
import { scheduledOn } from "../../shared/model";
import MoveTime, { movedNote } from "./MoveTime";
import { formatWeight, toKg, weightInputValue } from "../../shared/units";
import { useEffect, useState } from "react";
import Timeline from "./Timeline";
export default function Dashboard({ model }) {
  const {
    styles,
    activeFast,
    getTodayDateKey,
    appSettings,
    getFastTargetEnd,
    stopFast,
    getElapsedFastLabel,
    formatTime12h,
    getNextFastPrediction,
    startFast,
    fastingStatus,
    getEatingWindowStatus,
    todayData,
    showWeightEntryForm,
    setShowWeightEntryForm,
    formData,
    setFormData,
    addEntry,
    getCurrentTimeHHMM,
    getMostRecentWeight,
    parseLocalDate,
    recurringSupps,
    isSuppScheduledToday,
    recurringGym,
    recurringMeals,
    entries,
    moveRecurring,
    isRecurringDone,
    isRecurringGymDone,
    isRecurringMealDone,
    confirmingMealId,
    setConfirmingMealId,
    confirmMealTime,
    setConfirmMealTime,
    confirmMealDate,
    setConfirmMealDate,
    confirmRecurringMealDone,
    isRecurringFailed,
    confirmingSuppId,
    confirmingGymId,
    setConfirmingSuppId,
    setConfirmingGymId,
    confirmTime,
    confirmGymTime,
    setConfirmTime,
    setConfirmGymTime,
    confirmDate,
    confirmGymDate,
    setConfirmDate,
    setConfirmGymDate,
    confirmRecurringDone,
    confirmRecurringGymDone,
    confirmNotes,
    setConfirmNotes,
    markRecurringFailed,
    renderAddEntryCard,
    setActiveTab,
    isWeightFailed,
    markWeightFailed,
    clearWeightFailed,
    currentDate,
    isViewingToday,
    setCurrentDate,
    editingActiveFastStart,
    setEditingActiveFastStart,
    setActiveFastDraft,
    editActiveFastTime,
    setEditActiveFastTime,
    editActiveFastDate,
    setEditActiveFastDate,
    saveActiveFastStartTime,
    setTimelineEditingKey,
    timelineEditingKey,
    editingCategory,
    editingId,
    editData,
    startEdit,
    cancelEdit,
    setEditFastEnd,
    saveEdit,
  } = model;
  // Each kind of planned item: how it shows, and its own confirm state.
  const planKinds = {
    supplement: {
      icon: "💊",
      prefix: "recurring-",
      isDone: isRecurringDone,
      confirmingId: confirmingSuppId,
      setConfirmingId: setConfirmingSuppId,
      confirmTimeVal: confirmTime,
      setConfirmTimeVal: setConfirmTime,
      confirmDateVal: confirmDate,
      setConfirmDateVal: setConfirmDate,
      onConfirmDone: confirmRecurringDone,
    },
    gym: {
      icon: "🤸",
      prefix: "recurring-gym-",
      isDone: isRecurringGymDone,
      confirmingId: confirmingGymId,
      setConfirmingId: setConfirmingGymId,
      confirmTimeVal: confirmGymTime,
      setConfirmTimeVal: setConfirmGymTime,
      confirmDateVal: confirmGymDate,
      setConfirmDateVal: setConfirmGymDate,
      onConfirmDone: confirmRecurringGymDone,
    },
    meal: {
      icon: "🍽️",
      prefix: "recurring-meal-",
      isDone: isRecurringMealDone,
      confirmingId: confirmingMealId,
      setConfirmingId: setConfirmingMealId,
      confirmTimeVal: confirmMealTime,
      setConfirmTimeVal: setConfirmMealTime,
      confirmDateVal: confirmMealDate,
      setConfirmDateVal: setConfirmMealDate,
      onConfirmDone: confirmRecurringMealDone,
    },
  };
  // The running fast's stats stay folded away until the header is tapped.
  const [fastDetailsOpen, setFastDetailsOpen] = useState(false);
  const [eatDetailsOpen, setEatDetailsOpen] = useState(false);
  // "Edit end time" on the eating view corrects when the last fast ended,
  // through the same edit state as the Day Timeline's "Fast ended" row.
  const lastFast = (todayData.fasting ?? [])
    .slice()
    .sort((a, b) => b.endTimestampMs - a.endTimestampMs)[0];
  const [editingFastEnd, setEditingFastEnd] = useState(false);
  const [fastEndError, setFastEndError] = useState("");
  const fastEndEditing =
    editingFastEnd &&
    timelineEditingKey === null &&
    editingCategory === "fasting" &&
    Boolean(lastFast) &&
    editingId === lastFast.id;
  useEffect(() => {
    // Another editor took over (or the fast moved days): close this one.
    if (editingFastEnd && !fastEndEditing) setEditingFastEnd(false);
  }, [editingFastEnd, fastEndEditing]);
  const saveFastEnd = async () => {
    const end = Number(editData.endTimestampMs);
    if (!editData.endDate || !editData.end || !Number.isFinite(end)) {
      setFastEndError("Enter the date and time the fast ended.");
      return;
    }
    if (end > Date.now()) {
      setFastEndError("The end time can't be in the future.");
      return;
    }
    if (end <= Number(editData.startTimestampMs)) {
      setFastEndError(
        `The fast started at ${formatTime12h(editData.start)}; it has to end after that.`,
      );
      return;
    }
    setFastEndError("");
    if (await saveEdit("fasting", { stay: true })) setEditingFastEnd(false);
  };
  const weightDateWarning = !isViewingToday && (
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
  );
  const hasWeightToday = !!(todayData.weight && todayData.weight.length > 0);
  // A skipped weigh-in stops pinning the Weight card to the top of the day.
  const weightFailed = !hasWeightToday && isWeightFailed();
  // A finished weigh-in (logged or skipped) has nothing left to act on,
  // so the card moves down out of the way.
  const weightDone = hasWeightToday || weightFailed;
  const weightCard = !appSettings.hideWeightCard && (
    <div
      style={{
        ...styles.card,
        order: hasWeightToday || weightFailed ? 0 : -1,
      }}
    >
      <div style={styles.cardTitle}>⚖️ Weight</div>
      {(() => {
        const weightUnit = appSettings.weightUnit || "kg";
        const target = appSettings.targetWeight
          ? parseFloat(appSettings.targetWeight)
          : null;
        if (hasWeightToday) {
          const latest = latestByTime(todayData.weight);
          const current = parseFloat(latest.weight);
          const diff = target !== null ? current - target : null;
          // Thresholds stay in kg regardless of display unit — only the
          // shown number and label change with weightUnit.
          const deltaColor =
            diff === null
              ? "#666"
              : diff >= 2
                ? "#e74c3c"
                : diff > 0
                  ? "#f39c12"
                  : "#27ae60";
          const displayDiff =
            diff === null ? null : weightInputValue(diff, weightUnit);
          const deltaLabel =
            displayDiff === null
              ? "—"
              : displayDiff > 0
                ? `+${displayDiff.toFixed(1)}`
                : displayDiff < 0
                  ? `${displayDiff.toFixed(1)}`
                  : "0";
          return (
            <>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-around",
                  textAlign: "center",
                  flexWrap: "wrap",
                  gap: "1rem",
                  marginBottom: "1rem",
                }}
              >
                <div>
                  <div
                    style={{
                      fontSize: "26px",
                      fontWeight: "700",
                      color: "#333",
                    }}
                  >
                    {formatWeight(latest.weight, weightUnit)}
                  </div>
                  <div
                    style={{
                      fontSize: "12px",
                      color: "#666",
                      marginTop: "0.2rem",
                    }}
                  >
                    Today's Weight
                  </div>
                </div>
                <div>
                  <div
                    style={{
                      fontSize: "26px",
                      fontWeight: "700",
                      color: "#333",
                    }}
                  >
                    {target !== null ? formatWeight(target, weightUnit) : "—"}
                  </div>
                  <div
                    style={{
                      fontSize: "12px",
                      color: "#666",
                      marginTop: "0.2rem",
                    }}
                  >
                    Target
                  </div>
                </div>
                <div>
                  <div
                    style={{
                      fontSize: "26px",
                      fontWeight: "700",
                      color: deltaColor,
                    }}
                  >
                    {deltaLabel}
                  </div>
                  <div
                    style={{
                      fontSize: "12px",
                      color: "#666",
                      marginTop: "0.2rem",
                    }}
                  >
                    Delta ({weightUnit})
                  </div>
                </div>
              </div>

              {!showWeightEntryForm ? (
                <div
                  onClick={() => setShowWeightEntryForm(true)}
                  style={{
                    textAlign: "center",
                    color: "#666",
                    fontWeight: "600",
                    fontSize: "14px",
                    cursor: "pointer",
                  }}
                >
                  + Log another entry
                </div>
              ) : (
                <div>
                  {weightDateWarning}
                  <div
                    style={{
                      display: "flex",
                      gap: "0.75rem",
                      alignItems: "flex-end",
                      flexWrap: "wrap",
                    }}
                  >
                    <div
                      style={{
                        flex: 1,
                        minWidth: "140px",
                      }}
                    >
                      <label style={styles.label}>Weight ({weightUnit})</label>
                      <input
                        type="number"
                        step="0.1"
                        placeholder="e.g., 75.5"
                        value={formData.weight}
                        onChange={(e) =>
                          setFormData({
                            ...formData,
                            weight: e.target.value,
                          })
                        }
                        style={styles.input}
                      />
                    </div>
                    <button
                      onClick={async () => {
                        if (formData.weight) {
                          if (
                            !(await addEntry("weight", {
                              weight: toKg(
                                parseFloat(formData.weight),
                                weightUnit,
                              ),
                              time: getCurrentTimeHHMM(),
                            }))
                          )
                            return false;
                          setShowWeightEntryForm(false);
                        }
                      }}
                      style={{
                        ...styles.button,
                        width: "auto",
                        padding: "0.9rem 1.5rem",
                      }}
                    >
                      Log
                    </button>
                  </div>
                  <div
                    onClick={() => setShowWeightEntryForm(false)}
                    style={{
                      textAlign: "center",
                      color: "#666",
                      fontWeight: "600",
                      fontSize: "13px",
                      cursor: "pointer",
                      marginTop: "0.5rem",
                    }}
                  >
                    Cancel
                  </div>
                </div>
              )}
            </>
          );
        }
        if (weightFailed) {
          return (
            <div
              onClick={async () => await clearWeightFailed()}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.75rem",
                padding: "1rem 1.25rem",
                backgroundColor: "#fdecea",
                border: "2px solid #e74c3c",
                borderRadius: "8px",
                cursor: "pointer",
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
              <div
                style={{
                  flex: 1,
                  minWidth: 0,
                  fontWeight: "600",
                  fontSize: "17px",
                  color: "#c0392b",
                  textDecoration: "line-through",
                }}
              >
                Today's weigh-in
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
        const recent = getMostRecentWeight();
        return (
          <>
            {recent && (
              <div
                style={{
                  fontSize: "14px",
                  color: "#666",
                  marginBottom: "1rem",
                }}
              >
                Last recorded: {formatWeight(recent.entry.weight, weightUnit)}{" "}
                on{" "}
                {parseLocalDate(recent.date).toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                })}
                {target !== null &&
                  ` · Target: ${formatWeight(target, weightUnit)}`}
              </div>
            )}
            {weightDateWarning}
            <div
              style={{
                display: "flex",
                gap: "0.75rem",
                alignItems: "flex-end",
                flexWrap: "wrap",
              }}
            >
              <div
                style={{
                  flex: 1,
                  minWidth: "140px",
                }}
              >
                <label style={styles.label}>Weight ({weightUnit})</label>
                <input
                  type="number"
                  step="0.1"
                  placeholder="e.g., 75.5"
                  value={formData.weight}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      weight: e.target.value,
                    })
                  }
                  style={styles.input}
                />
              </div>
              <button
                onClick={async () => {
                  if (formData.weight) {
                    if (
                      !(await addEntry("weight", {
                        weight: toKg(parseFloat(formData.weight), weightUnit),
                        time: getCurrentTimeHHMM(),
                      }))
                    )
                      return false;
                  }
                }}
                style={{
                  ...styles.button,
                  width: "auto",
                  padding: "0.9rem 1.5rem",
                }}
              >
                Log
              </button>
            </div>
            {target !== null && !recent && (
              <div
                style={{
                  fontSize: "13px",
                  color: "#666",
                  marginTop: "0.75rem",
                }}
              >
                Target: {formatWeight(target, weightUnit)}
              </div>
            )}
            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                marginTop: "0.75rem",
              }}
            >
              <span
                onClick={async () => await markWeightFailed()}
                style={{
                  color: "#e74c3c",
                  fontWeight: "700",
                  fontSize: "15px",
                  cursor: "pointer",
                }}
              >
                Mark as Skipped
              </span>
            </div>
          </>
        );
      })()}
    </div>
  );
  return (
    <div
      style={{ ...styles.content, display: "flex", flexDirection: "column" }}
    >
      {!appSettings.hideFastingCard && (
        <div id="fasting-card" style={styles.card}>
          {(() => {
            // The card's title is the current status; tapping it folds the
            // details in or out, and the one action sits beside it.
            const titleButton = (open, toggle, color, label) => (
              <button
                type="button"
                aria-expanded={open}
                onClick={toggle}
                style={{
                  background: "none",
                  border: "none",
                  padding: 0,
                  cursor: "pointer",
                  textAlign: "left",
                  fontFamily: "inherit",
                  fontSize: "19px",
                  fontWeight: "700",
                  letterSpacing: "-0.3px",
                  whiteSpace: "nowrap",
                  color,
                }}
              >
                <span>{label}</span>{" "}
                <span aria-hidden="true" style={{ color: "#999" }}>
                  {open ? "⌄" : "›"}
                </span>
              </button>
            );
            const actionStyle = (backgroundColor) => ({
              backgroundColor,
              color: "#fff",
              border: "none",
              borderRadius: "8px",
              padding: "0.5rem 1rem",
              fontSize: "15px",
              fontWeight: "700",
              letterSpacing: "normal",
              whiteSpace: "nowrap",
              flexShrink: 0,
              cursor: "pointer",
            });
            const urgencyColors = {
              gray: "#999",
              green: "#27ae60",
              yellow: "#f39c12",
              red: "#e74c3c",
            };
            return (
              <div style={{ ...styles.cardTitle, gap: "0.5rem" }}>
                {activeFast ? (
                  titleButton(
                    fastDetailsOpen,
                    () => setFastDetailsOpen((open) => !open),
                    "#3498db",
                    "⏳ You're Fasting!",
                  )
                ) : fastingStatus ? (
                  titleButton(
                    eatDetailsOpen,
                    () => setEatDetailsOpen((open) => !open),
                    "#27ae60",
                    "🍽️ You're Eating!",
                  )
                ) : (
                  <span
                    style={{
                      fontSize: "19px",
                      whiteSpace: "nowrap",
                      color: "#27ae60",
                    }}
                  >
                    🍽️ You're Eating!
                  </span>
                )}
                {activeFast
                  ? !editingActiveFastStart && (
                      <button
                        onClick={stopFast}
                        style={actionStyle(
                          getFastTargetEnd(
                            activeFast.startTimestampMs,
                            activeFast.timezone,
                          ).goalMet
                            ? "#27ae60"
                            : "#3498db",
                        )}
                      >
                        Stop Fast
                      </button>
                    )
                  : !fastEndEditing && (
                      <button
                        onClick={startFast}
                        style={actionStyle(
                          urgencyColors[getNextFastPrediction().urgency],
                        )}
                      >
                        Start Fast
                      </button>
                    )}
              </div>
            );
          })()}
          <div
            style={{
              fontSize: "16px",
              color: "#666",
              lineHeight: "2",
              fontWeight: "500",
            }}
          >
            {activeFast ? (
              editingActiveFastStart ? (
                <div
                  style={{
                    padding: "1rem 1.25rem",
                    backgroundColor: "#fff",
                    border: "2px solid #333",
                    borderRadius: "8px",
                  }}
                >
                  <label style={{ fontSize: "13px", color: "#666" }}>
                    Actual fast start date
                    <input
                      type="date"
                      value={editActiveFastDate}
                      max={getTodayDateKey()}
                      onChange={(e) => setEditActiveFastDate(e.target.value)}
                      style={styles.editInput}
                    />
                  </label>
                  <label style={{ fontSize: "13px", color: "#666" }}>
                    Actual fast start time
                    <input
                      type="time"
                      value={editActiveFastTime}
                      onChange={(e) => setEditActiveFastTime(e.target.value)}
                      style={styles.editInput}
                    />
                  </label>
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
                          await saveActiveFastStartTime(
                            editActiveFastDate,
                            editActiveFastTime,
                          )
                        )
                          setEditingActiveFastStart(false);
                      }}
                      style={styles.saveButton}
                    >
                      Save
                    </button>
                    <button
                      onClick={() => setEditingActiveFastStart(false)}
                      style={styles.cancelButton}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                (() => {
                  const goalHours = appSettings.fastingGoalHours || 16;
                  const target = getFastTargetEnd(
                    activeFast.startTimestampMs,
                    activeFast.timezone,
                  );
                  const elapsedHoursDecimal = target.elapsedHours;
                  const percent = target.percent;
                  const percentColor = target.goalMet ? "#27ae60" : "#3498db";
                  const isPastGoal = target.goalMet;
                  const absRemainMin = target.remainingMinutes;
                  const remHoursPart = Math.floor(absRemainMin / 60);
                  const remMinutesPart = absRemainMin % 60;
                  // Where "now" sits between the fast's start and its goal, for the bar.
                  const barPercent = Math.min(
                    100,
                    Math.max(
                      0,
                      ((Date.now() - activeFast.startTimestampMs) /
                        Math.max(
                          1,
                          target.endTimestampMs - activeFast.startTimestampMs,
                        )) *
                        100,
                    ),
                  );
                  const barFill = isPastGoal ? "#27ae60" : "#3498db";
                  const barArrow = isPastGoal ? "#1e7e4f" : "#1f6fa8";

                  return (
                    <div>
                      <div
                        id="fasting-progress"
                        style={{
                          marginBottom: fastDetailsOpen ? "1.25rem" : 0,
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "baseline",
                            fontSize: "11px",
                            color: "#999",
                            marginBottom: "4px",
                          }}
                        >
                          <span>{formatTime12h(activeFast.startTime)}</span>
                          <span
                            data-testid="fasting-elapsed"
                            style={{
                              fontSize: "26px",
                              fontWeight: "700",
                              lineHeight: 1.2,
                              color: isPastGoal ? "#27ae60" : "#333",
                            }}
                          >
                            {getElapsedFastLabel()}
                          </span>
                          <span>{formatTime12h(target.time)} →</span>
                        </div>
                        <div
                          style={{
                            position: "relative",
                            height: "14px",
                            marginBottom: "10px",
                          }}
                        >
                          <div
                            style={{
                              position: "absolute",
                              left: 0,
                              top: "3px",
                              height: "8px",
                              width: "100%",
                              borderRadius: "4px",
                              backgroundColor: "#e6e6e6",
                            }}
                          />
                          <div
                            style={{
                              position: "absolute",
                              left: 0,
                              top: "3px",
                              height: "8px",
                              width: `${barPercent}%`,
                              borderRadius: "4px",
                              backgroundColor: barFill,
                            }}
                          />
                          <div
                            data-testid="fasting-progress-arrow"
                            style={{
                              position: "absolute",
                              left: `${barPercent}%`,
                              top: "50%",
                              transform: "translate(-30%, -50%)",
                              width: 0,
                              height: 0,
                              borderTop: "7px solid transparent",
                              borderBottom: "7px solid transparent",
                              borderLeft: `11px solid ${barArrow}`,
                            }}
                          />
                        </div>
                      </div>

                      {fastDetailsOpen && (
                        <>
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-around",
                              textAlign: "center",
                              flexWrap: "wrap",
                              gap: "1rem",
                            }}
                          >
                            <div>
                              <div
                                style={{
                                  fontSize: "26px",
                                  fontWeight: "700",
                                  color: percentColor,
                                }}
                              >
                                {percent}%
                              </div>
                              <div
                                style={{
                                  fontSize: "12px",
                                  color: "#666",
                                  marginTop: "0.2rem",
                                }}
                              >
                                {target.goalMet ? "Goal met" : "Goal Progress"}
                              </div>
                              <div
                                style={{
                                  fontSize: "11px",
                                  color: "#999",
                                  marginTop: "0.1rem",
                                }}
                              >
                                {elapsedHoursDecimal.toFixed(1)}h / {goalHours}h
                              </div>
                            </div>
                            <div>
                              <div
                                style={{
                                  fontSize: "26px",
                                  fontWeight: "700",
                                  color: "#333",
                                }}
                              >
                                {formatTime12h(target.time)}
                              </div>
                              <div
                                style={{
                                  fontSize: "12px",
                                  color: "#666",
                                  marginTop: "0.2rem",
                                }}
                              >
                                Fast Ends
                              </div>
                              <div
                                style={{
                                  fontSize: "11px",
                                  color: "#999",
                                  marginTop: "0.1rem",
                                }}
                              >
                                {target.dayLabel} ·{" "}
                                {isPastGoal
                                  ? `${remHoursPart}h ${remMinutesPart}m over`
                                  : `${remHoursPart}h ${remMinutesPart}m left`}
                              </div>
                            </div>
                          </div>

                          <div
                            style={{ textAlign: "center", marginTop: "1rem" }}
                          >
                            <button
                              onClick={() => {
                                setTimelineEditingKey(null);
                                setActiveFastDraft({ ...activeFast });
                                setEditActiveFastTime(activeFast.startTime);
                                setEditActiveFastDate(activeFast.startDateKey);
                                setEditingActiveFastStart(true);
                              }}
                              style={{
                                background: "none",
                                border: "none",
                                padding: "0.25rem 0.5rem",
                                color: "#666",
                                fontWeight: "600",
                                fontSize: "13px",
                                cursor: "pointer",
                              }}
                            >
                              Edit start time
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })()
              )
            ) : (
              <div>
                {fastingStatus
                  ? (() => {
                      const progress = getEatingWindowStatus();
                      if (!progress) return null;
                      if (fastEndEditing)
                        return (
                          <div
                            style={{
                              padding: "1rem 1.25rem",
                              backgroundColor: "#fff",
                              border: "2px solid #333",
                              borderRadius: "8px",
                            }}
                          >
                            <label style={{ fontSize: "13px", color: "#666" }}>
                              Actual fast end date
                              <input
                                type="date"
                                value={editData.endDate}
                                max={getTodayDateKey()}
                                onChange={(e) =>
                                  setEditFastEnd(e.target.value, editData.end)
                                }
                                style={styles.editInput}
                              />
                            </label>
                            <label style={{ fontSize: "13px", color: "#666" }}>
                              Actual fast end time
                              <input
                                type="time"
                                value={editData.end}
                                onChange={(e) =>
                                  setEditFastEnd(
                                    editData.endDate,
                                    e.target.value,
                                  )
                                }
                                style={styles.editInput}
                              />
                            </label>
                            {fastEndError && (
                              <div
                                role="alert"
                                style={{
                                  fontSize: "13px",
                                  marginBottom: "0.5rem",
                                }}
                              >
                                {fastEndError}
                              </div>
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
                                onClick={saveFastEnd}
                                style={styles.saveButton}
                              >
                                Save
                              </button>
                              <button
                                onClick={() => {
                                  cancelEdit();
                                  setFastEndError("");
                                  setEditingFastEnd(false);
                                }}
                                style={styles.cancelButton}
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        );
                      const next = getNextFastPrediction();
                      const urgencyColors = {
                        gray: "#999",
                        green: "#27ae60",
                        yellow: "#f39c12",
                        red: "#e74c3c",
                      };
                      const fillColor = next.isOverdue
                        ? urgencyColors[next.urgency]
                        : "#27ae60";
                      const arrowColor = next.isOverdue ? fillColor : "#1e7e4f";
                      const summary = next.isOverdue
                        ? `${next.hoursPart}h ${next.minutesPart}m overdue`
                        : `${progress.elapsedHoursPart}h ${progress.elapsedMinutesPart}m in · ${next.hoursPart}h ${next.minutesPart}m to go`;
                      return (
                        <div>
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              fontSize: "11px",
                              color: "#999",
                              marginBottom: "4px",
                            }}
                          >
                            <span>{formatTime12h(progress.startTime)}</span>
                            <span>{formatTime12h(progress.endTime)} →</span>
                          </div>
                          <div
                            style={{
                              position: "relative",
                              height: "14px",
                              marginBottom: eatDetailsOpen ? "10px" : 0,
                            }}
                          >
                            <div
                              style={{
                                position: "absolute",
                                left: 0,
                                top: "3px",
                                height: "8px",
                                width: "100%",
                                borderRadius: "4px",
                                backgroundColor: "#e6e6e6",
                              }}
                            />
                            <div
                              style={{
                                position: "absolute",
                                left: 0,
                                top: "3px",
                                height: "8px",
                                width: `${progress.percent}%`,
                                borderRadius: "4px",
                                backgroundColor: fillColor,
                              }}
                            />
                            <div
                              style={{
                                position: "absolute",
                                left: `${progress.percent}%`,
                                top: "50%",
                                transform: "translate(-30%, -50%)",
                                width: 0,
                                height: 0,
                                borderTop: "7px solid transparent",
                                borderBottom: "7px solid transparent",
                                borderLeft: `11px solid ${arrowColor}`,
                              }}
                            />
                          </div>
                          {eatDetailsOpen && (
                            <>
                              <div
                                style={{
                                  textAlign: "center",
                                  fontSize: "13px",
                                  color: "#666",
                                }}
                              >
                                {summary}
                              </div>
                              <div
                                style={{
                                  textAlign: "center",
                                  fontSize: "12px",
                                  color: "#999",
                                }}
                              >
                                Last fast {fastingStatus.hours}h
                              </div>
                              <div
                                style={{
                                  textAlign: "center",
                                  marginTop: "0.5rem",
                                }}
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    setTimelineEditingKey(null);
                                    startEdit("fasting", lastFast);
                                    setFastEndError("");
                                    setEditingFastEnd(true);
                                  }}
                                  style={{
                                    background: "none",
                                    border: "none",
                                    padding: "0.25rem 0.5rem",
                                    color: "#666",
                                    fontWeight: "600",
                                    fontSize: "13px",
                                    cursor: "pointer",
                                  }}
                                >
                                  Edit end time
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })()
                  : (() => {
                      const next = getNextFastPrediction();
                      const urgencyColors = {
                        gray: "#999",
                        green: "#27ae60",
                        yellow: "#f39c12",
                        red: "#e74c3c",
                      };
                      const nextColor = urgencyColors[next.urgency];
                      const nextBig = next.isOverdue
                        ? "Overdue"
                        : `${next.hoursPart}h ${next.minutesPart}m`;
                      const nextSub = next.isOverdue
                        ? `${next.hoursPart}h ${next.minutesPart}m past ${formatTime12h(next.time)}`
                        : `at ${formatTime12h(next.time)}`;
                      return (
                        <div
                          style={{
                            textAlign: "center",
                          }}
                        >
                          <div
                            style={{
                              fontSize: "13px",
                              color: "#999",
                              marginBottom: "0.5rem",
                            }}
                          >
                            No fast logged today yet
                          </div>
                          <div
                            style={{
                              fontSize: "28px",
                              fontWeight: "700",
                              color: nextColor,
                            }}
                          >
                            {nextBig}
                          </div>
                          <div
                            style={{
                              fontSize: "12px",
                              color: "#666",
                              marginTop: "0.2rem",
                            }}
                          >
                            Next Fast
                          </div>
                          <div
                            style={{
                              fontSize: "11px",
                              color: "#999",
                              marginTop: "0.1rem",
                            }}
                          >
                            {nextSub}
                          </div>
                        </div>
                      );
                    })()}
              </div>
            )}
          </div>
        </div>
      )}

      {!weightDone && weightCard}

      {(() => {
        const now = new Date();
        const nowTotalMin = now.getHours() * 60 + now.getMinutes();
        // Today's pending items, including ones moved here from another
        // day; items moved away to another day wait there instead.
        const allPendingItems = planForDay(
          { entries, recurringSupps, recurringGym, recurringMeals },
          currentDate,
          scheduledOn,
        ).filter(
          ({ item, done, failed }) =>
            !done && !failed && !item.movedAway && item.time,
        );
        if (allPendingItems.length === 0) return null;

        // Only show the nearest-scheduled item(s) — once marked done/skipped, the next one surfaces automatically
        const nearestTime = allPendingItems[0].item.time;
        const upcomingItems = allPendingItems.filter(
          ({ item }) => item.time === nearestTime,
        );
        return (
          <div id="upcoming-card" style={styles.card}>
            <div style={styles.cardTitle}>🔔 Upcoming</div>
            {upcomingItems.map(({ item, type, key, scheduledDate, rowId }) => {
              const kind = planKinds[type];
              const typeIcon = kind.icon;
              const failedKey = key;
              const {
                confirmingId,
                setConfirmingId,
                confirmTimeVal,
                setConfirmTimeVal,
                confirmDateVal,
                setConfirmDateVal,
                onConfirmDone,
              } = kind;
              const isConfirming = confirmingId === rowId;
              const [h, m] = item.time.split(":").map(Number);
              const scheduledMin = h * 60 + m;
              const diffMin = scheduledMin - nowTotalMin;
              let urgencyColor, urgencyBg;
              if (diffMin > 60) {
                urgencyColor = "#999";
                urgencyBg = "#f5f5f5";
              } else if (diffMin > 0) {
                urgencyColor = "#27ae60";
                urgencyBg = "#eafaf1";
              } else if (diffMin > -60) {
                urgencyColor = "#856404";
                urgencyBg = "#fff3cd";
              } else {
                urgencyColor = "#c0392b";
                urgencyBg = "#fdecea";
              }
              if (isConfirming) {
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
                      viewedDate={currentDate}
                      onMove={async (time, date) => {
                        if (
                          !(await moveRecurring(
                            failedKey,
                            time,
                            date,
                            scheduledDate,
                          ))
                        )
                          return;
                        setConfirmingId(null);
                        setConfirmNotes("");
                      }}
                    >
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
                        value={confirmDateVal}
                        max={getTodayDateKey()}
                        onChange={(e) => setConfirmDateVal(e.target.value)}
                        style={styles.editInput}
                      />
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
                        value={confirmTimeVal}
                        onChange={(e) => setConfirmTimeVal(e.target.value)}
                        style={styles.editInput}
                      />
                      <label
                        style={{
                          fontSize: "13px",
                          color: "#666",
                        }}
                      >
                        Notes (optional)
                      </label>
                      <textarea
                        placeholder="e.g., dosage, duration..."
                        value={confirmNotes}
                        onChange={(e) => setConfirmNotes(e.target.value)}
                        style={{
                          ...styles.editInput,
                          minHeight: "60px",
                        }}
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
                          onClick={async () => {
                            if (
                              !(await onConfirmDone(
                                item,
                                confirmTimeVal,
                                confirmNotes,
                                confirmDateVal || currentDate,
                                scheduledDate,
                              ))
                            )
                              return false;
                            setConfirmingId(null);
                            setConfirmNotes("");
                          }}
                          style={styles.saveButton}
                        >
                          Confirm
                        </button>
                        <button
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
                            if (
                              !(await markRecurringFailed(
                                failedKey,
                                scheduledDate,
                              ))
                            )
                              return false;
                            setConfirmingId(null);
                            setConfirmNotes("");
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
              return (
                <div
                  key={rowId}
                  onClick={() => {
                    setConfirmingId(rowId);
                    setConfirmTimeVal(getCurrentTimeHHMM());
                    setConfirmDateVal(currentDate);
                  }}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "0.75rem",
                    padding: "1rem 1.25rem",
                    backgroundColor: urgencyBg,
                    border: `2px solid ${urgencyColor}`,
                    borderRadius: "8px",
                    marginBottom: "0.75rem",
                    cursor: "pointer",
                  }}
                >
                  <div
                    style={{
                      fontSize: "18px",
                    }}
                  >
                    {typeIcon}
                  </div>
                  <div
                    style={{
                      flex: 1,
                      minWidth: 0,
                    }}
                  >
                    <div
                      style={{
                        fontWeight: "600",
                        fontSize: "17px",
                        color: "#333",
                      }}
                    >
                      {item.name}
                    </div>
                    {item.moved && (
                      <div
                        style={{
                          fontSize: "13px",
                          color: "#888",
                          marginTop: "2px",
                        }}
                      >
                        {movedNote(item, formatTime12h)}
                      </div>
                    )}
                  </div>
                  <div
                    style={{
                      fontSize: "14px",
                      color: urgencyColor,
                      fontWeight: "600",
                    }}
                  >
                    {diffMin <= -60
                      ? `Overdue · ${formatTime12h(item.time)}`
                      : diffMin <= 0
                        ? `Due now · ${formatTime12h(item.time)}`
                        : formatTime12h(item.time)}
                  </div>
                </div>
              );
            })}
          </div>
        );
      })()}

      {renderAddEntryCard()}
      <Timeline model={model} />
      {weightDone && weightCard}
      {(() => {
        const planItems = [
          ...Object.values(recurringSupps)
            .filter(isSuppScheduledToday)
            .map((s) => ({
              item: s,
              type: "supplement",
            })),
          ...Object.values(recurringGym)
            .filter(isSuppScheduledToday)
            .map((g) => ({
              item: g,
              type: "gym",
            })),
          ...Object.values(recurringMeals)
            .filter(isSuppScheduledToday)
            .map((m) => ({ item: m, type: "meal" })),
        ];
        if (planItems.length === 0) return null;
        let doneCount = 0;
        let failedCount = 0;
        planItems.forEach(({ item, type }) => {
          const kind = planKinds[type];
          if (kind.isDone(item)) {
            doneCount++;
            return;
          }
          if (isRecurringFailed(`${kind.prefix}${item.id}`)) failedCount++;
        });
        const total = planItems.length;
        const pendingCount = total - doneCount - failedCount;
        const percent = Math.round((doneCount / total) * 100);
        const percentColor =
          percent === 100 ? "#27ae60" : percent >= 50 ? "#f39c12" : "#e74c3c";
        return (
          <div
            onClick={() => setActiveTab("plan")}
            style={{
              ...styles.card,
              cursor: "pointer",
            }}
          >
            <div style={styles.cardTitle}>🎯 Today's Plan Completion</div>
            <div
              style={{
                textAlign: "center",
                fontSize: "36px",
                fontWeight: "700",
                color: percentColor,
              }}
            >
              {percent}%
            </div>
            <div
              style={{
                textAlign: "center",
                fontSize: "13px",
                color: "#666",
                marginTop: "0.2rem",
                marginBottom: "0.75rem",
              }}
            >
              {doneCount} done · {failedCount} skipped · {pendingCount} pending
            </div>
            <div
              style={{
                display: "flex",
                width: "100%",
                height: "10px",
                borderRadius: "999px",
                overflow: "hidden",
                backgroundColor: "#f0f0f0",
              }}
            >
              {doneCount > 0 && (
                <div
                  style={{
                    width: `${(doneCount / total) * 100}%`,
                    backgroundColor: "#27ae60",
                  }}
                />
              )}
              {failedCount > 0 && (
                <div
                  style={{
                    width: `${(failedCount / total) * 100}%`,
                    backgroundColor: "#e74c3c",
                  }}
                />
              )}
              {pendingCount > 0 && (
                <div
                  style={{
                    width: `${(pendingCount / total) * 100}%`,
                    backgroundColor: "#ccc",
                  }}
                />
              )}
            </div>
          </div>
        );
      })()}
    </div>
  );
}
