import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "../api";
import { historyItems } from "../../shared/selectors";
import {
  addOperations,
  planOptions,
  refreshItem,
  reviewItems,
  shrinkImage,
} from "./screenshotReview";

const tileStyle = {
  display: "flex",
  alignItems: "center",
  gap: "0.85rem",
  width: "100%",
  boxSizing: "border-box",
  padding: "0.85rem 1rem",
  marginBottom: "0.75rem",
  borderRadius: "12px",
  border: "2px solid #6c47c0",
  background: "#f3effb",
  color: "#3d2a70",
  textAlign: "left",
  cursor: "pointer",
  fontFamily: "inherit",
};

/**
 * "From a screenshot" on someone's shared Timeline: pick or paste a picture,
 * have it read, then review the readings before any of them is saved.
 */
export default function ScreenshotImport({
  owner,
  state,
  rows = [],
  styles,
  viewedDate,
  today,
  weightUnit,
  formatTime12h,
  parseLocalDate,
  renderEditor,
  onActiveChange,
  onSaved,
}) {
  // idle → reading → review; an error shows on whichever step it happened.
  const [phase, setPhase] = useState("idle");
  const [preview, setPreview] = useState("");
  const [items, setItems] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const input = useRef(null);

  useEffect(() => {
    onActiveChange(phase !== "idle");
  }, [phase, onActiveChange]);

  const reset = () => {
    setPhase("idle");
    setPreview("");
    setItems([]);
    setEditingId(null);
    setError("");
    if (input.current) input.current.value = "";
  };

  async function read(file) {
    if (!file || !file.type.startsWith("image/")) {
      setError("That isn't a picture. Pick a screenshot instead.");
      return;
    }
    setError("");
    setPhase("reading");
    try {
      const shrunk = await shrinkImage(file);
      setPreview(shrunk.preview);
      const { readings } = await api(
        `/shared/${owner.userId}/screenshot`,
        {
          image: shrunk.image,
          mediaType: shrunk.mediaType,
          today,
          viewedDate,
        },
        crypto.randomUUID(),
      );
      setItems(reviewItems(readings, state, viewedDate));
      setPhase("review");
    } catch (caught) {
      setPhase("idle");
      setPreview("");
      setError(
        caught instanceof ApiError && caught.status !== 0
          ? caught.message
          : "Couldn't read that screenshot. Check your connection and try again.",
      );
    }
  }

  // Pasting a screenshot anywhere outside a text field reads it too.
  useEffect(() => {
    if (phase !== "idle") return;
    const onPaste = (event) => {
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
      )
        return;
      const file = [...(event.clipboardData?.files || [])].find((f) =>
        f.type.startsWith("image/"),
      );
      if (file) {
        event.preventDefault();
        void read(file);
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  });

  const update = (id, change) =>
    setItems((current) =>
      current.map((item) => (item.id === id ? change(item) : item)),
    );

  async function add() {
    const operations = addOperations(items, undefined, rows);
    if (operations.length === 0) return;
    setBusy(true);
    setError("");
    try {
      await api(
        `/shared/${owner.userId}/commit`,
        { operations },
        crypto.randomUUID(),
      );
      const count = items.filter((item) => item.checked).length;
      reset();
      await onSaved(count);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Unable to save");
    } finally {
      setBusy(false);
    }
  }

  const dayLabel = (date) =>
    parseLocalDate(date).toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
    });

  if (phase === "idle")
    return (
      <>
        <label style={tileStyle}>
          <input
            ref={input}
            type="file"
            accept="image/*"
            aria-label="Pick a screenshot"
            style={{ position: "absolute", width: 1, height: 1, opacity: 0 }}
            onChange={(event) => void read(event.target.files?.[0])}
          />
          <span aria-hidden="true" style={{ fontSize: "28px", lineHeight: 1 }}>
            📷
          </span>
          <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <span style={{ fontSize: "16px", fontWeight: 700 }}>
              From a screenshot
            </span>
            <span style={{ fontSize: "13px", color: "#5a4a86" }}>
              Pick or paste one. You check every reading before it's added.
            </span>
          </span>
        </label>
        {error && (
          <div role="alert" style={{ marginBottom: "0.75rem" }}>
            {error}
          </div>
        )}
      </>
    );

  if (phase === "reading")
    return (
      <div
        role="status"
        style={{
          display: "flex",
          alignItems: "center",
          gap: "0.75rem",
          padding: "0.85rem 1rem",
          borderRadius: "12px",
          border: "2px solid #e0e0e0",
          background: "#fff",
        }}
      >
        {preview && (
          <img
            src={preview}
            alt="The screenshot being read"
            style={{
              width: 56,
              height: 56,
              objectFit: "cover",
              borderRadius: 8,
            }}
          />
        )}
        <span style={{ fontSize: "15px", fontWeight: 600 }}>
          Reading the screenshot…
        </span>
      </div>
    );

  const checkedCount = items.filter((item) => item.checked).length;
  return (
    <div id="screenshot-review">
      <div
        style={{
          display: "flex",
          gap: "0.75rem",
          alignItems: "flex-start",
          marginBottom: "0.75rem",
        }}
      >
        {preview && (
          <img
            src={preview}
            alt="The screenshot that was read"
            style={{
              width: 96,
              maxHeight: 140,
              objectFit: "cover",
              objectPosition: "top",
              borderRadius: 10,
              border: "1px solid #d5dde5",
              flexShrink: 0,
            }}
          />
        )}
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span style={{ fontSize: "16px", fontWeight: 700 }}>
            {items.length === 0
              ? "No readings found"
              : `Found ${items.length} reading${items.length === 1 ? "" : "s"}`}
          </span>
          <span style={{ fontSize: "13px", color: "#555", lineHeight: 1.45 }}>
            {items.length === 0
              ? "Nothing in this screenshot looked like a reading. You can add entries by hand below."
              : "Check them before they're added. Untick anything you don't want, or tap Edit to fix it."}
          </span>
        </div>
      </div>

      {items.map((item) => {
        const shown = historyItems(
          { [item.category]: [{ ...item.data, id: item.id }] },
          [],
          weightUnit,
        )[0];
        const options = planOptions(state, item.category, item.data, item.date);
        const plan = options.find((option) => option.key === item.planKey);
        const notes = [];
        if (item.duplicate)
          notes.push({
            kind: "warn",
            text: "Already logged on that day, so it's unticked.",
          });
        if (!item.dateFromScreenshot)
          notes.push({
            kind: "info",
            text: `No date in the screenshot: set to ${dayLabel(item.date)}, the day you're viewing.`,
          });
        if (item.timeFrom === "message_sent" && item.data.time)
          notes.push({
            kind: "info",
            text: "Time is when the message was sent.",
          });
        if (item.timeFrom === "none" && !item.data.time)
          notes.push({ kind: "info", text: "No time in the screenshot." });
        if (plan && item.checked)
          notes.push({
            kind: "plan",
            text: `✔ Also ticks off “${plan.name}”${plan.time ? ` (${formatTime12h(plan.time)})` : ""} on the Plan.`,
          });
        if (editingId === item.id)
          return (
            <div key={item.id} style={{ marginBottom: "0.75rem" }}>
              {renderEditor(
                item,
                (data, date) => {
                  update(item.id, (current) =>
                    refreshItem({ ...current, data, date }, state),
                  );
                  setEditingId(null);
                },
                () => setEditingId(null),
              )}
              {options.length > 0 && (
                <label
                  style={{
                    display: "block",
                    fontSize: "13px",
                    fontWeight: 600,
                    color: "#444",
                    marginTop: "-0.25rem",
                  }}
                >
                  Tick off on the Plan
                  <select
                    value={item.planKey ?? ""}
                    onChange={(event) =>
                      update(item.id, (current) => ({
                        ...current,
                        planKey: event.target.value || null,
                      }))
                    }
                    style={{ ...styles.editInput, marginTop: "0.25rem" }}
                  >
                    {options.map((option) => (
                      <option key={option.key} value={option.key}>
                        {option.name}
                        {option.time ? ` (${formatTime12h(option.time)})` : ""}
                      </option>
                    ))}
                    <option value="">Don't tick anything</option>
                  </select>
                </label>
              )}
            </div>
          );
        return (
          <div
            key={item.id}
            data-testid="screenshot-reading"
            style={{
              display: "flex",
              gap: "0.65rem",
              alignItems: "flex-start",
              padding: "0.75rem",
              marginBottom: "0.6rem",
              borderRadius: "10px",
              background: item.duplicate ? "#fffaf0" : "#fff",
              border: `2px solid ${item.duplicate ? "#f0c36d" : item.checked ? "#cfe9d9" : "#e0e0e0"}`,
            }}
          >
            <input
              type="checkbox"
              checked={item.checked}
              aria-label={`Add ${shown?.label ?? item.category}`}
              onChange={(event) =>
                update(item.id, (current) => ({
                  ...current,
                  checked: event.target.checked,
                }))
              }
              style={{
                width: 22,
                height: 22,
                margin: "2px 0 0",
                accentColor: "#27ae60",
                flexShrink: 0,
              }}
            />
            <div
              style={{
                flex: 1,
                minWidth: 0,
                display: "flex",
                flexDirection: "column",
                gap: 3,
              }}
            >
              <span
                style={{ fontSize: "15px", fontWeight: 700, color: "#333" }}
              >
                {shown?.icon} {shown?.label}
              </span>
              <span style={{ fontSize: "13px", color: "#666" }}>
                {dayLabel(item.date)}
                {item.data.time ? ` · ${formatTime12h(item.data.time)}` : ""}
              </span>
              {notes.map((note) => (
                <span
                  key={note.text}
                  style={{
                    fontSize: "12px",
                    fontWeight: 600,
                    color:
                      note.kind === "warn"
                        ? "#7a5a00"
                        : note.kind === "plan"
                          ? "#1e7e4f"
                          : "#3d5a80",
                  }}
                >
                  {note.text}
                </span>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setEditingId(item.id)}
              style={{
                border: 0,
                background: "none",
                padding: "4px 2px",
                fontFamily: "inherit",
                fontSize: "13px",
                fontWeight: 700,
                color: "#555",
                cursor: "pointer",
                flexShrink: 0,
              }}
            >
              ✏️ Edit
            </button>
          </div>
        );
      })}

      {error && (
        <div role="alert" style={{ marginBottom: "0.75rem" }}>
          {error}
        </div>
      )}
      <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
        {items.length > 0 && (
          <button
            type="button"
            disabled={busy || checkedCount === 0 || editingId !== null}
            onClick={() => void add()}
            style={styles.saveButton}
          >
            {checkedCount === 0
              ? "Nothing ticked"
              : `Add ${checkedCount} ${checkedCount === 1 ? "entry" : "entries"}`}
          </button>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={reset}
          style={styles.cancelButton}
        >
          {items.length > 0 ? "Cancel" : "Back"}
        </button>
      </div>
      <p style={{ fontSize: "12px", color: "#666", lineHeight: 1.45 }}>
        The screenshot is read by Claude (Anthropic) and isn't kept by
        Spartacus. Only the readings you add are saved.
      </p>
    </div>
  );
}
