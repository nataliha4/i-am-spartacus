import { useEffect, useState } from "react";
import { api, ApiError } from "../api";
import { MAX_READER_NOTE } from "../../shared/limits";
import { keepCopies, keepPhotos } from "./EntryPhotos";
import { localTime } from "../../shared/model";
import { historyItems, timeRangeLabel } from "../../shared/selectors";
import {
  addOperations,
  MAX_IMAGE_TEXT,
  MAX_SCREENSHOTS,
  planOptions,
  planOwners,
  planSlotOf,
  refreshItem,
  reviewItems,
  takenPlanSlots,
  shrinkImage,
} from "./screenshotReview";

const tileStyle = {
  position: "relative",
  overflow: "hidden",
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

const addTile = {
  position: "relative",
  overflow: "hidden",
  width: 72,
  height: 96,
  borderRadius: 8,
  border: "2px dashed #b9a6e6",
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "center",
  color: "#5a4a86",
  fontSize: "12px",
  fontWeight: 600,
  textAlign: "center",
  cursor: "pointer",
};

// Pinned inside its button (which clips it): Safari otherwise lays a file
// input out at full size after the label's text, where it can cover and
// steal taps from whatever sits next to a small button.
const hiddenInput = {
  position: "absolute",
  top: 0,
  left: 0,
  width: 1,
  height: 1,
  opacity: 0,
};

/**
 * A hidden picture input. `camera` opens the camera straight away (one
 * shot); otherwise the gallery, where several can be picked. Android drops
 * the camera from its picker once several pictures may be picked, hence
 * two separate inputs where the camera makes sense.
 */
export function PictureInput({ label, camera = false, onFiles }) {
  return (
    <input
      type="file"
      accept="image/*"
      {...(camera ? { capture: "environment" } : { multiple: true })}
      aria-label={label}
      style={hiddenInput}
      onChange={(event) => {
        const files = [...(event.target.files || [])];
        event.target.value = "";
        onFiles(files);
      }}
    />
  );
}

export const sourceButton = {
  position: "relative",
  overflow: "hidden",
  flex: "1 1 0",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  gap: "0.4rem",
  padding: "0.6rem 0.5rem",
  borderRadius: "10px",
  border: "2px solid #6c47c0",
  background: "#fff",
  color: "#3d2a70",
  fontSize: "15px",
  fontWeight: 700,
  cursor: "pointer",
};

/**
 * "From a screenshot" on someone's shared Timeline: pick or paste a picture,
 * have it read, then review the readings before any of them is saved.
 */
export default function ScreenshotImport({
  owner,
  // "food": one's own account, reading only the food in a photo; otherwise
  // every kind of reading, for someone's shared Timeline.
  mode = "readings",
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
  const foodOnly = mode === "food";
  // "pictures": the one 📸 Photo or screenshot button in Add entry, on one's
  // own account (no owner) or on someone's who shares: a meal photo, an
  // app's screen, a message… every kind of entry.
  const pictures = mode === "pictures";
  const own = !owner;
  const camera = foodOnly || pictures;
  const word = foodOnly ? "photo" : pictures ? "picture" : "screenshot";
  const readPath = own ? "/screenshot" : `/shared/${owner.userId}/screenshot`;
  const commitPath = own ? "/commit" : `/shared/${owner.userId}/commit`;
  const statePath = own ? "/state" : `/shared/${owner.userId}/state`;
  // idle → picked → reading → review; an error shows on whichever step it
  // happened. Several screenshots (up to five) are read together, so parts of
  // one reading (say total, deep and REM sleep) become a single entry.
  const [phase, setPhase] = useState("idle");
  const [picked, setPicked] = useState([]);
  const [items, setItems] = useState([]);
  const owners = planOwners(items);
  const [editingId, setEditingId] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // A short note for the reader, such as "they're in Florida time".
  const [note, setNote] = useState("");

  useEffect(() => {
    onActiveChange(phase !== "idle");
  }, [phase, onActiveChange]);

  const reset = () => {
    setPhase("idle");
    setPicked([]);
    setItems([]);
    setEditingId(null);
    setError("");
    setNote("");
  };

  async function pick(fileList) {
    const files = [...(fileList || [])];
    if (files.length === 0) return;
    if (files.some((file) => !file.type.startsWith("image/"))) {
      setError(`That isn't a picture. Pick a ${word} instead.`);
      return;
    }
    const room = MAX_SCREENSHOTS - picked.length;
    if (files.length > room) {
      setError(`Up to ${MAX_SCREENSHOTS} ${word}s at a time.`);
      if (room <= 0) return;
    } else setError("");
    try {
      const added = await Promise.all(
        files.slice(0, room).map(async (file) => ({
          id: crypto.randomUUID(),
          file,
          ...(await shrinkImage(file)),
        })),
      );
      setPicked((current) => [...current, ...added]);
      setPhase("picked");
    } catch {
      setError("Couldn't open that picture. Try another one.");
    }
  }

  const remove = (id) => {
    const rest = picked.filter((shot) => shot.id !== id);
    setPicked(rest);
    if (rest.length === 0) setPhase("idle");
  };

  async function read() {
    setError("");
    setPhase("reading");
    try {
      // Several large screenshots together are shrunk further to fit.
      let shots = picked;
      const size = shots.reduce((total, shot) => total + shot.image.length, 0);
      if (size > MAX_IMAGE_TEXT)
        shots = await Promise.all(
          shots.map(async (shot) => ({
            ...shot,
            ...(await shrinkImage(shot.file, { maxSide: 1200, quality: 0.7 })),
          })),
        );
      const { readings } = await api(
        readPath,
        {
          images: shots.map(({ image, mediaType }) => ({ image, mediaType })),
          today,
          viewedDate,
          ...(note.trim() ? { note: note.trim() } : {}),
          ...(own && pictures ? { all: true } : {}),
        },
        crypto.randomUUID(),
      );
      // A meal photo rarely says when it was eaten: default to now.
      const now = localTime(Date.now(), state.appSettings.timezone);
      setItems(
        reviewItems(
          foodOnly || pictures
            ? readings.map((reading) =>
                reading.data.time || reading.category !== "food"
                  ? reading
                  : {
                      ...reading,
                      timeFrom: "added",
                      data: { ...reading.data, time: now },
                    },
              )
            : readings,
          state,
          viewedDate,
        ),
      );
      setPhase("review");
    } catch (caught) {
      setPhase("picked");
      setError(
        caught instanceof ApiError && caught.status !== 0
          ? caught.message
          : `Couldn't read that ${word}. Check your connection and try again.`,
      );
    }
  }

  // Pasting a screenshot anywhere outside a text field adds it too.
  useEffect(() => {
    if (phase !== "idle" && phase !== "picked") return;
    const onPaste = (event) => {
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
      )
        return;
      const files = [...(event.clipboardData?.files || [])].filter((f) =>
        f.type.startsWith("image/"),
      );
      if (files.length) {
        event.preventDefault();
        void pick(files);
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  });

  const update = (id, change) =>
    setItems((current) =>
      current.map((item) => (item.id === id ? change(item) : item)),
    );

  // The Plan's ticks as they are now, in case one was ticked off meanwhile
  // (on another phone, say); the rows this screen opened with if unreachable.
  async function latestRows() {
    try {
      return (await api(statePath)).rows || rows;
    } catch {
      return rows;
    }
  }

  // Why a save was refused, naming the entries whose plan item changed while
  // this screen was open. Nothing of it was saved.
  async function refusedMessage(caught, before) {
    if (!(caught instanceof ApiError)) return "Unable to save";
    if (caught.status !== 409) return caught.message;
    const after = await latestRows();
    const tick = (list, item) =>
      list.find(
        (row) =>
          row.kind === "checklist" &&
          row.date === item.date &&
          row.data?.key === item.planKey,
      );
    const changed = items.filter((item) => {
      if (!item.checked || !item.planKey) return false;
      const was = tick(before, item);
      const now = tick(after, item);
      return Boolean(now) && (!was || was.revision !== now.revision);
    });
    const names = changed.map(
      (item) =>
        `“${String(item.data.name || item.data.activity || item.category).trim()}”`,
    );
    const count = items.filter((item) => item.checked).length;
    const again = `Tap Add ${count} ${count === 1 ? "entry" : "entries"} to try again.`;
    if (names.length)
      return `Nothing was saved: ${names.join(", ")} ${names.length === 1 ? "was" : "were"} just ticked off or changed on the Plan, maybe on another phone. ${again}`;
    return `Nothing was saved: something on this Timeline changed while saving, maybe on another phone. ${again}`;
  }

  async function add() {
    if (!items.some((item) => item.checked)) return;
    setBusy(true);
    setError("");
    const before = await latestRows();
    const operations = addOperations(items, undefined, before);
    try {
      await api(commitPath, { operations }, crypto.randomUUID());
      const count = items.filter((item) => item.checked).length;
      // My own meals keep a smaller copy of the photos they were read from.
      // The meals are saved either way; a failure here is only mentioned.
      let photosKept = true;
      const meals = items.filter((item) => item.checked);
      if (
        foodOnly ||
        (pictures &&
          own &&
          meals.length > 0 &&
          meals.every((item) => item.category === "food"))
      ) {
        const entryIds = operations
          .filter(
            (op) =>
              op.action === "put" &&
              op.row.kind === "entry" &&
              op.row.category === "food",
          )
          .map((op) => op.row.id);
        try {
          await keepPhotos(
            entryIds,
            await keepCopies(picked.map((shot) => shot.file)),
          );
        } catch {
          photosKept = false;
        }
      }
      reset();
      await onSaved(count, { photosKept });
    } catch (caught) {
      setError(await refusedMessage(caught, before));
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
        {camera ? (
          <div style={{ ...tileStyle, display: "block", cursor: "default" }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "0.85rem",
                marginBottom: "0.7rem",
              }}
            >
              <span
                aria-hidden="true"
                style={{ fontSize: "28px", lineHeight: 1 }}
              >
                📷
              </span>
              <span
                style={{ display: "flex", flexDirection: "column", gap: 2 }}
              >
                <span style={{ fontSize: "16px", fontWeight: 700 }}>
                  {pictures ? "Photo or screenshot" : "From a photo"}
                </span>
                <span style={{ fontSize: "13px", color: "#5a4a86" }}>
                  {pictures
                    ? `A meal, a sleep or blood pressure app, a message… up to ${MAX_SCREENSHOTS}. You check everything before it's added.`
                    : "Snap or pick a photo of your meal. You check it before it's added."}
                </span>
              </span>
            </div>
            <div style={{ display: "flex", gap: "0.5rem" }}>
              <label style={sourceButton}>
                <PictureInput
                  camera
                  label={pictures ? "Take a photo" : "Take a food photo"}
                  onFiles={(files) => void pick(files)}
                />
                📸 Camera
              </label>
              <label style={sourceButton}>
                <PictureInput
                  label={
                    pictures ? "Pick photos or screenshots" : "Pick food photos"
                  }
                  onFiles={(files) => void pick(files)}
                />
                🖼️ Gallery
              </label>
            </div>
          </div>
        ) : (
          <label style={tileStyle}>
            <PictureInput
              label="Pick screenshots"
              onFiles={(files) => void pick(files)}
            />
            <span
              aria-hidden="true"
              style={{ fontSize: "28px", lineHeight: 1 }}
            >
              📷
            </span>
            <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
              <span style={{ fontSize: "16px", fontWeight: 700 }}>
                From a screenshot
              </span>
              <span style={{ fontSize: "13px", color: "#5a4a86" }}>
                {`Pick or paste up to ${MAX_SCREENSHOTS}. You check every reading before it's added.`}
              </span>
            </span>
          </label>
        )}
        {error && (
          <div role="alert" style={{ marginBottom: "0.75rem" }}>
            {error}
          </div>
        )}
      </>
    );

  const thumbnails = (size, label) => (
    <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
      {picked.map((shot, index) => (
        <img
          key={shot.id}
          src={shot.preview}
          alt={`${label} ${index + 1}`}
          style={{
            width: size,
            height: size,
            objectFit: "cover",
            objectPosition: "top",
            borderRadius: 8,
            border: "1px solid #d5dde5",
          }}
        />
      ))}
    </div>
  );

  if (phase === "picked")
    return (
      <div
        id="screenshot-picked"
        style={{
          padding: "0.85rem 1rem",
          marginBottom: "0.75rem",
          borderRadius: "12px",
          border: "2px solid #6c47c0",
          background: "#f3effb",
        }}
      >
        <div
          style={{
            fontSize: "15px",
            fontWeight: 700,
            color: "#3d2a70",
            marginBottom: "0.6rem",
          }}
        >
          📷 {picked.length} {word}
          {picked.length === 1 ? "" : "s"} to read together
        </div>
        <div
          style={{
            display: "flex",
            gap: "0.5rem",
            flexWrap: "wrap",
            marginBottom: "0.75rem",
          }}
        >
          {picked.map((shot, index) => (
            <div key={shot.id} style={{ position: "relative" }}>
              <img
                src={shot.preview}
                alt={`Screenshot ${index + 1}`}
                style={{
                  width: 72,
                  height: 96,
                  objectFit: "cover",
                  objectPosition: "top",
                  borderRadius: 8,
                  border: "1px solid #d5dde5",
                  display: "block",
                }}
              />
              <button
                type="button"
                aria-label={`Remove ${word} ${index + 1}`}
                onClick={() => remove(shot.id)}
                style={{
                  position: "absolute",
                  top: -8,
                  right: -8,
                  width: 26,
                  height: 26,
                  borderRadius: "50%",
                  border: "2px solid #fff",
                  background: "#333",
                  color: "#fff",
                  fontSize: "13px",
                  lineHeight: 1,
                  cursor: "pointer",
                  padding: 0,
                }}
              >
                ✕
              </button>
            </div>
          ))}
          {picked.length < MAX_SCREENSHOTS && camera && (
            <label style={addTile}>
              <PictureInput
                camera
                label="Take another photo"
                onFiles={(files) => void pick(files)}
              />
              <span style={{ fontSize: "22px" }}>📸</span>
              Camera
            </label>
          )}
          {picked.length < MAX_SCREENSHOTS && (
            <label style={addTile}>
              <PictureInput
                label={`Add another ${word}`}
                onFiles={(files) => void pick(files)}
              />
              <span style={{ fontSize: "22px" }}>＋</span>
              {camera ? "Gallery" : "Add another"}
            </label>
          )}
        </div>
        <label
          htmlFor="reader-note"
          style={{
            display: "block",
            fontSize: "13px",
            fontWeight: 600,
            color: "#5a4a86",
            margin: "0.75rem 0 0.3rem",
          }}
        >
          Note for the reader (optional)
        </label>
        <input
          id="reader-note"
          type="text"
          value={note}
          maxLength={MAX_READER_NOTE}
          onChange={(event) => setNote(event.target.value)}
          placeholder={
            foodOnly || (pictures && own)
              ? "e.g., Half portion; this was yesterday's dinner"
              : "e.g., They're in Florida time right now"
          }
          style={{
            ...styles.editInput,
            width: "100%",
            boxSizing: "border-box",
            marginBottom: "0.75rem",
          }}
        />
        {error && (
          <div role="alert" style={{ marginBottom: "0.75rem" }}>
            {error}
          </div>
        )}
        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={() => void read()}
            style={styles.saveButton}
          >
            Read {picked.length} {word}
            {picked.length === 1 ? "" : "s"}
          </button>
          <button type="button" onClick={reset} style={styles.cancelButton}>
            Cancel
          </button>
        </div>
      </div>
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
        {thumbnails(56, "Screenshot being read")}
        <span style={{ fontSize: "15px", fontWeight: 600 }}>
          {picked.length === 1
            ? `Reading the ${word}…`
            : `Reading ${picked.length} ${word}s…`}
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
        {picked.length > 0 && (
          <div style={{ flexShrink: 0, maxWidth: 120 }}>
            {thumbnails(picked.length === 1 ? 96 : 40, "Screenshot read")}
          </div>
        )}
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span style={{ fontSize: "16px", fontWeight: 700 }}>
            {items.length === 0
              ? foodOnly
                ? "No food found"
                : "No readings found"
              : foodOnly
                ? `Found ${items.length} meal${items.length === 1 ? "" : "s"}`
                : pictures
                  ? `Found ${items.length} ${items.length === 1 ? "entry" : "entries"}`
                  : `Found ${items.length} reading${items.length === 1 ? "" : "s"}`}
          </span>
          <span style={{ fontSize: "13px", color: "#555", lineHeight: 1.45 }}>
            {items.length === 0
              ? foodOnly
                ? "No food showed up in this photo. You can add it by hand below."
                : `Nothing in this ${word} looked like an entry. You can add entries by hand below.`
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
        // Only the first reading naming a plan item ticks it off.
        const ticker = item.planKey ? owners.get(planSlotOf(item)) : undefined;
        const plan =
          ticker === undefined || ticker === item.id
            ? options.find((option) => option.key === item.planKey)
            : undefined;
        const notes = [];
        if (item.duplicate)
          notes.push({
            kind: "warn",
            text: "Already logged on that day, so it's unticked.",
          });
        if (!item.dateFromScreenshot && !foodOnly)
          notes.push({
            kind: "info",
            text: `No date in the ${word}: set to ${dayLabel(item.date)}, the day you're viewing.`,
          });
        if (item.timeFrom === "message_sent" && item.data.time)
          notes.push({
            kind: "info",
            text: "Time is when the message was sent.",
          });
        if (item.timeFrom === "none" && !item.data.time)
          notes.push({ kind: "info", text: `No time in the ${word}.` });
        if (item.timeFrom === "added")
          notes.push({
            kind: "info",
            text: "Time set to now; tap Edit if you ate earlier.",
          });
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
                    refreshItem(
                      { ...current, data, date },
                      state,
                      takenPlanSlots(items, item.id),
                    ),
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
                    {options.map((option) => {
                      const other = owners.get(planSlotOf(item, option.key));
                      const taken = other !== undefined && other !== item.id;
                      return (
                        <option
                          key={option.key}
                          value={option.key}
                          disabled={taken}
                        >
                          {option.name}
                          {option.time
                            ? ` (${formatTime12h(option.time)})`
                            : ""}
                          {taken ? " · another entry ticks it off" : ""}
                        </option>
                      );
                    })}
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
                {item.data.time
                  ? ` · ${timeRangeLabel(item.data.time, item.data.until, formatTime12h)}`
                  : ""}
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
        The {word} is read by Claude (Anthropic) and isn't kept by Spartacus.
        Only the entries you add are saved.
      </p>
    </div>
  );
}
