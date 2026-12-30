export const REQUEST_BODY_BYTES = 4 * 1024 * 1024;
// 5 MiB of stored JSON plus metadata for 50,000 rows fits below 16 MiB.
// This includes the import envelope, not just the uploaded file.
export const IMPORT_BODY_BYTES = 16 * 1024 * 1024;
export const IMPORT_FILE_BYTES = IMPORT_BODY_BYTES - 1024;
export const isImportPath = (path: string) =>
  path === "/api/v1/import" || path === "/api/v1/import/preview";
// A short note sent with screenshots or photos to guide the reader.
export const MAX_READER_NOTE = 200;
// Photos kept with food entries: a shrunk copy each (base64 text size),
// a few per entry, and a generous cap per account.
export const MAX_PHOTO_TEXT = 700_000;
export const MAX_PHOTOS_PER_ENTRY = 10;
export const MAX_PHOTOS_PER_USER = 3000;

/** Standing notes for the photo reader, kept in Settings. */
export const MAX_PHOTO_NOTES = 1000;
// Photos kept with a recurring pill (its bottle, its label).
export const MAX_PHOTOS_PER_PILL = 5;
export const MAX_PILL_PHOTOS_PER_USER = 500;
// Next steps read from a visit's papers, kept with the ⛑️ Visit entry.
export const MAX_NEXT_STEPS = 12;
export const MAX_NEXT_STEP_TEXT = 300;
