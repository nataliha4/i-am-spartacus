import { latestByTime } from "../../shared/selectors";
import { formatWeight, toKg, weightInputValue } from "../../shared/units";

/**
 * Whether today's weigh-in is finished (logged or skipped). Before that the
 * Weight card sits at the top of the Dashboard as a reminder; after, it
 * moves to Stats, above the Weight Trend chart.
 */
export function isWeightDone({ todayData, isWeightFailed }) {
  const hasWeightToday = !!(todayData.weight && todayData.weight.length > 0);
  return hasWeightToday || isWeightFailed();
}

/** Today's weight, target and delta, with logging and skipping. */
export default function WeightCard({ model }) {
  const {
    styles,
    getTodayDateKey,
    appSettings,
    todayData,
    showWeightEntryForm,
    setShowWeightEntryForm,
    formData,
    setFormData,
    addEntry,
    getCurrentTimeHHMM,
    getMostRecentWeight,
    parseLocalDate,
    isWeightFailed,
    markWeightFailed,
    clearWeightFailed,
    currentDate,
    isViewingToday,
    setCurrentDate,
  } = model;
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
  return weightCard || null;
}
