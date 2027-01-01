import { useEffect, useState } from "react";
import { localDate, scheduledOn } from "../../shared/model";
import { actualCompletionTime, planForDay } from "../../shared/checklist";
import MoveTime, { movedNote } from "./MoveTime";
import PlanCompletion from "./PlanCompletion";
import MedicalVisits from "./MedicalVisits";
import { OwnRecurring } from "./Recurring";
export default function Plan({ model }) {
  // "Skip all remaining": asked first, then undoable.
  const [confirmSkipAll, setConfirmSkipAll] = useState(false);
  const [skippedAll, setSkippedAll] = useState([]);
  const {
    styles,
    todayData,
    recurringSupps,
    isSuppScheduledToday,
    recurringGym,
    recurringMeals,
    entries,
    currentDate,
    appSettings,
    parseLocalDate,
    isRecurringDone,
    isRecurringGymDone,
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
    getTodayDateKey,
    confirmingUncheckSuppId,
    confirmingUncheckGymId,
    setConfirmingUncheckSuppId,
    setConfirmingUncheckGymId,
    confirmRecurringDone,
    confirmRecurringGymDone,
    uncheckRecurring,
    uncheckRecurringGym,
    confirmNotes,
    setConfirmNotes,
    markRecurringFailed,
    clearRecurringFailed,
    setManyFailed,
    moveRecurring,
    isRecurringMealDone,
    confirmRecurringMealDone,
    uncheckRecurringMeal,
    confirmingMealId,
    setConfirmingMealId,
    confirmMealTime,
    setConfirmMealTime,
    confirmMealDate,
    setConfirmMealDate,
    confirmingUncheckMealId,
    setConfirmingUncheckMealId,
    getCurrentTimeHHMM,
    formatTime12h,
  } = model;
  // "Edit plan ›" opens the Recurring card at the bottom of this tab.
  const [recurringOpen, setRecurringOpen] = useState(false);
  const [recurringTab, setRecurringTab] = useState("pills");
  const openPlanSettings = () => {
    setRecurringOpen(true);
    requestAnimationFrame(() =>
      document
        .getElementById("recurring-card")
        ?.scrollIntoView({ block: "start" }),
    );
  };
  // A new day starts without the confirm or the Undo.
  useEffect(() => {
    setConfirmSkipAll(false);
    setSkippedAll([]);
  }, [currentDate]);
  // Each kind of planned item: how it shows, and its own confirm state.
  const kinds = {
    supplement: {
      icon: "💊",
      prefix: "recurring-",
      category: "supplements",
      isDone: isRecurringDone,
      confirmingId: confirmingSuppId,
      setConfirmingId: setConfirmingSuppId,
      confirmTimeVal: confirmTime,
      setConfirmTimeVal: setConfirmTime,
      confirmDateVal: confirmDate,
      setConfirmDateVal: setConfirmDate,
      confirmingUncheckId: confirmingUncheckSuppId,
      setConfirmingUncheckId: setConfirmingUncheckSuppId,
      onConfirmDone: confirmRecurringDone,
      onUncheck: uncheckRecurring,
    },
    gym: {
      icon: "🤸",
      prefix: "recurring-gym-",
      category: "gym",
      isDone: isRecurringGymDone,
      confirmingId: confirmingGymId,
      setConfirmingId: setConfirmingGymId,
      confirmTimeVal: confirmGymTime,
      setConfirmTimeVal: setConfirmGymTime,
      confirmDateVal: confirmGymDate,
      setConfirmDateVal: setConfirmGymDate,
      confirmingUncheckId: confirmingUncheckGymId,
      setConfirmingUncheckId: setConfirmingUncheckGymId,
      onConfirmDone: confirmRecurringGymDone,
      onUncheck: uncheckRecurringGym,
    },
    meal: {
      icon: "🍽️",
      prefix: "recurring-meal-",
      category: "food",
      isDone: isRecurringMealDone,
      confirmingId: confirmingMealId,
      setConfirmingId: setConfirmingMealId,
      confirmTimeVal: confirmMealTime,
      setConfirmTimeVal: setConfirmMealTime,
      confirmDateVal: confirmMealDate,
      setConfirmDateVal: setConfirmMealDate,
      confirmingUncheckId: confirmingUncheckMealId,
      setConfirmingUncheckId: setConfirmingUncheckMealId,
      onConfirmDone: confirmRecurringMealDone,
      onUncheck: uncheckRecurringMeal,
    },
  };
  return (
    <div style={styles.content}>
      <PlanCompletion model={model} />
      <MedicalVisits model={model} />
      {(() => {
        const planItems = planForDay(
          { entries, recurringSupps, recurringGym, recurringMeals },
          currentDate,
          scheduledOn,
        );
        const isToday =
          currentDate === localDate(Date.now(), appSettings.timezone);
        const title = isToday
          ? "🎯 Plan for Today"
          : `🎯 Plan for ${parseLocalDate(currentDate).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
        // Skip all remaining: everything still open (not done, skipped or
        // moved to another day), each on the day it belongs to.
        const open = planItems
          .filter(
            ({ done, failed, item }) => !done && !failed && !item.movedAway,
          )
          .map(({ key, scheduledDate }) => ({
            key,
            day: scheduledDate || currentDate,
          }));
        const linkStyle = {
          border: 0,
          padding: 0,
          background: "transparent",
          color: "#6b46c1",
          fontSize: "15px",
          fontWeight: 700,
          cursor: "pointer",
        };
        const itemsWord = (n) => `${n} ${n === 1 ? "item" : "items"}`;
        const showConfirm = confirmSkipAll && open.length > 0;
        return (
          <div style={styles.card}>
            <div style={styles.cardTitle}>{title}</div>
            {/* Skip all / Undo on the left; a way to the plan's settings on
                the right, like "See plan ›" on Home leads here. */}
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "baseline",
                flexWrap: "wrap",
                gap: "0.5rem 1rem",
                marginBottom: "1rem",
              }}
            >
              {showConfirm ? (
                <span />
              ) : skippedAll.length > 0 ? (
                <div style={{ fontSize: "15px" }}>
                  Skipped {itemsWord(skippedAll.length)} ·{" "}
                  <button
                    type="button"
                    onClick={async () => {
                      if (!(await setManyFailed(skippedAll, false))) return;
                      setSkippedAll([]);
                    }}
                    style={linkStyle}
                  >
                    Undo
                  </button>
                </div>
              ) : open.length >= 2 ? (
                <button
                  type="button"
                  onClick={() => setConfirmSkipAll(true)}
                  style={linkStyle}
                >
                  Skip all remaining
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={openPlanSettings}
                style={{ ...linkStyle, marginLeft: "auto" }}
              >
                Edit plan ›
              </button>
            </div>
            {showConfirm && (
              <div
                id="skip-all-confirm"
                style={{
                  marginBottom: "1rem",
                  padding: "0.75rem 1rem",
                  borderRadius: "8px",
                  background: "#fdecea",
                  border: "2px solid #e74c3c",
                }}
              >
                <div style={{ marginBottom: "0.6rem", fontWeight: 600 }}>
                  Skip the {itemsWord(open.length)} left{" "}
                  {isToday ? "today" : "that day"}?
                </div>
                <div style={{ display: "flex", gap: "0.5rem" }}>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!(await setManyFailed(open))) return;
                      setSkippedAll(open);
                      setConfirmSkipAll(false);
                    }}
                    style={styles.deleteButton}
                  >
                    Skip all
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmSkipAll(false)}
                    style={styles.cancelButton}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
            {planItems.length === 0 && (
              <div style={styles.emptyState}>
                No recurring activities scheduled for today.
              </div>
            )}
            <div>
              {planItems.map(
                ({ item, type, key, scheduledDate, rowId, done, failed }) => {
                  const kind = kinds[type];
                  const typeIcon = kind.icon;
                  const failedKey = key;
                  const {
                    confirmingId,
                    setConfirmingId,
                    confirmTimeVal,
                    setConfirmTimeVal,
                    confirmDateVal,
                    setConfirmDateVal,
                    confirmingUncheckId,
                    setConfirmingUncheckId,
                    onConfirmDone,
                    onUncheck,
                  } = kind;
                  const isConfirming = confirmingId === rowId;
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
                  if (confirmingUncheckId === rowId) {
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
                          This won't remove it from your Day Timeline log — you
                          can delete that entry separately if needed.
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
                              if (!(await onUncheck(item, scheduledDate)))
                                return false;
                              setConfirmingUncheckId(null);
                            }}
                            style={styles.deleteButton}
                          >
                            Yes, Unmark
                          </button>
                          <button
                            onClick={() => setConfirmingUncheckId(null)}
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
                        onClick={async () =>
                          await clearRecurringFailed(failedKey, scheduledDate)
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
                      onClick={() => {
                        if (done) {
                          setConfirmingUncheckId(rowId);
                        } else {
                          setConfirmingId(rowId);
                          setConfirmTimeVal(getCurrentTimeHHMM());
                          setConfirmDateVal(currentDate);
                        }
                      }}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "0.75rem",
                        padding: "1rem 1.25rem",
                        backgroundColor: done ? "#eafaf1" : "#fff",
                        border: `2px solid ${done ? "#27ae60" : "#e0e0e0"}`,
                        borderRadius: "8px",
                        marginBottom: "0.75rem",
                        cursor: "pointer",
                        // Moved to another day: still listed here, but greyed
                        // out — it's waiting on that day now.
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
                            color: done ? "#7a9e8c" : "#333",
                            textDecoration: done ? "line-through" : "none",
                          }}
                        >
                          {item.name}
                        </div>
                        {item.moved && !done && (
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
                          fontSize: "15px",
                          color: "#666",
                          fontWeight: "600",
                          flexShrink: 0,
                        }}
                      >
                        {formatTime12h(
                          (done &&
                            actualCompletionTime(
                              todayData,
                              item,
                              kind.category,
                            )) ||
                            item.time,
                        )}
                      </div>
                    </div>
                  );
                },
              )}
            </div>
          </div>
        );
      })()}
      <OwnRecurring
        model={model}
        open={recurringOpen}
        setOpen={setRecurringOpen}
        tab={recurringTab}
        setTab={setRecurringTab}
      />
    </div>
  );
}
