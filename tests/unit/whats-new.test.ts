import { expect, test } from "bun:test";
import {
  builtNoteId,
  latestNoteId,
  notesSince,
  parseNotes,
} from "../../src/client/whatsNew";
import bundledNotes from "../../src/client/whats-new.json";

test("lists only notes newer than the running build, newest first", () => {
  const published = [
    { id: 5, text: "Five" },
    { id: 7, text: "Seven" },
    { id: 6, text: "Six" },
    { id: 4, text: "Four" },
  ];
  expect(notesSince(published, 5).map((note) => note.text)).toEqual([
    "Seven",
    "Six",
  ]);
  expect(notesSince(published, 7)).toEqual([]);
});

test("ignores a malformed notes file or malformed notes", () => {
  expect(notesSince({ id: 9, text: "Not a list" }, 0)).toEqual([]);
  expect(notesSince("<html>", 0)).toEqual([]);
  expect(
    parseNotes([
      { id: 2, text: "  Kept  " },
      { id: "3", text: "String id" },
      { id: 4.5, text: "Fractional id" },
      { id: 5, text: "   " },
      { id: 6 },
      null,
    ]),
  ).toEqual([{ id: 2, text: "Kept" }]);
});

test("the bundled notes have unique ids and know their latest one", () => {
  const notes = parseNotes(bundledNotes);
  expect(notes).toHaveLength(bundledNotes.length);
  expect(new Set(notes.map((note) => note.id)).size).toBe(notes.length);
  expect(builtNoteId).toBe(latestNoteId(notes));
  expect(builtNoteId).toBeGreaterThan(0);
});
