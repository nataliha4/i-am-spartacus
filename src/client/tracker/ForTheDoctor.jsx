import { latestWeighIn } from "../../shared/selectors";
import { formatWeight } from "../../shared/units";
import { formatHeight } from "./Height";
import { PillPhotosButton, usePillPhotoCounts } from "./KeptPhotos";

const PURPLE = "#6b46c1";

/** "today", "yesterday", "Dec 28", or "Dec 28, 2025" in another year. */
export function weighInWhen(date, today) {
  const day = (value) => {
    const [y, m, d] = value.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d));
  };
  const days = Math.round((day(today) - day(date)) / 86_400_000);
  if (days === 0) return "today";
  if (days === 1) return "yesterday";
  return day(date).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
    ...(date.slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" }),
  });
}

function Line({ label, sub, children }) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "flex-start",
        gap: "0.75rem",
        padding: "0.45rem 0",
        borderTop: "1px solid #eee",
        fontSize: "16px",
      }}
    >
      <span>
        {label}
        {sub && (
          <span style={{ color: "#888", fontSize: "13px" }}> · {sub}</span>
        )}
      </span>
      <span
        style={{ fontWeight: 700, textAlign: "right", whiteSpace: "nowrap" }}
      >
        {children}
      </span>
    </div>
  );
}

/**
 * What a doctor usually asks: height (from Settings), the latest weigh-in,
 * and the pills one takes, each with its photos a tap away.
 */
export default function ForTheDoctor({ model, today }) {
  const { appSettings, entries, recurringSupps } = model;
  const unit = appSettings.weightUnit || "kg";
  const [photoCounts] = usePillPhotoCounts();
  const weighIn = latestWeighIn(entries, today);
  const pills = Object.values(recurringSupps || {})
    .slice()
    .sort((a, b) => (a.time || "").localeCompare(b.time || ""));
  const muted = { color: "#888", fontWeight: 400, whiteSpace: "normal" };
  return (
    <div
      data-testid="for-the-doctor"
      style={{
        background: "#fff",
        border: `2px solid ${PURPLE}`,
        borderRadius: "12px",
        padding: "0.75rem 0.9rem",
        margin: "0.6rem 0",
      }}
    >
      <div
        style={{
          fontWeight: 700,
          color: "#3d2a70",
          marginBottom: "0.35rem",
        }}
      >
        🩺 For the doctor
      </div>
      <Line label="Height">
        {formatHeight(appSettings.heightCm, unit) || (
          <span style={muted}>Not set · add it in Settings</span>
        )}
      </Line>
      <Line
        label="Weight"
        sub={weighIn ? weighInWhen(weighIn.date, today) : undefined}
      >
        {weighIn ? (
          formatWeight(weighIn.kg, unit)
        ) : (
          <span style={muted}>No weigh-ins yet</span>
        )}
      </Line>
      <div style={{ borderTop: "1px solid #eee", padding: "0.45rem 0 0" }}>
        <div style={{ fontSize: "16px", marginBottom: "0.25rem" }}>
          Pills I take
        </div>
        {pills.length === 0 && (
          <div style={{ ...muted, fontSize: "15px" }}>No recurring pills</div>
        )}
        {pills.map((pill) => (
          <div
            key={pill.id}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "0.5rem",
              padding: "0.2rem 0",
              fontSize: "15px",
            }}
          >
            <span style={{ fontWeight: 600 }}>💊 {pill.name}</span>
            {photoCounts[pill.id] > 0 && (
              <PillPhotosButton scheduleId={pill.id} name={pill.name} />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
