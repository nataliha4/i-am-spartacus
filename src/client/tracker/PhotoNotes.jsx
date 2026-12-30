import { useEffect, useState } from "react";
import { MAX_PHOTO_NOTES } from "../../shared/limits";

/** "A milky coffee with latte art is…" or "None yet" for the folded card. */
export function photoNotesSummary(notes) {
  const first = String(notes || "")
    .trim()
    .split("\n")[0];
  if (!first) return "None yet";
  return first.length > 60 ? `${first.slice(0, 57)}…` : first;
}

/**
 * Standing notes for the photo reader ("a milky coffee with latte art is my
 * oat milk cappuccino"), sent with every food photo read on this account.
 * `onSave(text)` stores them and resolves to whether it worked.
 */
export function PhotoNotesEditor({ notes = "", styles, onSave }) {
  const [text, setText] = useState(notes);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  useEffect(() => setText(notes), [notes]);
  const changed = text.trim() !== notes.trim();
  return (
    <div>
      <p style={{ color: "#666", fontSize: "14px", margin: "0 0 0.75rem" }}>
        Things Spartacus should know when it reads your food photos. Used every
        time, on top of a note you add to a photo.
      </p>
      <textarea
        id="photo-notes"
        aria-label="Photo reading notes"
        value={text}
        maxLength={MAX_PHOTO_NOTES}
        rows={5}
        placeholder="e.g., A milky coffee with latte art is almost always my oat milk cappuccino."
        onChange={(event) => {
          setText(event.target.value);
          setStatus("");
        }}
        style={{
          ...styles.input,
          width: "100%",
          boxSizing: "border-box",
          fontFamily: "inherit",
          resize: "vertical",
        }}
      />
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginTop: "0.5rem",
          gap: "0.5rem",
        }}
      >
        <span style={{ color: "#999", fontSize: "13px" }}>
          {status || `${text.length} / ${MAX_PHOTO_NOTES}`}
        </span>
        <button
          type="button"
          style={styles.button}
          disabled={busy || !changed}
          onClick={async () => {
            setBusy(true);
            try {
              const ok = await onSave(text.trim());
              setStatus(ok === false ? "Couldn't save. Try again." : "Saved");
            } finally {
              setBusy(false);
            }
          }}
        >
          Save
        </button>
      </div>
    </div>
  );
}
