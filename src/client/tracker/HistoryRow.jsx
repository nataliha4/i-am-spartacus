import { useState } from "react";

// History's List view can be compact (one line per entry, cut off) or full
// (every entry wrapped in full, handy for screenshots). The pick is a
// per-device convenience shared by one's own and a shared History.
const STORAGE_KEY = "spartacus.historyDensity";
const DENSITIES = ["compact", "full"];

function readDensity() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return DENSITIES.includes(stored) ? stored : "compact";
  } catch {
    return "compact";
  }
}

export function useHistoryDensity() {
  const [density, setDensity] = useState(readDensity);
  const choose = (next) => {
    setDensity(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Not remembered on this device; the list still switches.
    }
  };
  return [density, choose];
}

export function DensitySwitch({ value, onChange }) {
  return (
    <div
      role="group"
      aria-label="How much of each entry to show"
      style={{
        display: "flex",
        gap: "4px",
        background: "#ececec",
        borderRadius: "10px",
        padding: "3px",
      }}
    >
      {[
        { value: "compact", label: "Compact" },
        { value: "full", label: "Full" },
      ].map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          style={{
            border: 0,
            padding: "0.4rem 0.8rem",
            borderRadius: "8px",
            background: value === option.value ? "#333" : "transparent",
            color: value === option.value ? "#fff" : "#333",
            fontSize: "13px",
            fontWeight: "700",
            cursor: "pointer",
          }}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/**
 * One History list entry. Tapping it opens it: the whole text wraps (if the
 * list is compact) and, when the entry can be edited, a ✏️ Edit link shows.
 */
export default function HistoryRow({
  item,
  time,
  full,
  open,
  onToggle,
  onEdit,
}) {
  const wrap = full || open;
  const clip = wrap
    ? { whiteSpace: "pre-line", overflowWrap: "anywhere" }
    : { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" };
  return (
    <div
      onClick={onToggle}
      aria-expanded={open}
      style={{
        display: "flex",
        alignItems: wrap ? "flex-start" : "center",
        gap: "0.6rem",
        padding: "0.6rem 0",
        borderBottom: "1px solid #eee",
        cursor: "pointer",
        backgroundColor: open ? "#fafafa" : undefined,
      }}
    >
      <div style={{ fontSize: "16px", minWidth: "22px" }}>{item.icon}</div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            fontSize: "15px",
            fontWeight: "600",
            color: "#333",
            ...clip,
          }}
        >
          {item.label}
        </div>
        {item.detail && (
          <div style={{ fontSize: "12px", color: "#999", ...clip }}>
            {item.detail}
          </div>
        )}
        {open && onEdit && (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onEdit();
            }}
            style={{
              marginTop: "0.4rem",
              border: 0,
              background: "none",
              padding: "0.2rem 0",
              color: "#555",
              fontSize: "13px",
              fontWeight: "700",
              cursor: "pointer",
            }}
          >
            ✏️ Edit
          </button>
        )}
      </div>
      <div
        style={{
          fontSize: "13px",
          color: "#666",
          fontWeight: "600",
          whiteSpace: "nowrap",
          flexShrink: 0,
        }}
      >
        {time}
      </div>
    </div>
  );
}
