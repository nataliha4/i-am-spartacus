import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "../api";
import { localTime } from "../../shared/model";
import {
  MAX_IMAGE_TEXT,
  MAX_SCREENSHOTS,
  shrinkImage,
} from "./screenshotReview";

/** Whether the server can read photos (cached for the page's lifetime). */
let featureCheck;
export function usePhotoImport() {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    let cancelled = false;
    featureCheck ??= api("/features")
      .then((features) => Boolean(features.screenshotImport))
      .catch(() => false);
    featureCheck.then((value) => {
      if (!cancelled) setEnabled(value);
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
  const note = [String(meal.note || "").trim(), ...names.map(asListItem)]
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

/**
 * "📷 Add from a photo" inside an opened meal: reads the food in one or more
 * photos and, once confirmed, adds it to the meal being edited. Nothing is
 * saved until the meal itself is saved.
 */
export default function AddPhotoToMeal({
  styles,
  editData,
  setEditData,
  timezone,
  isToday,
  today,
}) {
  const [phase, setPhase] = useState("idle");
  const [foods, setFoods] = useState([]);
  const [error, setError] = useState("");
  const input = useRef(null);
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
    if (input.current) input.current.value = "";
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
      const { readings } = await api(
        "/screenshot",
        {
          images: shots.map(({ image, mediaType }) => ({ image, mediaType })),
          today,
          viewedDate: today,
        },
        crypto.randomUUID(),
      );
      const found = readings
        .filter((reading) => reading.category === "food")
        .map((reading) => reading.data);
      setFoods(found);
      setPhase(found.length ? "found" : "none");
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
  return (
    <div>
      {phase === "idle" && (
        <label style={{ ...linkStyle, display: "inline-block" }}>
          <input
            ref={input}
            type="file"
            accept="image/*"
            multiple
            aria-label="Add from a photo"
            style={{ position: "absolute", width: 1, height: 1, opacity: 0 }}
            onChange={(event) => void read(event.target.files)}
          />
          📷 Add from a photo
        </label>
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
      {phase === "found" && (
        <div id="add-photo-to-meal" style={box}>
          <div
            style={{
              fontSize: "14px",
              color: "#3d2a70",
              marginBottom: "0.5rem",
            }}
          >
            Add to this meal:{" "}
            <strong>{foods.map((food) => food.note).join(", ")}</strong>
          </div>
          <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => {
                setEditData(
                  mergeIntoMeal(editData, foods, {
                    now: localTime(Date.now(), timezone),
                    isToday,
                  }),
                );
                setFoods([]);
                setPhase("idle");
              }}
              style={styles.saveButton}
            >
              Add to meal
            </button>
            <button
              type="button"
              onClick={() => {
                setFoods([]);
                setPhase("idle");
              }}
              style={styles.cancelButton}
            >
              Cancel
            </button>
          </div>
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
