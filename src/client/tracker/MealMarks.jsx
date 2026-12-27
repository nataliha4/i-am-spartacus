import { useEffect, useState } from "react";

/**
 * Wraps the eating window's bar: a 🍎 above it for each meal (tap one to
 * see what and when), and a thin line under it for a meal's "until".
 */
export default function MealMarks({ marks, formatTime12h, children }) {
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
      <div style={{ position: "relative", height: "24px" }}>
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
                fontSize: "18px",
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
              bottom: "26px",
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
