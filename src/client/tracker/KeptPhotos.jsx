import { useCallback, useEffect, useState } from "react";
import { api } from "../api";
import { MAX_PHOTOS_PER_ENTRY, MAX_PHOTOS_PER_PILL } from "../../shared/limits";
import { keepCopies } from "./EntryPhotos";
import { PictureInput, sourceButton } from "./ScreenshotImport";
import { shrinkImage } from "./screenshotReview";

const src = (photo) => `data:${photo.mediaType};base64,${photo.image}`;

/** How many photos each pill has; `refresh` after adding or removing some. */
export function usePillPhotoCounts() {
  const [counts, setCounts] = useState({});
  const refresh = useCallback(() => {
    api("/pill-photos")
      .then(({ counts: found }) => setCounts(found))
      .catch(() => {});
  }, []);
  useEffect(refresh, [refresh]);
  return [counts, refresh];
}

/** Where a set of kept photos lives: a recurring pill's. */
export const pillSource = (scheduleId) => ({
  list: `/pill-photos?scheduleId=${encodeURIComponent(scheduleId)}`,
  add: (images) =>
    api("/pill-photos", { scheduleId, images }, crypto.randomUUID()),
  remove: "/pill-photos/delete",
  max: MAX_PHOTOS_PER_PILL,
  document: false,
  what: "pill",
  hint: "📷 Photos (e.g., the bottle and its label)",
});

/**
 * A ⛑️ Visit entry's: papers from the visit, kept sharp enough to read, one
 * per request so each stays well inside the upload limit.
 */
export const visitSource = (entryId) => ({
  list: `/photos?entryId=${encodeURIComponent(entryId)}`,
  add: async (images) => {
    for (const image of images)
      await api(
        "/photos",
        { entryIds: [entryId], images: [image] },
        crypto.randomUUID(),
      );
  },
  remove: "/photos/delete",
  max: MAX_PHOTOS_PER_ENTRY,
  document: true,
  what: "visit",
  hint: "📷 Photos (e.g., the after-visit summary)",
});

/** Keeps photos picked before a visit entry existed, once it does. */
export async function keepVisitPhotos(entryId, files) {
  if (files.length === 0) return;
  await visitSource(entryId).add(await keepCopies(files, { document: true }));
}

function usePhotos(source) {
  const [photos, setPhotos] = useState(null);
  const path = source.list;
  const load = useCallback(() => {
    let cancelled = false;
    api(path)
      .then(({ photos: found }) => {
        if (!cancelled) setPhotos(found);
      })
      .catch(() => {
        if (!cancelled) setPhotos([]);
      });
    return () => {
      cancelled = true;
    };
  }, [path]);
  useEffect(load, [load]);
  return [photos, setPhotos, load];
}

/** Photos full screen, one at a time, to hand the phone over. */
function PhotoViewer({ name, photos, start = 0, onClose }) {
  const [index, setIndex] = useState(start);
  const photo = photos[Math.min(index, photos.length - 1)];
  if (!photo) return null;
  const pill = {
    border: 0,
    borderRadius: "18px",
    background: "#fff",
    color: "#333",
    fontWeight: 700,
    fontSize: "15px",
    padding: "0.4rem 0.9rem",
    cursor: "pointer",
  };
  return (
    <div
      role="dialog"
      aria-label={`Photos of ${name}`}
      onClick={(event) => {
        event.stopPropagation();
        onClose();
      }}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 50,
        background: "rgba(0, 0, 0, 0.92)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: "3.5rem 1rem 4.5rem",
        boxSizing: "border-box",
      }}
    >
      <div
        style={{
          position: "absolute",
          top: "1rem",
          left: "1rem",
          right: "6rem",
          color: "#fff",
          fontWeight: 700,
          fontSize: "17px",
        }}
      >
        💊 {name}
      </div>
      <img
        src={src(photo)}
        alt={`${name}, photo ${index + 1}`}
        style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain" }}
      />
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          onClose();
        }}
        style={{ ...pill, position: "absolute", top: "1rem", right: "1rem" }}
      >
        ✕ Close
      </button>
      {photos.length > 1 && (
        <div
          onClick={(event) => event.stopPropagation()}
          style={{
            position: "absolute",
            bottom: "1.25rem",
            display: "flex",
            alignItems: "center",
            gap: "1rem",
            color: "#fff",
            fontWeight: 700,
          }}
        >
          <button
            type="button"
            aria-label="Previous photo"
            disabled={index === 0}
            onClick={() => setIndex(index - 1)}
            style={{ ...pill, opacity: index === 0 ? 0.4 : 1 }}
          >
            ‹
          </button>
          <span>
            {index + 1} / {photos.length}
          </span>
          <button
            type="button"
            aria-label="Next photo"
            disabled={index === photos.length - 1}
            onClick={() => setIndex(index + 1)}
            style={{
              ...pill,
              opacity: index === photos.length - 1 ? 0.4 : 1,
            }}
          >
            ›
          </button>
        </div>
      )}
    </div>
  );
}

const thumb = {
  border: "1px solid #ddd",
  borderRadius: 8,
  padding: 0,
  overflow: "hidden",
  width: 72,
  height: 72,
  cursor: "pointer",
  background: "#f4f4f4",
};

/**
 * A Photos row (a pill's edit form, an opened ⛑️ Visit): its photos (tap for
 * full screen, ✕ to remove) and Camera / Gallery to add more, saved at once.
 */
export function PhotosEditor({ source, name, onChange, onAdded, onCount }) {
  const [photos, setPhotos, reload] = usePhotos(source);
  const { max, what } = source;
  const count = photos?.length ?? 0;
  useEffect(() => {
    onCount?.(count);
  }, [count, onCount]);
  const [viewing, setViewing] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const room = max - (photos?.length ?? 0);
  const add = async (files) => {
    if (files.length === 0) return;
    setError("");
    if (files.length > room) {
      setError(`A ${what} can keep up to ${max} photos.`);
      return;
    }
    setBusy(true);
    try {
      await source.add(await keepCopies(files, { document: source.document }));
      reload();
      onChange?.();
      onAdded?.();
    } catch (caught) {
      setError(
        caught?.message && caught.status === 422
          ? caught.message
          : "Couldn't save the photo. Check your connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  };
  const remove = async (photo) => {
    if (!window.confirm(`Remove this photo from the ${what}?`)) return;
    setError("");
    try {
      await api(source.remove, { id: photo.id }, crypto.randomUUID());
      setPhotos((current) => current.filter((p) => p.id !== photo.id));
      onChange?.();
    } catch {
      setError("Couldn't remove that photo. Check your connection.");
    }
  };
  const addTile = {
    ...sourceButton,
    flex: "0 0 auto",
    flexDirection: "column",
    gap: "0.1rem",
    width: 72,
    height: 72,
    padding: 0,
    borderStyle: "dashed",
    fontSize: "12px",
    opacity: busy ? 0.6 : 1,
  };
  return (
    <div data-testid={`${what}-photos`} style={{ margin: "0.25rem 0 0.75rem" }}>
      <div style={{ fontSize: "13px", color: "#666", marginBottom: "0.4rem" }}>
        {source.hint}
      </div>
      <div
        style={{
          display: "flex",
          gap: "0.6rem",
          flexWrap: "wrap",
          alignItems: "center",
        }}
      >
        {(photos || []).map((photo, index) => (
          <div key={photo.id} style={{ position: "relative" }}>
            <button
              type="button"
              onClick={() => setViewing(index)}
              aria-label={`Open ${what} photo ${index + 1}`}
              style={thumb}
            >
              <img
                src={src(photo)}
                alt={`${name}, photo ${index + 1}`}
                style={{ width: "100%", height: "100%", objectFit: "cover" }}
              />
            </button>
            <button
              type="button"
              onClick={() => void remove(photo)}
              aria-label={`Remove ${what} photo ${index + 1}`}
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
          </div>
        ))}
        {photos && room > 0 && (
          <>
            <label style={addTile}>
              <PictureInput
                camera
                label={`Take a photo of the ${what}`}
                onFiles={(files) => void add(files)}
              />
              <span style={{ fontSize: "20px" }}>📸</span>
              Camera
            </label>
            <label style={addTile}>
              <PictureInput
                label={`Add a photo of the ${what}`}
                onFiles={(files) => void add(files)}
              />
              <span style={{ fontSize: "20px" }}>🖼️</span>
              Gallery
            </label>
          </>
        )}
        {busy && (
          <span role="status" style={{ fontSize: "14px", color: "#666" }}>
            Saving…
          </span>
        )}
      </div>
      {error && (
        <div
          role="alert"
          style={{ color: "#c0392b", fontSize: "14px", marginTop: "0.4rem" }}
        >
          {error}
        </div>
      )}
      {viewing !== null && photos?.length > 0 && (
        <PhotoViewer
          name={name}
          photos={photos}
          start={viewing}
          onClose={() => setViewing(null)}
        />
      )}
    </div>
  );
}

export const PillPhotosEditor = ({ scheduleId, ...rest }) => (
  <PhotosEditor source={pillSource(scheduleId)} {...rest} />
);

/** A 📷 that opens a set of kept photos full screen. */
export function PhotosButton({ source, name }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label={`Show photos of ${name}`}
        onClick={(event) => {
          event.stopPropagation();
          setOpen(true);
        }}
        style={{
          border: "1px solid #d9cff2",
          borderRadius: "14px",
          background: "#f5f1fd",
          padding: "0.15rem 0.5rem",
          fontSize: "15px",
          cursor: "pointer",
        }}
      >
        📷
      </button>
      {open && (
        <LoadedViewer
          source={source}
          name={name}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

export const PillPhotosButton = ({ scheduleId, name }) => (
  <PhotosButton source={pillSource(scheduleId)} name={name} />
);

function LoadedViewer({ source, name, onClose }) {
  const [photos] = usePhotos(source);
  const empty = photos?.length === 0;
  useEffect(() => {
    if (empty) onClose();
  }, [empty, onClose]);
  if (photos === null)
    return (
      <div
        role="status"
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 50,
          background: "rgba(0, 0, 0, 0.92)",
          color: "#fff",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        Loading photos…
      </div>
    );
  if (empty) return null;
  return <PhotoViewer name={name} photos={photos} onClose={onClose} />;
}

/**
 * Photos picked for a visit that isn't saved yet (marking it Done, or the
 * Add entry form): thumbnails with ✕, and Camera / Gallery to add more.
 */
export function PendingPhotos({ files, setFiles, max = 5 }) {
  // Small data: thumbnails (the page's security policy doesn't allow blob:).
  const [urls, setUrls] = useState([]);
  useEffect(() => {
    let cancelled = false;
    Promise.all(
      files.map((file) =>
        shrinkImage(file, { maxSide: 200, quality: 0.7 })
          .then(({ image, mediaType }) => `data:${mediaType};base64,${image}`)
          .catch(() => ""),
      ),
    ).then((made) => {
      if (!cancelled) setUrls(made);
    });
    return () => {
      cancelled = true;
    };
  }, [files]);
  const room = max - files.length;
  const add = (picked) => setFiles([...files, ...picked].slice(0, max));
  const addTile = {
    ...sourceButton,
    flex: "0 0 auto",
    flexDirection: "column",
    gap: "0.1rem",
    width: 64,
    height: 64,
    padding: 0,
    borderStyle: "dashed",
    fontSize: "11px",
  };
  return (
    <div data-testid="pending-visit-photos">
      <div
        style={{
          display: "flex",
          gap: "0.6rem",
          flexWrap: "wrap",
          alignItems: "center",
        }}
      >
        {files.map((file, index) => (
          <div
            key={`${index}-${file.name}-${file.size}`}
            style={{ position: "relative" }}
          >
            <img
              src={urls[index] || undefined}
              alt={`Visit photo ${index + 1} to keep`}
              style={{
                width: 64,
                height: 64,
                objectFit: "cover",
                borderRadius: 8,
                border: "1px solid #ddd",
                display: "block",
              }}
            />
            <button
              type="button"
              onClick={() => setFiles(files.filter((_, i) => i !== index))}
              aria-label={`Don't keep photo ${index + 1}`}
              style={{
                position: "absolute",
                top: -8,
                right: -8,
                width: 22,
                height: 22,
                borderRadius: "50%",
                border: "2px solid #fff",
                background: "#333",
                color: "#fff",
                fontSize: "12px",
                lineHeight: 1,
                padding: 0,
                cursor: "pointer",
              }}
            >
              ✕
            </button>
          </div>
        ))}
        {room > 0 && (
          <>
            <label style={addTile}>
              <PictureInput
                camera
                label="Take a photo for the visit"
                onFiles={add}
              />
              <span style={{ fontSize: "18px" }}>📸</span>
              Camera
            </label>
            <label style={addTile}>
              <PictureInput label="Add a photo for the visit" onFiles={add} />
              <span style={{ fontSize: "18px" }}>🖼️</span>
              Gallery
            </label>
          </>
        )}
      </div>
    </div>
  );
}
