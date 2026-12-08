// Release notes for the "An update is ready" banner.
//
// The banner runs in the version the user already has open, so it cannot
// know what the new version contains. Instead, every build publishes
// whats-new.json next to the app (see vite.config.ts), and the banner
// fetches it and lists the notes newer than the build it is running.
//
// When shipping something a user would notice, add one short, plain-language
// line to the top of whats-new.json with the next id. Behind-the-scenes
// changes (tests, refactors) get no line.
import bundledNotes from "./whats-new.json";

export type WhatsNewNote = { id: number; text: string };

export const MAX_SHOWN_NOTES = 3;

export function parseNotes(value: unknown): WhatsNewNote[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((note) =>
    note &&
    typeof note === "object" &&
    Number.isInteger(note.id) &&
    typeof note.text === "string" &&
    note.text.trim()
      ? [{ id: note.id as number, text: note.text.trim() as string }]
      : [],
  );
}

export function latestNoteId(notes: WhatsNewNote[]) {
  return notes.reduce((latest, note) => Math.max(latest, note.id), 0);
}

export const builtNoteId = latestNoteId(parseNotes(bundledNotes));

/** Notes newer than `since`, newest first. */
export function notesSince(value: unknown, since: number) {
  return parseNotes(value)
    .filter((note) => note.id > since)
    .sort((a, b) => b.id - a.id);
}

export async function fetchNewNotes(since = builtNoteId) {
  try {
    const response = await fetch("/whats-new.json", { cache: "no-store" });
    if (!response.ok) return [];
    return notesSince(await response.json(), since);
  } catch {
    return [];
  }
}
