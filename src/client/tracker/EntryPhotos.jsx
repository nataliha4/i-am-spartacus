import { useEffect, useState } from "react";
import { api } from "../api";
import { MAX_PHOTO_TEXT } from "../../shared/limits";
import { shrinkImage } from "./screenshotReview";

// Papers (an after-visit summary) keep enough detail to read small print,
// stepping down only as far as the server's size limit needs.
const DOCUMENT_SIZES = [
  { maxSide: 2200, quality: 0.8 },
  { maxSide: 1800, quality: 0.75 },
  { maxSide: 1400, quality: 0.7 },
  { maxSide: 1000, quality: 0.7 },
];

/**
 * Smaller copies of picked photos, for keeping with an entry: meal-sized,
 * or with `{ document: true }` sharp enough to read a printed page.
 */
export async function keepCopies(files, { document = false } = {}) {
  const sizes = document ? DOCUMENT_SIZES : [{ maxSide: 1000, quality: 0.75 }];
  return Promise.all(
    files.slice(0, 5).map(async (file) => {
      for (const size of sizes) {
        const { image, mediaType } = await shrinkImage(file, size);
        if (image.length <= MAX_PHOTO_TEXT || size === sizes.at(-1))
          return { image, mediaType };
      }
    }),
  );
}

/** Keeps the photos with each of these (food) entries. */
export async function keepPhotos(entryIds, images) {
  if (images.length === 0) return;
  for (let i = 0; i < entryIds.length; i += 5)
    await api(
      "/photos",
      { entryIds: entryIds.slice(i, i + 5), images },
      crypto.randomUUID(),
    );
}

/**
 * The photos kept with a food entry: small thumbnails, each opening full
 * screen. With `removable`, each can be removed (in the edit form).
 */
export default function EntryPhotos({ entryId, removable = false }) {
  const [photos, setPhotos] = useState([]);
  const [viewing, setViewing] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let cancelled = false;
    api(`/photos?entryId=${encodeURIComponent(entryId)}`)
      .then(({ photos: found }) => {
        if (!cancelled) setPhotos(found);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [entryId]);
  if (photos.length === 0 && !error) return null;
  const src = (photo) => `data:${photo.mediaType};base64,${photo.image}`;
  const remove = async (photo) => {
    if (!window.confirm("Remove this photo from the meal?")) return;
    setError("");
    try {
      await api("/photos/delete", { id: photo.id }, crypto.randomUUID());
      setPhotos((current) => current.filter((p) => p.id !== photo.id));
    } catch {
      setError("Couldn't remove that photo. Check your connection.");
    }
  };
  return (
    <div
      data-testid="entry-photos"
      onClick={(event) => event.stopPropagation()}
      style={{ marginTop: "0.6rem" }}
    >
      <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
        {photos.map((photo, index) => (
          <div key={photo.id} style={{ position: "relative" }}>
            <button
              type="button"
              onClick={() => setViewing(photo)}
              aria-label={`Open photo ${index + 1}`}
              style={{
                border: "1px solid #ddd",
                borderRadius: 8,
                padding: 0,
                overflow: "hidden",
                width: 72,
                height: 72,
                cursor: "pointer",
                background: "#f4f4f4",
              }}
            >
              <img
                src={src(photo)}
                alt={`Meal photo ${index + 1}`}
                style={{ width: "100%", height: "100%", objectFit: "cover" }}
              />
            </button>
            {removable && (
              <button
                type="button"
                onClick={() => void remove(photo)}
                aria-label={`Remove photo ${index + 1}`}
                style={{
                  position: "absolute",
                  top: -8,
                  right: -8,
                  width: 24,
                  height: 24,
                  borderRadius: "50%",
                  border: "2px solid #fff",
                  background: "#333",
                  color: "#fff",
                  fontSize: "13px",
                  lineHeight: 1,
                  padding: 0,
                  cursor: "pointer",
                }}
              >
                ✕
              </button>
            )}
          </div>
        ))}
      </div>
      {error && (
        <div role="alert" style={{ color: "#c0392b", fontSize: "14px" }}>
          {error}
        </div>
      )}
      {viewing && (
        <div
          role="dialog"
          aria-label="Meal photo"
          onClick={() => setViewing(null)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 50,
            background: "rgba(0, 0, 0, 0.92)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "1rem",
          }}
        >
          <img
            src={src(viewing)}
            alt="Meal photo, full size"
            style={{
              maxWidth: "100%",
              maxHeight: "100%",
              objectFit: "contain",
            }}
          />
          <button
            type="button"
            onClick={() => setViewing(null)}
            style={{
              position: "absolute",
              top: "1rem",
              right: "1rem",
              border: 0,
              borderRadius: "18px",
              background: "#fff",
              color: "#333",
              fontWeight: 700,
              fontSize: "15px",
              padding: "0.4rem 0.9rem",
              cursor: "pointer",
            }}
          >
            ✕ Close
          </button>
        </div>
      )}
    </div>
  );
}
