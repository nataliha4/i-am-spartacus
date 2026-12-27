import { useEffect, useState } from "react";
import { localTime } from "../../shared/model";
import { mealMarks } from "./mealMarkPositions";

/**
 * Wraps the eating window's bar: a 🍎 above it for each meal (tap one to
 * see what and when), and a thin line under it for a meal's "until".
 */
export default function MealMarks({
  marks,
  formatTime12h,
  children,
  small = false,
}) {
  const [open, setOpen] = useState(null);
  useEffect(() => {
    if (open === null) return undefined;
    const close = () => setOpen(null);
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, [open]);
  if (marks.length === 0) return children;
  // Keep a mark's emoji (and its label) inside the card at either end.
  const place = (at) => Math.min(96, Math.max(3, at));
  const stretches = marks.flatMap((mark) =>
    mark.meals.filter((meal) => meal.untilAt !== null),
  );
  return (
    <div data-testid="meal-marks">
      <div style={{ position: "relative", height: small ? "18px" : "24px" }}>
        {marks.map((mark, index) => {
          const names = mark.meals
            .map((meal) => `${meal.text} · ${formatTime12h(meal.time)}`)
            .join("\n");
          return (
            <button
              key={index}
              type="button"
              aria-label={`Meal: ${names.replaceAll("\n", "; ")}`}
              onClick={(event) => {
                event.stopPropagation();
                setOpen(open === index ? null : index);
              }}
              style={{
                position: "absolute",
                left: `${place(mark.at)}%`,
                bottom: 0,
                transform: "translateX(-50%)",
                border: 0,
                padding: 0,
                background: "transparent",
                fontSize: small ? "13px" : "18px",
                lineHeight: 1,
                cursor: "pointer",
                WebkitTapHighlightColor: "transparent",
              }}
            >
              🍎
              {mark.meals.length > 1 && (
                <span
                  style={{
                    position: "absolute",
                    top: -4,
                    right: -8,
                    background: "#333",
                    color: "#fff",
                    borderRadius: "8px",
                    fontSize: "10px",
                    fontWeight: 700,
                    padding: "1px 4px",
                  }}
                >
                  {mark.meals.length}
                </span>
              )}
            </button>
          );
        })}
        {open !== null && marks[open] && (
          <div
            role="status"
            style={{
              position: "absolute",
              bottom: small ? "20px" : "26px",
              left: `${place(marks[open].at)}%`,
              transform: `translateX(-${place(marks[open].at)}%)`,
              maxWidth: "min(280px, 85vw)",
              width: "max-content",
              background: "#333",
              color: "#fff",
              fontSize: "12px",
              lineHeight: 1.4,
              padding: "6px 9px",
              borderRadius: "6px",
              whiteSpace: "pre-line",
              zIndex: 5,
            }}
          >
            {marks[open].meals
              .map((meal) => `${meal.text} · ${formatTime12h(meal.time)}`)
              .join("\n")}
          </div>
        )}
      </div>
      {children}
      {stretches.length > 0 && (
        <div style={{ position: "relative", height: "5px" }}>
          {stretches.map((meal, index) => (
            <div
              key={index}
              style={{
                position: "absolute",
                top: "2px",
                left: `${meal.at}%`,
                width: `${Math.max(1, meal.untilAt - meal.at)}%`,
                height: "3px",
                borderRadius: "2px",
                background: "#e74c3c",
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * While fasting, in the fasting card's details: the eating window that just
 * ended (from the previous fast's end to this fast's start), as a thin bar
 * with its meals as small apples.
 */
export function LastEatingWindow({
  entries,
  fastStartMs,
  timezone,
  formatTime12h,
}) {
  const fastStart = Number(fastStartMs);
  const previousEnd = Object.values(entries || {})
    .flatMap((day) => day?.fasting || [])
    .map((fast) => Number(fast.endTimestampMs))
    .filter((ms) => Number.isFinite(ms) && ms <= fastStart)
    .reduce((latest, ms) => Math.max(latest, ms), -Infinity);
  if (!Number.isFinite(previousEnd) || !Number.isFinite(fastStart)) return null;
  const marks = mealMarks(entries, {
    startMs: previousEnd,
    endMs: fastStart,
    timezone,
    nowMs: fastStart,
    label: (entry) => String(entry.note || "Meal"),
  });
  const meals = marks.reduce((count, mark) => count + mark.meals.length, 0);
  const time = (ms) => formatTime12h(localTime(ms, timezone));
  return (
    <div
      data-testid="last-eating-window"
      style={{
        marginTop: "1rem",
        paddingTop: "0.75rem",
        borderTop: "1px dashed #ddd",
      }}
    >
      <div style={{ fontSize: "12px", color: "#777", marginBottom: "2px" }}>
        Eating window {time(previousEnd)} – {time(fastStart)} ·{" "}
        {meals === 0
          ? "no meals logged"
          : `${meals} ${meals === 1 ? "meal" : "meals"}`}
      </div>
      <MealMarks marks={marks} formatTime12h={formatTime12h} small>
        <div
          style={{ height: "5px", borderRadius: "3px", background: "#a9dfbf" }}
        />
      </MealMarks>
    </div>
  );
}
