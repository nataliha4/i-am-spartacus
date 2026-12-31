import { planForDay } from "../../shared/checklist";
import { localDate, scheduledOn } from "../../shared/model";
import MoveTime, { movedNote } from "./MoveTime";
import { useEffect, useState } from "react";
import Timeline from "./Timeline";
import MealMarks, { LastEatingWindow } from "./MealMarks";
import { mealMarks } from "./mealMarkPositions";
import { hoursMinutes, lastMealEnd } from "./lastMeal";
import WeightCard, { isWeightDone } from "./WeightCard";
import { UpcomingVisitRows } from "./MedicalVisits";
import { upcomingVisits } from "./visitDates";
import { LastReadingCard, homeCardPlaces } from "./HomeCards";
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
    medicalVisits,
    setOpenVisitId,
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
    deleteActiveFast,
    restartActiveFast,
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
  // Stop Fast before the goal first asks: start over from now, or stop.
  const [stopAsk, setStopAsk] = useState(false);
  useEffect(() => {
    if (!activeFast) setStopAsk(false);
  }, [activeFast]);
  const [eatDetailsOpen, setEatDetailsOpen] = useState(false);
  // Upcoming folds to one line while today's next item is more than an
  // hour away; a tap opens it.
  const [upcomingOpen, setUpcomingOpen] = useState(false);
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
  // Before today's weigh-in the Weight card sits at the top as a reminder;
  // once it's logged or skipped, the card moves to Stats.
  const weightDone = isWeightDone(model);
  // Which cards Home shows, and in what order (Settings › Home cards).
  const places = homeCardPlaces(appSettings);
  // A fast is started, stopped and corrected only on one's own Home.
  const fastActions = !model.shared;
  return (
    <div
      style={{ ...styles.content, display: "flex", flexDirection: "column" }}
    >
      {places.fasting !== null && (
        <div
          id="fasting-card"
          style={{ ...styles.card, order: places.fasting }}
        >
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
                {!fastActions
                  ? null
                  : activeFast
                    ? !editingActiveFastStart &&
                      !stopAsk && (
                        <button
                          onClick={() => {
                            if (
                              getFastTargetEnd(
                                activeFast.startTimestampMs,
                                activeFast.timezone,
                              ).goalMet
                            )
                              void stopFast();
                            else setStopAsk(true);
                          }}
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
          {activeFast && stopAsk && (
            <div
              role="group"
              aria-label="Stop the fast early?"
              data-testid="stop-fast-ask"
              style={{
                background: "#fff",
                border: "2px solid #3498db",
                borderRadius: "10px",
                padding: "0.75rem 0.9rem",
                margin: "0.25rem 0 0.75rem",
              }}
            >
              <div style={{ fontWeight: 700, fontSize: "16px" }}>
                Stop after only {getElapsedFastLabel()}?
              </div>
              <div
                style={{
                  display: "flex",
                  gap: "0.5rem",
                  flexWrap: "wrap",
                  marginTop: "0.6rem",
                  alignItems: "center",
                }}
              >
                <button
                  onClick={async () => {
                    if (await restartActiveFast()) setStopAsk(false);
                  }}
                  style={{
                    ...styles.saveButton,
                    backgroundColor: "#3498db",
                  }}
                >
                  🔄 Start over from now
                </button>
                <button
                  onClick={async () => {
                    if (await stopFast()) setStopAsk(false);
                  }}
                  style={styles.cancelButton}
                >
                  Stop the fast
                </button>
                <button
                  onClick={() => setStopAsk(false)}
                  style={{
                    border: 0,
                    background: "none",
                    padding: "0.4rem 0.25rem",
                    fontFamily: "inherit",
                    fontSize: "14px",
                    fontWeight: 700,
                    color: "#6c47c0",
                    cursor: "pointer",
                  }}
                >
                  Keep fasting
                </button>
              </div>
            </div>
          )}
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
                    <button
                      onClick={async () => {
                        if (await deleteActiveFast())
                          setEditingActiveFastStart(false);
                      }}
                      style={styles.deleteButton}
                    >
                      Delete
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

                          {fastActions && (
                            <div
                              style={{ textAlign: "center", marginTop: "1rem" }}
                            >
                              <button
                                onClick={() => {
                                  setTimelineEditingKey(null);
                                  setActiveFastDraft({ ...activeFast });
                                  setEditActiveFastTime(activeFast.startTime);
                                  setEditActiveFastDate(
                                    activeFast.startDateKey,
                                  );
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
                          )}
                          <LastEatingWindow
                            entries={entries}
                            fastStartMs={activeFast.startTimestampMs}
                            timezone={appSettings.timezone}
                            formatTime12h={formatTime12h}
                          />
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
                      // How long since the last meal ended (the same count as
                      // the Day Timeline's), kept fresh by the model's clock.
                      const nowMs = Date.now();
                      const lastMeal = lastMealEnd(entries, {
                        timezone: appSettings.timezone,
                        nowMs,
                      });
                      return (
                        <div>
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              gap: "0.5rem",
                              fontSize: "11px",
                              color: "#999",
                              marginBottom: "4px",
                            }}
                          >
                            <span>{formatTime12h(progress.startTime)}</span>
                            <span
                              data-testid="eating-since-last-meal"
                              title="Since your last meal"
                              style={{
                                background: "#e9f7ef",
                                color: "#1e7e4f",
                                borderRadius: "999px",
                                padding: "2px 9px",
                                fontSize: "12px",
                                fontWeight: 700,
                                whiteSpace: "nowrap",
                              }}
                            >
                              {lastMeal === null
                                ? "No meal yet"
                                : `${hoursMinutes(nowMs - lastMeal)} ago`}
                            </span>
                            <span>{formatTime12h(progress.endTime)} →</span>
                          </div>
                          <MealMarks
                            marks={mealMarks(entries, {
                              startMs: progress.startMs,
                              endMs: progress.endMs,
                              timezone: appSettings.timezone,
                              label: (entry) => String(entry.note || "Meal"),
                            })}
                            formatTime12h={formatTime12h}
                          >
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
                          </MealMarks>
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
                              {fastActions && (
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
                              )}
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

      {!weightDone && places.weight !== null && model.canEdit && (
        <div style={{ order: places.weight }}>
          <WeightCard model={model} />
        </div>
      )}
      {places.vitals !== null && (
        <LastReadingCard
          model={model}
          category="vitals"
          place={places.vitals}
        />
      )}
      {places.sleep !== null && (
        <LastReadingCard model={model} category="sleep" place={places.sleep} />
      )}

      {places.upcoming !== null && (
        <div style={{ order: places.upcoming }}>
          {(() => {
            const now = new Date();
            const nowTotalMin = now.getHours() * 60 + now.getMinutes();
            // Today's pending items, including ones moved here from another
            // day; items moved away to another day wait there instead.
            const dayPlan = planForDay(
              { entries, recurringSupps, recurringGym, recurringMeals },
              currentDate,
              scheduledOn,
            );
            const allPendingItems = dayPlan.filter(
              ({ item, done, failed }) =>
                !done && !failed && !item.movedAway && item.time,
            );
            const todayKey = localDate(Date.now(), appSettings.timezone);
            const viewingToday = currentDate === todayKey;
            // Booked medical visits in the next 7 days (and past ones still
            // open) show here too; tapping one opens it on the Plan screen.
            const soonVisits = viewingToday
              ? upcomingVisits(medicalVisits, todayKey)
              : [];
            const visitRows = soonVisits.length > 0 && (
              <UpcomingVisitRows
                visits={soonVisits}
                today={todayKey}
                formatTime12h={formatTime12h}
                onOpen={(id) => {
                  setOpenVisitId(id);
                  setActiveTab("plan");
                  window.scrollTo(0, 0);
                }}
              />
            );
            const divider = (
              <div
                style={{ borderTop: "1px solid #e0e0e0", margin: "0.85rem 0" }}
              />
            );
            // Nothing planned at all: no card (unless a visit is coming up).
            // Everything handled: one line, still with the way to the Plan.
            if (dayPlan.length === 0)
              return visitRows ? (
                <div
                  id="upcoming-card"
                  style={{ ...styles.card, padding: "1rem 1.5rem 0.4rem" }}
                >
                  {visitRows}
                </div>
              ) : null;
            const openPlan = () => {
              setActiveTab("plan");
              window.scrollTo(0, 0);
            };
            const planLink = (text) => (
              <button
                type="button"
                onClick={openPlan}
                style={{
                  border: 0,
                  padding: 0,
                  background: "transparent",
                  color: "#6b46c1",
                  fontSize: "15px",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                {text}
              </button>
            );
            if (allPendingItems.length === 0)
              return (
                <div
                  id="upcoming-card"
                  style={{ ...styles.card, padding: "1rem 1.5rem" }}
                >
                  <span style={{ fontSize: "15px", color: "#555" }}>
                    🔔 Nothing else planned{" "}
                    {viewingToday ? "today" : "that day"}
                    {" · "}
                  </span>
                  {planLink("See plan ›")}
                  {visitRows && (
                    <>
                      {divider}
                      {visitRows}
                    </>
                  )}
                </div>
              );

            // Only show the nearest-scheduled item(s) — once marked done/skipped, the next one surfaces automatically
            const nearestTime = allPendingItems[0].item.time;
            const upcomingItems = allPendingItems.filter(
              ({ item }) => item.time === nearestTime,
            );
            // Today, while the next item is more than an hour away, the card
            // folds to one line; within the hour (or overdue) it's open.
            const [nearestH, nearestM] = nearestTime.split(":").map(Number);
            const farAway =
              viewingToday && nearestH * 60 + nearestM - nowTotalMin > 60;
            const confirmingHere = upcomingItems.some(
              ({ type, rowId }) => planKinds[type].confirmingId === rowId,
            );
            if (farAway && !upcomingOpen && !confirmingHere)
              return (
                <div
                  id="upcoming-card"
                  style={{ ...styles.card, padding: "1rem 1.5rem" }}
                >
                  <div
                    role="button"
                    tabIndex={0}
                    aria-expanded={false}
                    onClick={() => setUpcomingOpen(true)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ")
                        setUpcomingOpen(true);
                    }}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "0.5rem",
                      cursor: "pointer",
                    }}
                  >
                    <span
                      style={{
                        flex: 1,
                        minWidth: 0,
                        display: "flex",
                        fontSize: "15px",
                        color: "#555",
                        whiteSpace: "nowrap",
                      }}
                    >
                      <span>
                        🔔 Next at {formatTime12h(nearestTime)} ·&nbsp;
                      </span>
                      {/* Only the name shortens, so "+N more" always shows. */}
                      <span
                        style={{
                          minWidth: 0,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        {upcomingItems[0].item.name}
                      </span>
                      {upcomingItems.length > 1 && (
                        <span>&nbsp;+{upcomingItems.length - 1} more</span>
                      )}
                    </span>
                    <span style={{ fontSize: "14px", color: "#666" }}>▼</span>
                  </div>
                  {visitRows && (
                    <>
                      {divider}
                      {visitRows}
                    </>
                  )}
                </div>
              );
            return (
              <div id="upcoming-card" style={styles.card}>
                <div
                  style={{
                    ...styles.cardTitle,
                    ...(farAway ? { cursor: "pointer" } : {}),
                  }}
                  onClick={farAway ? () => setUpcomingOpen(false) : undefined}
                >
                  <span>🔔 Upcoming</span>
                  {farAway && (
                    <span style={{ fontSize: "14px", color: "#666" }}>▲</span>
                  )}
                </div>
                {upcomingItems.map(
                  ({ item, type, key, scheduledDate, rowId }) => {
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
                              onChange={(e) =>
                                setConfirmDateVal(e.target.value)
                              }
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
                              onChange={(e) =>
                                setConfirmTimeVal(e.target.value)
                              }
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
                          // View-only on someone's Home: nothing to confirm.
                          if (!model.canEdit) return;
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
                  },
                )}
                {visitRows}
                <div style={{ marginTop: "0.75rem" }}>
                  {planLink(
                    viewingToday ? "See plan for today ›" : "See plan ›",
                  )}
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {places.today !== null && (
        <div style={{ order: places.today }}>
          <Timeline model={model} />
        </div>
      )}
    </div>
  );
}
