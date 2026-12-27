import { useState } from "react";
import { localDate } from "../../shared/model";

const planKinds = (model) => ({
  supplement: { prefix: "recurring-", isDone: model.isRecurringDone },
  gym: { prefix: "recurring-gym-", isDone: model.isRecurringGymDone },
  meal: { prefix: "recurring-meal-", isDone: model.isRecurringMealDone },
});

/**
 * How much of the day's plan is done, skipped or still pending: at the top
 * of the Plan screen, open by default and foldable to a one-line summary.
 */
export default function PlanCompletion({ model }) {
  const {
    styles,
    recurringSupps,
    recurringGym,
    recurringMeals,
    isSuppScheduledToday,
    isRecurringFailed,
    currentDate,
    appSettings,
  } = model;
  const [open, setOpen] = useState(true);
  const kinds = planKinds(model);
  const title =
    currentDate === localDate(Date.now(), appSettings.timezone)
      ? "🎯 Today's Plan Completion"
      : "🎯 Plan Completion";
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
    const kind = kinds[type];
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
  const summary = `${percent}% · ${doneCount} done · ${failedCount} skipped · ${pendingCount} pending`;
  return (
    <div id="plan-completion-card" style={styles.card}>
      <div
        onClick={() => setOpen((v) => !v)}
        style={{
          ...styles.cardTitle,
          cursor: "pointer",
          ...(open ? {} : { marginBottom: "0.5rem" }),
        }}
      >
        <span>{title}</span>
        <span style={{ fontSize: "14px", color: "#666" }}>
          {open ? "▲" : "▼"}
        </span>
      </div>
      {!open && (
        <div
          onClick={() => setOpen(true)}
          style={{ fontSize: "16px", color: "#333", cursor: "pointer" }}
        >
          {summary}
        </div>
      )}
      {open && (
        <div>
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
      )}
    </div>
  );
}
