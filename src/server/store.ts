import type postgres from "postgres";
import {
  canonical,
  kinds,
  validateRow,
  type Kind,
  type Operation,
  type Row,
  type ShareRole,
} from "../shared/model";
import type { Database } from "../db/connection";

export class AppError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}
export const tables: Record<Kind, string> = {
  entry: "tracking_entries",
  schedule: "tracking_schedules",
  checklist: "tracking_checklists",
  settings: "tracking_settings",
  fast: "tracking_fasts",
};
type SQL = postgres.Sql | postgres.TransactionSql;
export type RowFilter =
  { day: string } | { from: string; to: string; category?: string };
export async function readRows(
  sql: SQL,
  userId: string,
  filter?: RowFilter,
): Promise<Row[]> {
  const rows: Row[] = [];
  for (const kind of kinds) {
    let predicate = sql`true`;
    if (filter && "day" in filter) {
      if (kind === "fast")
        predicate = sql`(date=${filter.day} OR data->>'endTimestampMs' IS NULL)`;
      else if (kind !== "settings" && kind !== "schedule")
        predicate = sql`date=${filter.day}`;
    } else if (filter) {
      predicate = sql`date >= ${filter.from} AND date <= ${filter.to}`;
      if (filter.category)
        predicate = sql`${predicate} AND category=${filter.category}`;
    }
    const found =
      await sql`SELECT t.id, t.date::text, t.category, t.data, t.revision, cb.email AS "createdByEmail"
        FROM ${sql(tables[kind])} t LEFT JOIN auth_user cb ON cb.id = t.created_by_user_id
        WHERE t.user_id=${userId} AND ${predicate} ORDER BY t.created_at, t.id`;
    rows.push(...found.map((row) => ({ ...row, kind }) as Row));
  }
  return rows;
}
/** The tracker's timezone from its settings, if it has any yet. */
export async function readTimezone(
  database: Database,
  userId: string,
): Promise<string | undefined> {
  const [row] = await database.client<{ timezone: string | null }[]>`
    SELECT data->>'timezone' AS timezone FROM tracking_settings
    WHERE user_id=${userId} LIMIT 1`;
  return row?.timezone ?? undefined;
}
/** The standing photo-reading notes from the tracker's settings, if any. */
export async function readPhotoNotes(
  database: Database,
  userId: string,
): Promise<string | undefined> {
  const [row] = await database.client<{ notes: string | null }[]>`
    SELECT data->>'photoNotes' AS notes FROM tracking_settings
    WHERE user_id=${userId} LIMIT 1`;
  return row?.notes?.trim() || undefined;
}
export async function readSnapshot(
  database: Database,
  userId: string,
  filter?: RowFilter,
): Promise<Row[]> {
  const result = await database.client.begin(
    "isolation level repeatable read read only",
    (sql) => readRows(sql, userId, filter),
  );
  return result as Row[];
}
export async function applyOperations(
  sql: postgres.TransactionSql,
  userId: string,
  operations: Operation[],
  // Who is actually performing this write — an editor acting on userId's
  // tracker via editor-role sharing, or undefined/userId for a self-write.
  // Only stamped on newly inserted rows; edits never change who "added" one.
  authorUserId?: string,
) {
  const createdBy =
    authorUserId && authorUserId !== userId ? authorUserId : null;
  // The same lock serializes commits, imports and account deletion across pods.
  await sql`SELECT pg_advisory_xact_lock(hashtextextended(${userId},0))`;
  try {
    let pending: Row[] = [];
    async function flushInserts() {
      if (!pending.length) return;
      const kind = pending[0].kind;
      await sql`INSERT INTO ${sql(tables[kind])} ${sql(
        pending.map((row) => ({
          id: row.id,
          user_id: userId,
          date: row.date,
          category: row.category,
          data: JSON.stringify(row.data),
          created_by_user_id: createdBy,
        })),
        "id",
        "user_id",
        "date",
        "category",
        "data",
        "created_by_user_id",
      )}`;
      pending = [];
    }
    const seen = new Set<string>();
    for (const operation of operations) {
      const kind =
        operation.action === "put" ? operation.row.kind : operation.kind;
      const id = operation.action === "put" ? operation.row.id : operation.id;
      if (seen.has(`${kind}:${id}`))
        throw new AppError(
          400,
          "DUPLICATE_OPERATION",
          "A record may only be changed once per request",
        );
      seen.add(`${kind}:${id}`);
      if (
        pending.length &&
        (pending[0].kind !== kind ||
          pending.length >= 1000 ||
          operation.action === "delete" ||
          operation.row.revision !== 0)
      )
        await flushInserts();
      if (operation.action === "delete") {
        const result =
          await sql`DELETE FROM ${sql(tables[kind])} WHERE id=${id} AND user_id=${userId} AND revision=${operation.revision} RETURNING id`;
        if (!result.length)
          throw new AppError(
            409,
            "CONFLICT",
            "This record changed on another device. Reload and review your changes.",
          );
      } else {
        const row = validateRow(operation.row);
        if (row.revision === 0) {
          pending.push(row);
        } else {
          // A schedule never changes what it is (pill, activity, meal): an
          // out-of-date app that doesn't know meals would otherwise save one
          // back as a pill. It gets the reload-and-review conflict instead.
          const sameCategory =
            kind === "schedule" ? sql`AND category=${row.category}` : sql``;
          const result =
            await sql`UPDATE ${sql(tables[kind])} SET date=${row.date}, category=${row.category}, data=${JSON.stringify(row.data)}::jsonb, revision=revision+1, updated_at=now() WHERE id=${id} AND user_id=${userId} AND revision=${row.revision} ${sameCategory} RETURNING id`;
          if (!result.length)
            throw new AppError(
              409,
              "CONFLICT",
              "This record changed on another device. Reload and review your changes.",
            );
        }
      }
    }
    await flushInserts();
  } catch (error) {
    if (
      error instanceof Error &&
      "constraint_name" in error &&
      error.constraint_name === "tracker_storage_limit"
    )
      throw new AppError(
        413,
        "STORAGE_LIMIT",
        "Your tracker is limited to 50,000 records and 5 MiB of data. Export and remove records before adding more.",
      );
    throw error;
  }
  // Checklist references are namespaced by this user, just like row IDs.
  // Missing references are allowed because markers outlive deleted records.
}
export type Share = {
  userId: string;
  email: string;
  name: string;
  role: ShareRole;
  createdAt: Date;
};
export async function listShares(
  database: Database,
  userId: string,
): Promise<{ sharedByMe: Share[]; sharedWithMe: Share[] }> {
  const [sharedByMe, sharedWithMe] = await Promise.all([
    database.client`
      SELECT viewer_user_id AS "userId", u.email, u.name, s.role, s.created_at AS "createdAt"
      FROM tracking_shares s JOIN auth_user u ON u.id = s.viewer_user_id
      WHERE s.owner_user_id=${userId} ORDER BY s.created_at`,
    database.client`
      SELECT owner_user_id AS "userId", u.email, u.name, s.role, s.created_at AS "createdAt"
      FROM tracking_shares s JOIN auth_user u ON u.id = s.owner_user_id
      WHERE s.viewer_user_id=${userId} ORDER BY s.created_at`,
  ]);
  return {
    sharedByMe: sharedByMe as unknown as Share[],
    sharedWithMe: sharedWithMe as unknown as Share[],
  };
}
export async function addShare(
  database: Database,
  ownerUserId: string,
  viewerEmail: string,
  role: ShareRole = "viewer",
) {
  const [viewer] =
    await database.client`SELECT id FROM auth_user WHERE email=${viewerEmail.toLowerCase()}`;
  if (!viewer)
    throw new AppError(
      404,
      "NOT_FOUND",
      "No account found with that email address",
    );
  if (viewer.id === ownerUserId)
    throw new AppError(
      400,
      "VALIDATION",
      "You can't share your tracker with yourself",
    );
  // Upsert so re-sharing an existing viewer with a different role (promote
  // to editor, demote back to viewer) just changes their role in place.
  await database.client`
    INSERT INTO tracking_shares (owner_user_id, viewer_user_id, role)
    VALUES (${ownerUserId}, ${viewer.id}, ${role})
    ON CONFLICT (owner_user_id, viewer_user_id) DO UPDATE SET role=${role}`;
}
export async function removeShare(
  database: Database,
  ownerUserId: string,
  viewerUserId: string,
) {
  await database.client`
    DELETE FROM tracking_shares
    WHERE owner_user_id=${ownerUserId} AND viewer_user_id=${viewerUserId}`;
}
async function findShare(
  database: Database,
  ownerUserId: string,
  viewerUserId: string,
): Promise<{ role: ShareRole } | undefined> {
  const [share] = await database.client`
      SELECT role FROM tracking_shares
      WHERE owner_user_id=${ownerUserId} AND viewer_user_id=${viewerUserId}`;
  return share as { role: ShareRole } | undefined;
}
// Granted by editor-role sharing: add, edit and delete entries only — never
// settings or an active fast, both of which stay owner-only.
export async function requireEditorShare(
  database: Database,
  ownerUserId: string,
  viewerUserId: string,
) {
  const share = await findShare(database, ownerUserId, viewerUserId);
  if (share?.role !== "editor")
    throw new AppError(
      403,
      "FORBIDDEN",
      "You don't have permission to add entries to this Timeline",
    );
}
// Entries/fasts for the days themselves, settings for the timezone and
// fasting goal they were logged against, schedules so a shared Timeline
// can show — and an editor can manage — the owner's recurring
// pills/activities, and checklists so it can show which of those are
// already done or skipped today (the Upcoming card's done/failed state).
export const SHARED_KINDS: Kind[] = [
  "entry",
  "fast",
  "settings",
  "schedule",
  "checklist",
];
export async function readSharedRows(
  database: Database,
  ownerUserId: string,
  viewerUserId: string,
): Promise<Row[]> {
  const share = await findShare(database, ownerUserId, viewerUserId);
  if (!share)
    throw new AppError(
      403,
      "FORBIDDEN",
      "This account hasn't shared their tracker with you",
    );
  return database.client.begin(
    "isolation level repeatable read read only",
    async (sql) => {
      const rows: Row[] = [];
      for (const kind of SHARED_KINDS) {
        const found =
          await sql`SELECT t.id, t.date::text, t.category, t.data, t.revision, cb.email AS "createdByEmail"
            FROM ${sql(tables[kind])} t LEFT JOIN auth_user cb ON cb.id = t.created_by_user_id
            WHERE t.user_id=${ownerUserId} ORDER BY t.created_at, t.id`;
        rows.push(...found.map((row) => ({ ...row, kind }) as Row));
      }
      return rows;
    },
  ) as Promise<Row[]>;
}
export function fingerprint(value: unknown): string {
  return new Bun.CryptoHasher("sha256").update(canonical(value)).digest("hex");
}
export async function writeOnce(
  database: Database,
  userId: string,
  key: string,
  body: unknown,
  work: (sql: postgres.TransactionSql) => Promise<void>,
): Promise<{ rows: Row[] }> {
  const result = await database.client.begin(async (sql) => {
    await sql`SELECT pg_advisory_xact_lock(hashtextextended(${userId},0))`;
    const hash = fingerprint(body);
    const [receipt] =
      await sql`SELECT hash FROM mutation_receipts WHERE user_id=${userId} AND key=${key}`;
    if (receipt && receipt.hash !== hash)
      throw new AppError(
        409,
        "IDEMPOTENCY_CONFLICT",
        "This request key was already used for a different operation",
      );
    if (!receipt) {
      await work(sql);
      await sql`INSERT INTO mutation_receipts (user_id,key,hash) VALUES (${userId},${key},${hash})`;
    }
    return { rows: await readRows(sql, userId) };
  });
  return result as { rows: Row[] };
}

export type PhotoUpload = { image: string; mediaType: string };
/**
 * Keeps photos with food entries: every photo goes with every entry listed
 * (photos read together can become several meals). Retries with the same
 * key are no-ops, like other writes.
 */
export async function savePhotos(
  database: Database,
  userId: string,
  key: string,
  body: { entryIds: string[]; images: PhotoUpload[] },
  limits: { perEntry: number; perUser: number },
): Promise<{ saved: number }> {
  return database.client.begin(async (sql) => {
    await sql`SELECT pg_advisory_xact_lock(hashtextextended(${userId},0))`;
    const hash = fingerprint({ route: "photos", ...body });
    const [receipt] =
      await sql`SELECT hash FROM mutation_receipts WHERE user_id=${userId} AND key=${key}`;
    if (receipt && receipt.hash !== hash)
      throw new AppError(
        409,
        "IDEMPOTENCY_CONFLICT",
        "This request key was already used for a different operation",
      );
    if (receipt) return { saved: 0 };
    const found = await sql<{ id: string }[]>`
      SELECT id FROM tracking_entries
      WHERE user_id=${userId} AND id IN ${sql(body.entryIds)}
        AND category IN ('food','medical')`;
    if (found.length !== new Set(body.entryIds).size)
      throw new AppError(404, "NOT_FOUND", "That entry no longer exists.");
    const counts = await sql<{ entry_id: string; count: number }[]>`
      SELECT entry_id, count(*)::int AS count FROM tracking_entry_photos
      WHERE user_id=${userId} AND entry_id IN ${sql(body.entryIds)}
      GROUP BY entry_id`;
    if (
      counts.some(({ count }) => count + body.images.length > limits.perEntry)
    )
      throw new AppError(
        422,
        "TOO_MANY_PHOTOS",
        `An entry can keep up to ${limits.perEntry} photos.`,
      );
    const [{ total }] = await sql<{ total: number }[]>`
      SELECT count(*)::int AS total FROM tracking_entry_photos WHERE user_id=${userId}`;
    const adding = body.images.length * new Set(body.entryIds).size;
    if (total + adding > limits.perUser)
      throw new AppError(
        422,
        "TOO_MANY_PHOTOS",
        "This account has reached its limit of kept photos.",
      );
    for (const entryId of new Set(body.entryIds))
      for (const { image, mediaType } of body.images)
        // clock_timestamp, not now(): photos saved together keep their order.
        await sql`INSERT INTO tracking_entry_photos (id, user_id, entry_id, media_type, data, created_at)
          VALUES (${crypto.randomUUID()}, ${userId}, ${entryId}, ${mediaType}, ${Buffer.from(image, "base64")}, clock_timestamp())`;
    await sql`INSERT INTO mutation_receipts (user_id,key,hash) VALUES (${userId},${key},${hash})`;
    return { saved: adding };
  }) as Promise<{ saved: number }>;
}
/** The photos kept with one of this account's entries, oldest first. */
export async function listPhotos(
  database: Database,
  userId: string,
  entryId: string,
): Promise<{ id: string; mediaType: string; image: string }[]> {
  const rows = await database.client<
    { id: string; media_type: string; data: Buffer }[]
  >`SELECT id, media_type, data FROM tracking_entry_photos
    WHERE user_id=${userId} AND entry_id=${entryId}
    ORDER BY created_at, id`;
  return rows.map((row) => ({
    id: row.id,
    mediaType: row.media_type,
    image: Buffer.from(row.data).toString("base64"),
  }));
}
/** Keeps photos with one of this account's recurring pills. */
export async function saveSchedulePhotos(
  database: Database,
  userId: string,
  key: string,
  body: { scheduleId: string; images: PhotoUpload[] },
  limits: { perSchedule: number; perUser: number },
): Promise<{ saved: number }> {
  return database.client.begin(async (sql) => {
    await sql`SELECT pg_advisory_xact_lock(hashtextextended(${userId},0))`;
    const hash = fingerprint({ route: "pill-photos", ...body });
    const [receipt] =
      await sql`SELECT hash FROM mutation_receipts WHERE user_id=${userId} AND key=${key}`;
    if (receipt && receipt.hash !== hash)
      throw new AppError(
        409,
        "IDEMPOTENCY_CONFLICT",
        "This request key was already used for a different operation",
      );
    if (receipt) return { saved: 0 };
    const [found] = await sql<{ id: string }[]>`
      SELECT id FROM tracking_schedules
      WHERE user_id=${userId} AND id=${body.scheduleId} AND category='supplements'`;
    if (!found)
      throw new AppError(404, "NOT_FOUND", "That pill no longer exists.");
    const [{ count }] = await sql<{ count: number }[]>`
      SELECT count(*)::int AS count FROM tracking_schedule_photos
      WHERE user_id=${userId} AND schedule_id=${body.scheduleId}`;
    if (count + body.images.length > limits.perSchedule)
      throw new AppError(
        422,
        "TOO_MANY_PHOTOS",
        `A pill can keep up to ${limits.perSchedule} photos.`,
      );
    const [{ total }] = await sql<{ total: number }[]>`
      SELECT count(*)::int AS total FROM tracking_schedule_photos WHERE user_id=${userId}`;
    if (total + body.images.length > limits.perUser)
      throw new AppError(
        422,
        "TOO_MANY_PHOTOS",
        "This account has reached its limit of pill photos.",
      );
    for (const { image, mediaType } of body.images)
      await sql`INSERT INTO tracking_schedule_photos (id, user_id, schedule_id, media_type, data, created_at)
        VALUES (${crypto.randomUUID()}, ${userId}, ${body.scheduleId}, ${mediaType}, ${Buffer.from(image, "base64")}, clock_timestamp())`;
    await sql`INSERT INTO mutation_receipts (user_id,key,hash) VALUES (${userId},${key},${hash})`;
    return { saved: body.images.length };
  }) as Promise<{ saved: number }>;
}
/** The photos kept with one of this account's pills, oldest first. */
export async function listSchedulePhotos(
  database: Database,
  userId: string,
  scheduleId: string,
): Promise<{ id: string; mediaType: string; image: string }[]> {
  const rows = await database.client<
    { id: string; media_type: string; data: Buffer }[]
  >`SELECT id, media_type, data FROM tracking_schedule_photos
    WHERE user_id=${userId} AND schedule_id=${scheduleId}
    ORDER BY created_at, id`;
  return rows.map((row) => ({
    id: row.id,
    mediaType: row.media_type,
    image: Buffer.from(row.data).toString("base64"),
  }));
}
/** How many photos each of this account's pills has (only those with any). */
export async function countSchedulePhotos(
  database: Database,
  userId: string,
): Promise<Record<string, number>> {
  const rows = await database.client<
    { schedule_id: string; count: number }[]
  >`SELECT schedule_id, count(*)::int AS count FROM tracking_schedule_photos
    WHERE user_id=${userId} GROUP BY schedule_id`;
  return Object.fromEntries(rows.map((row) => [row.schedule_id, row.count]));
}
/** Removes one pill photo; removing one that's already gone is fine. */
export async function deleteSchedulePhoto(
  database: Database,
  userId: string,
  id: string,
): Promise<void> {
  await database.client`DELETE FROM tracking_schedule_photos WHERE user_id=${userId} AND id=${id}`;
}
/** How many photos each of this account's visit entries keeps. */
export async function countVisitPhotos(
  database: Database,
  userId: string,
): Promise<Record<string, number>> {
  const rows = await database.client<{ entry_id: string; count: number }[]>`
    SELECT p.entry_id, count(*)::int AS count
    FROM tracking_entry_photos p
    JOIN tracking_entries e ON e.user_id=p.user_id AND e.id=p.entry_id
    WHERE p.user_id=${userId} AND e.category='medical'
    GROUP BY p.entry_id`;
  return Object.fromEntries(rows.map((row) => [row.entry_id, row.count]));
}
/** Removes one kept photo; removing one that's already gone is fine. */
export async function deletePhoto(
  database: Database,
  userId: string,
  id: string,
): Promise<void> {
  await database.client`DELETE FROM tracking_entry_photos WHERE user_id=${userId} AND id=${id}`;
}
