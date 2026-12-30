import { useEffect, useRef, useState } from "react";
import { PictureInput, sourceButton } from "./ScreenshotImport";
import { api, ApiError } from "../api";
import { localTime } from "../../shared/model";
import { MAX_READER_NOTE } from "../../shared/limits";
import {
  MAX_IMAGE_TEXT,
  MAX_SCREENSHOTS,
  shrinkImage,
} from "./screenshotReview";

/** What the server can read (cached for the page's lifetime). */
let featureCheck;
export function photoFeatures() {
  featureCheck ??= api("/features").catch(() => ({}));
  return featureCheck;
}
/** Whether the server can read photos. */
export function usePhotoImport() {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    let cancelled = false;
    photoFeatures().then((features) => {
      if (!cancelled) setEnabled(Boolean(features.screenshotImport));
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return enabled;
}

// "Fresh raspberries" joins a list as "fresh raspberries"; "BLT" stays.
const asListItem = (text) =>
  /^[A-Z][a-z]/.test(text) ? text[0].toLowerCase() + text.slice(1) : text;

/**
 * A meal being edited, with food from new photos added to it: their dishes
 * at the end of the description, their notes after its notes, and (for a
 * meal today that's still going on) the until time moved to now.
 */
export function mergeIntoMeal(meal, foods, { now, isToday }) {
  const names = foods
    .map((food) => String(food.note || "").trim())
    .filter(Boolean);
  const extraNotes = foods
    .map((food) => String(food.notes || "").trim())
    .filter(Boolean);
  const start = String(meal.note || "").trim();
  // Lower-cased only when joining a list ("Oatmeal, fresh raspberries"); an
  // empty meal starts with the name as read.
  const note = [
    start,
    ...names.map((name, index) =>
      start || index > 0 ? asListItem(name) : name,
    ),
  ]
    .filter(Boolean)
    .join(", ");
  const notes = [String(meal.notes || "").trim(), ...extraNotes]
    .filter(Boolean)
    .join(" ");
  const time = String(meal.time || "");
  const until = String(meal.until || "");
  const extendUntil =
    isToday &&
    /^\d{2}:\d{2}$/.test(time) &&
    now > time &&
    (!until || until < now);
  return { ...meal, note, notes, ...(extendUntil ? { until: now } : {}) };
}

const MEAL_FIELDS = ["note", "notes", "until"];
const pick = (meal) =>
  Object.fromEntries(MEAL_FIELDS.map((field) => [field, meal[field]]));
const same = (a, b) =>
  MEAL_FIELDS.every((field) => (a[field] ?? "") === (b[field] ?? ""));

/**
 * "📷 Add from a photo" inside an opened meal: reads the food in one or more
 * photos and adds it straight into the meal being edited, with an Undo while
 * those fields are untouched. Nothing is saved until the meal itself is saved.
 */
export default function AddPhotoToMeal({
  styles,
  editData,
  setEditData,
  timezone,
  isToday,
  today,
  title = "📷 Add from a photo",
  // A new meal's form starts with big Camera/Gallery buttons and no title.
  photoFirst = false,
  // Once a photo is read, show what it filled in as one box (✏️ Edit calls
  // onEdit) instead of a status line next to the meal's own fields.
  showResult = false,
  onEdit = () => {},
  // The photos read, to keep with the meal when it's saved (Undo takes
  // them back).
  onPhotosRead = () => {},
  onPhotosUndone = () => {},
}) {
  const [phase, setPhase] = useState("idle");
  // The last photo's food: its names, and the meal fields before and after.
  const [added, setAdded] = useState(null);
  const [error, setError] = useState("");
  // A one-off note for the next photo ("almond milk, not oat milk this
  // time"), folded away until asked for.
  const [noteOpen, setNoteOpen] = useState(false);
  const [note, setNote] = useState("");
  // The meal as it is now, so typing while a photo is read isn't lost.
  const latest = useRef(editData);
  latest.current = editData;
  const linkStyle = {
    border: 0,
    background: "none",
    padding: "0.4rem 0",
    fontFamily: "inherit",
    fontSize: "14px",
    fontWeight: 700,
    color: "#6c47c0",
    cursor: "pointer",
  };

  async function read(fileList) {
    const files = [...(fileList || [])].slice(0, MAX_SCREENSHOTS);
    if (files.length === 0) return;
    if (files.some((file) => !file.type.startsWith("image/"))) {
      setError("That isn't a picture. Pick a photo instead.");
      return;
    }
    setError("");
    setPhase("reading");
    try {
      let shots = await Promise.all(files.map((file) => shrinkImage(file)));
      if (
        shots.reduce((total, shot) => total + shot.image.length, 0) >
        MAX_IMAGE_TEXT
      )
        shots = await Promise.all(
          files.map((file) =>
            shrinkImage(file, { maxSide: 1200, quality: 0.7 }),
          ),
        );
      const { readings, usedPhotoNotes } = await api(
        "/screenshot",
        {
          images: shots.map(({ image, mediaType }) => ({ image, mediaType })),
          today,
          viewedDate: today,
          ...(note.trim() ? { note: note.trim() } : {}),
        },
        crypto.randomUUID(),
      );
      const found = readings
        .filter((reading) => reading.category === "food")
        .map((reading) => reading.data);
      if (found.length === 0) {
        setPhase("none");
        return;
      }
      const meal = latest.current;
      const merged = mergeIntoMeal(meal, found, {
        now: localTime(Date.now(), timezone),
        isToday,
      });
      setEditData(merged);
      setAdded({
        names: found.map((food) => food.note).join(", "),
        usedPhotoNotes: Boolean(usedPhotoNotes),
        before: pick(meal),
        after: pick(merged),
        files,
      });
      onPhotosRead(files);
      setPhase("idle");
    } catch (caught) {
      setPhase("idle");
      setError(
        caught instanceof ApiError && caught.status !== 0
          ? caught.message
          : "Couldn't read that photo. Check your connection and try again.",
      );
    }
  }

  const box = {
    marginTop: "0.5rem",
    padding: "0.7rem 0.9rem",
    borderRadius: "10px",
    border: "2px solid #6c47c0",
    background: "#f3effb",
  };
  const bigSource = {
    ...sourceButton,
    padding: "0.9rem 0.5rem",
    fontSize: "16px",
  };
  // A hint for the reader about the next photo ("almond milk, not oat milk
  // this time"): not saved with the meal.
  const hint = (
    <>
      <button
        type="button"
        aria-expanded={noteOpen}
        onClick={() => setNoteOpen((open) => !open)}
        style={{ ...linkStyle, fontSize: "13px" }}
      >
        {noteOpen
          ? "💬 Hint for the photo ▲"
          : `💬 ${note.trim() ? "Hint for the photo" : "Add a hint for the photo"} ▼`}
      </button>
      {noteOpen && (
        <input
          type="text"
          aria-label="Hint for the photo"
          value={note}
          maxLength={MAX_READER_NOTE}
          onChange={(event) => setNote(event.target.value)}
          placeholder="e.g., almond milk, not oat milk this time"
          style={{
            ...styles.editInput,
            width: "100%",
            boxSizing: "border-box",
          }}
        />
      )}
    </>
  );
  return (
    <div>
      {phase === "idle" && showResult && added && (
        <div style={{ marginTop: "0.25rem" }}>
          <div
            id="photo-result"
            role="status"
            style={{
              padding: "0.75rem 0.9rem",
              borderRadius: "12px",
              border: "2px solid #6c47c0",
              background: "#fff",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-start",
                gap: "0.5rem",
              }}
            >
              <span style={{ fontSize: "17px", fontWeight: 700 }}>
                {editData.note}
              </span>
              <button
                type="button"
                onClick={onEdit}
                style={{ ...linkStyle, padding: 0, flexShrink: 0 }}
              >
                ✏️ Edit
              </button>
            </div>
            {editData.notes && (
              <div
                style={{
                  color: "#666",
                  fontSize: "14px",
                  marginTop: "0.25rem",
                  lineHeight: 1.35,
                }}
              >
                {editData.notes}
              </div>
            )}
            {added.usedPhotoNotes && (
              <div
                style={{
                  fontSize: "12px",
                  fontWeight: 600,
                  color: "#4b2fb0",
                  marginTop: "0.35rem",
                }}
              >
                Read with your photo notes
              </div>
            )}
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.5rem",
              marginTop: "0.5rem",
            }}
          >
            <span style={{ color: "#888", fontSize: "14px", fontWeight: 600 }}>
              Add more:
            </span>
            <label
              style={{
                ...sourceButton,
                flex: "0 0 auto",
                padding: "0.35rem 0.7rem",
              }}
            >
              <PictureInput
                camera
                label="Take another photo"
                onFiles={(files) => void read(files)}
              />
              📸
            </label>
            <label
              style={{
                ...sourceButton,
                flex: "0 0 auto",
                padding: "0.35rem 0.7rem",
              }}
            >
              <PictureInput
                label="Add another photo"
                onFiles={(files) => void read(files)}
              />
              🖼️
            </label>
            <button
              type="button"
              onClick={() => {
                setEditData({ ...editData, ...added.before });
                onPhotosUndone(added.files);
                setAdded(null);
              }}
              style={{
                ...linkStyle,
                padding: 0,
                marginLeft: "auto",
                textDecoration: "underline",
              }}
            >
              Undo
            </button>
          </div>
          {hint}
        </div>
      )}
      {phase === "idle" && !(showResult && added) && (
        <div style={{ marginTop: photoFirst ? 0 : "0.5rem" }}>
          {!photoFirst && (
            <div
              style={{
                fontSize: "14px",
                fontWeight: 700,
                color: "#3d2a70",
                marginBottom: "0.4rem",
              }}
            >
              {title}
            </div>
          )}
          <div style={{ display: "flex", gap: "0.5rem" }}>
            <label style={photoFirst ? bigSource : sourceButton}>
              <PictureInput
                camera
                label="Take a photo to add"
                onFiles={(files) => void read(files)}
              />
              📸 Camera
            </label>
            <label style={photoFirst ? bigSource : sourceButton}>
              <PictureInput
                label="Add from a photo"
                onFiles={(files) => void read(files)}
              />
              🖼️ Gallery
            </label>
          </div>
          {hint}
        </div>
      )}
      {added && !showResult && (
        <div
          id="add-photo-to-meal"
          role="status"
          style={{
            marginTop: "0.5rem",
            padding: "0.5rem 0.8rem",
            borderRadius: "8px",
            background: "#f3effb",
            color: "#3d2a70",
            fontSize: "14px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: "0.5rem",
          }}
        >
          <span>
            📷 Added: {added.names}
            {added.usedPhotoNotes && (
              <span
                style={{
                  display: "block",
                  fontSize: "12px",
                  fontWeight: 600,
                  color: "#4b2fb0",
                  marginTop: "0.15rem",
                }}
              >
                Read with your photo notes
              </span>
            )}
          </span>
          {same(editData, added.after) && (
            <button
              type="button"
              onClick={() => {
                setEditData({ ...editData, ...added.before });
                onPhotosUndone(added.files);
                setAdded(null);
              }}
              style={{ ...linkStyle, padding: 0, textDecoration: "underline" }}
            >
              Undo
            </button>
          )}
        </div>
      )}
      {phase === "reading" && (
        <div role="status" style={box}>
          Reading the photo…
        </div>
      )}
      {phase === "none" && (
        <div style={box}>
          <div style={{ marginBottom: "0.5rem" }}>
            No food found in that photo.
          </div>
          <button
            type="button"
            onClick={() => setPhase("idle")}
            style={styles.cancelButton}
          >
            OK
          </button>
        </div>
      )}
      {error && (
        <div role="alert" style={{ color: "#c0392b", fontSize: "14px" }}>
          {error}
        </div>
      )}
    </div>
  );
}
