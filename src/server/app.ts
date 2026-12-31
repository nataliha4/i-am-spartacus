import { getIPFromHeader, isValidIP } from "@better-auth/core/utils/ip";
import { securityHeaders } from "./security-headers";
import { MemoryLimiter, consumeBudget } from "./rate-limits";
import { cacheReadiness } from "./readiness";
import { Hono } from "hono";
import { BodyReader, ConcurrencyGate } from "./request-body";
import {
  screenshotReaderFromEnv,
  screenshotRequestSchema,
  type ReadScreenshot,
} from "./screenshot";
import { type ReadVisitPapers, visitReaderFromEnv } from "./visit-papers";
import {
  IMPORT_BODY_BYTES,
  MAX_PHOTO_TEXT,
  MAX_PHOTOS_PER_ENTRY,
  MAX_PHOTOS_PER_USER,
  MAX_PHOTOS_PER_PILL,
  MAX_PILL_PHOTOS_PER_USER,
  REQUEST_BODY_BYTES,
  isImportPath,
} from "../shared/limits";
import { z } from "zod";
import { readMigrationFiles } from "drizzle-orm/migrator";
import type { Database } from "../db/connection";
import { createAuth } from "./auth";
import { policyPage } from "./policy";
import {
  JsonDepthError,
  commitSchema,
  defaults,
  formatIssues,
  settingsSchema,
  SHARED_EDITABLE_SETTINGS,
  shareRoles,
  typicalSymptomsSchema,
  validateRow,
} from "../shared/model";
import { prepareImport } from "../shared/import";
import {
  AppError,
  SHARED_KINDS,
  addShare,
  applyOperations,
  fingerprint,
  listShares,
  readRows,
  requireEditorShare,
  readSharedRows,
  readSnapshot,
  removeShare,
  readTimezone,
  readPhotoNotes,
  savePhotos,
  listPhotos,
  deletePhoto,
  countVisitPhotos,
  saveSchedulePhotos,
  listSchedulePhotos,
  countSchedulePhotos,
  deleteSchedulePhoto,
  writeOnce,
} from "./store";

type Variables = {
  userId: string;
  requestId: string;
  clientIP: string;
  sessionCreatedAt: Date;
};
const importSchema = z
  .object({ file: z.unknown(), timezone: settingsSchema.shape.timezone })
  .strict();
export function createApp(
  database: Database,
  {
    readScreenshot = screenshotReaderFromEnv(),
    readVisitPapers = visitReaderFromEnv(),
  }: {
    readScreenshot?: ReadScreenshot;
    readVisitPapers?: ReadVisitPapers;
  } = {},
) {
  const auth = createAuth(database);
  const expectedMigrations = readMigrationFiles({
    migrationsFolder: "drizzle",
  });
  const app = new Hono<{
    Variables: Variables;
    Bindings: { clientIP?: string | null };
  }>();
  app.use("*", async (c, next) => {
    const start = performance.now();
    const requestId = crypto.randomUUID();
    c.set("requestId", requestId);
    c.header("X-Request-ID", requestId);
    for (const [key, value] of securityHeaders()) c.header(key, value);
    if (c.req.path.startsWith("/api/")) c.header("Cache-Control", "no-store");
    await next();
    if (process.env.NODE_ENV !== "test")
      console.info(
        JSON.stringify({
          requestId,
          method: c.req.method,
          route: c.req.path.replace(/[0-9a-f-]{36}/g, ":id"),
          status: c.res.status,
          durationMs: Math.round(performance.now() - start),
        }),
      );
  });
  const admission = new MemoryLimiter();
  let inFlight = 0;
  app.use("/api/*", async (c, next) => {
    const ip =
      c.env?.clientIP && getIPFromHeader(c.env.clientIP, { ipv6Subnet: 64 });
    if (!ip || !isValidIP(ip))
      throw new AppError(
        400,
        "CLIENT_IP_UNAVAILABLE",
        "A verified client address is required",
      );
    c.set("clientIP", ip);
    // Once globally saturated, allocate no new IP entries. Throttled IPs
    // still never spend the shared budget. The map stays bounded under churn.
    const retry =
      admission.retryAfter("global", 1200) ||
      admission.consume(`ip:${ip}`, 120, 60000) ||
      admission.consume("global", 1200, 60000);
    if (retry || inFlight >= 20) {
      c.header("Retry-After", String(retry || 1));
      throw new AppError(
        429,
        "RATE_LIMITED",
        "Too many requests. Please try again shortly.",
      );
    }
    inFlight++;
    try {
      await next();
    } finally {
      inFlight--;
    }
  });
  const bodyReader = new BodyReader();
  // Unauthenticated sign-in traffic gets its own capacity so slow bodies
  // cannot starve signed-in users' writes, which share the reader above.
  const authBodyReader = new BodyReader();
  const imports = new ConcurrencyGate(2, 1);
  // No admin, password signup, or password recovery routes are exposed by the web application.
  const authPaths = new Set([
    "/sign-in/email",
    "/sign-in/social",
    "/callback/google",
    "/sign-out",
    "/get-session",
    "/change-password",
  ]);
  app.all("/api/auth/*", async (c) => {
    // Route and origin are settled before any body is accepted, so unknown
    // paths and cross-origin posts never occupy a read slot.
    if (!authPaths.has(c.req.path.slice("/api/auth".length)))
      return c.json(
        { error: { code: "NOT_FOUND", message: "Not found" } },
        404,
      );
    if (
      !["GET", "HEAD", "OPTIONS"].includes(c.req.method) &&
      c.req.header("origin") !== new URL(process.env.BETTER_AUTH_URL!).origin
    )
      throw new AppError(
        403,
        "INVALID_ORIGIN",
        "Request origin is not allowed",
      );
    c.req.raw = await authBodyReader.read(
      c.req.raw,
      c.get("clientIP"),
      REQUEST_BODY_BYTES,
    );
    const clientIP = c.get("clientIP");
    if (!clientIP || !isValidIP(clientIP))
      throw new AppError(
        400,
        "CLIENT_IP_UNAVAILABLE",
        "A verified client address is required",
      );
    const headers = new Headers(c.req.raw.headers);
    headers.delete("x-internal-client-ip");
    headers.set("x-spartacus-client-ip", clientIP);
    if (c.req.path === "/api/auth/sign-in/social" && c.req.method === "POST") {
      if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET)
        throw new AppError(
          503,
          "SIGN_IN_UNAVAILABLE",
          "Google sign-in is not configured yet. Please contact the operator.",
        );
      // Exclude native idToken login and caller-selected scopes/parameters.
      // Google must always use the browser state-cookie + PKCE flow.
      const body = z
        .object({
          provider: z.literal("google"),
          callbackURL: z.literal("/"),
          errorCallbackURL: z.literal("/").optional(),
        })
        .strict()
        .parse(await c.req.json());
      return auth.handler(
        new Request(c.req.url, {
          method: "POST",
          headers,
          body: JSON.stringify(body),
        }),
      );
    }
    return auth.handler(new Request(c.req.raw, { headers }));
  });
  app.use("/api/v1/*", async (c, next) => {
    const headers = new Headers(c.req.raw.headers);
    headers.set("x-spartacus-client-ip", c.get("clientIP"));
    headers.delete("x-internal-client-ip");
    const session = await auth.api.getSession({ headers });
    if (!session)
      throw new AppError(401, "UNAUTHENTICATED", "Please sign in again.");
    c.set("userId", session.user.id);
    c.set("sessionCreatedAt", session.session.createdAt);
    const allowed = await consumeBudget(
      database,
      `session:${session.session.id}`,
      120,
    );
    const expensive = [
      "/api/v1/import",
      "/api/v1/import/preview",
      "/api/v1/export",
      "/api/v1/state",
      "/api/v1/history",
      "/api/v1/account/delete",
    ].includes(c.req.path);
    if (
      !allowed ||
      (expensive &&
        (!(await consumeBudget(
          database,
          `transfer-ip:${c.get("clientIP")}`,
          30,
        )) ||
          !(await consumeBudget(database, `transfer:${session.user.id}`, 10))))
    ) {
      c.header("Retry-After", "60");
      throw new AppError(
        429,
        "RATE_LIMITED",
        "Too many requests. Please wait a minute and retry.",
      );
    }
    if (!["GET", "HEAD", "OPTIONS"].includes(c.req.method)) {
      if (
        c.req.header("origin") !== new URL(process.env.BETTER_AUTH_URL!).origin
      )
        throw new AppError(
          403,
          "INVALID_ORIGIN",
          "Request origin is not allowed",
        );
      if (!c.req.header("content-type")?.startsWith("application/json"))
        throw new AppError(415, "CONTENT_TYPE", "JSON is required");
    }
    await next();
  });
  // Authenticate and validate the origin before accepting larger import bodies.
  app.use("/api/v1/*", async (c, next) => {
    const importing = isImportPath(c.req.path) && c.req.method === "POST";
    let release: (() => void) | undefined;
    try {
      if (importing) release = imports.acquire(c.get("userId"));
      c.req.raw = await bodyReader.read(
        c.req.raw,
        c.get("clientIP"),
        importing ? IMPORT_BODY_BYTES : REQUEST_BODY_BYTES,
      );
      await next();
    } finally {
      release?.();
    }
  });
  app.get("/privacy", (c) => policyPage(c.req.path));
  app.get("/terms", (c) => policyPage(c.req.path));
  app.post("/api/v1/account/delete", async (c) => {
    z.object({ confirmation: z.literal("DELETE") })
      .strict()
      .parse(await c.req.json());
    if (Date.now() - c.get("sessionCreatedAt").getTime() > 10 * 60 * 1000)
      throw new AppError(
        403,
        "REAUTH_REQUIRED",
        "Sign out and sign in again, then confirm deletion within 10 minutes.",
      );
    const userId = c.get("userId");
    await database.client.begin(async (sql) => {
      await sql`SELECT pg_advisory_xact_lock(hashtextextended(${userId},0))`;
      await sql`DELETE FROM request_buckets WHERE key=${`transfer:${userId}`}
        OR key IN (SELECT 'session:' || id FROM auth_session WHERE user_id=${userId})`;
      await sql`DELETE FROM auth_verification WHERE identifier LIKE 'reset-password:%' AND value=${userId}`;
      await sql`DELETE FROM auth_user WHERE id=${userId}`;
    });
    // All server sessions are gone; clear the browser cookie as well.
    const signedOut = await auth.api.signOut({
      headers: c.req.raw.headers,
      asResponse: true,
    });
    for (const cookie of signedOut.headers.getSetCookie())
      c.header("Set-Cookie", cookie, { append: true });
    return c.json({ deleted: true });
  });
  // One DB round-trip, coalesced and limited to once per five seconds.
  const readiness = cacheReadiness(async () => {
    const applied = await database.client`
      SELECT id,hash FROM app_schema_migrations
      UNION ALL SELECT 0,'' FROM auth_user, tracking_entries, tracking_schedules,
        tracking_checklists, tracking_settings, tracking_fasts, tracking_shares,
        tracking_entry_photos, tracking_schedule_photos, request_buckets
        WHERE false
      ORDER BY id`;
    return expectedMigrations.some(
      (migration, id) =>
        applied[id]?.id !== id || applied[id]?.hash !== migration.hash,
    )
      ? "migration_required"
      : "ready";
  });
  app.get("/health/live", (c) => {
    c.header("Cache-Control", "no-store");
    return c.json({ status: "ok" });
  });
  app.get("/health/ready", async (c) => {
    c.header("Cache-Control", "no-store");
    const status = await readiness();
    return c.json({ status }, status === "ready" ? 200 : 503);
  });
  app.get("/api/v1/state", async (c) =>
    c.json({ rows: await readSnapshot(database, c.get("userId")) }),
  );
  app.get("/api/v1/shares", async (c) =>
    c.json(await listShares(database, c.get("userId"))),
  );
  app.post("/api/v1/shares", async (c) => {
    const body = z
      .object({ email: z.email(), role: z.enum(shareRoles).optional() })
      .strict()
      .parse(await c.req.json());
    await addShare(database, c.get("userId"), body.email, body.role);
    return c.json(await listShares(database, c.get("userId")));
  });
  app.post("/api/v1/shares/remove", async (c) => {
    const body = z
      .object({ viewerUserId: z.string().min(1) })
      .strict()
      .parse(await c.req.json());
    await removeShare(database, c.get("userId"), body.viewerUserId);
    return c.json(await listShares(database, c.get("userId")));
  });
  app.get("/api/v1/shared/:ownerUserId/state", async (c) =>
    c.json({
      rows: await readSharedRows(
        database,
        c.req.param("ownerUserId"),
        c.get("userId"),
      ),
    }),
  );
  app.get("/api/v1/features", (c) =>
    c.json({
      screenshotImport: Boolean(readScreenshot),
      visitReading: Boolean(readVisitPapers),
    }),
  );
  // Reads readings out of a screenshot for an editor of someone's shared
  // Timeline. Nothing is saved: the editor reviews the readings and saves
  // them through the shared-commit route below.
  const screenshotReads = new ConcurrencyGate(4, 1);
  const screenshotBudget = new MemoryLimiter();
  // Reads the food in a photo for one's own account (food only, for now).
  // Nothing is saved: the person reviews and adds through /commit.
  app.post("/api/v1/screenshot", async (c) => {
    if (!readScreenshot)
      throw new AppError(
        503,
        "NOT_CONFIGURED",
        "Reading photos isn't set up on this server.",
      );
    const userId = c.get("userId");
    const request = screenshotRequestSchema.parse(await c.req.json());
    const retry = screenshotBudget.consume(
      `screenshot:${userId}`,
      30,
      60 * 60 * 1000,
    );
    if (retry) {
      c.header("Retry-After", String(retry));
      throw new AppError(
        429,
        "RATE_LIMITED",
        "That's a lot of photos for one hour. Please try again later.",
      );
    }
    const release = screenshotReads.acquire(userId);
    try {
      const photoNotes = await readPhotoNotes(database, userId);
      return c.json({
        readings: await readScreenshot({
          ...request,
          foodOnly: !request.all,
          timezone: await readTimezone(database, userId),
          photoNotes,
        }),
        usedPhotoNotes: Boolean(photoNotes),
      });
    } finally {
      release();
    }
  });
  app.post("/api/v1/shared/:ownerUserId/screenshot", async (c) => {
    if (!readScreenshot)
      throw new AppError(
        503,
        "NOT_CONFIGURED",
        "Reading screenshots isn't set up on this server.",
      );
    const viewerUserId = c.get("userId");
    await requireEditorShare(
      database,
      c.req.param("ownerUserId"),
      viewerUserId,
    );
    const request = screenshotRequestSchema.parse(await c.req.json());
    const retry = screenshotBudget.consume(
      `screenshot:${viewerUserId}`,
      30,
      60 * 60 * 1000,
    );
    if (retry) {
      c.header("Retry-After", String(retry));
      throw new AppError(
        429,
        "RATE_LIMITED",
        "That's a lot of screenshots for one hour. Please try again later.",
      );
    }
    const release = screenshotReads.acquire(viewerUserId);
    try {
      return c.json({
        readings: await readScreenshot({
          ...request,
          timezone: await readTimezone(database, c.req.param("ownerUserId")),
        }),
      });
    } finally {
      release();
    }
  });
  // Photos kept with one's own food and visit entries, to look at again.
  const photoSchema = z
    .object({
      image: z
        .string()
        .min(1)
        .max(MAX_PHOTO_TEXT)
        .regex(/^[A-Za-z0-9+/]+={0,2}$/),
      mediaType: z.enum(["image/jpeg", "image/png", "image/webp"]),
    })
    .strict();
  app.post("/api/v1/photos", async (c) => {
    const body = z
      .object({
        entryIds: z.array(z.uuid()).min(1).max(5),
        images: z.array(photoSchema).min(1).max(5),
      })
      .strict()
      .refine(
        ({ images }) =>
          images.reduce((total, { image }) => total + image.length, 0) <=
          3_500_000,
        "The photos are too large together",
      )
      .parse(await c.req.json());
    const key = z.uuid().parse(c.req.header("idempotency-key"));
    return c.json(
      await savePhotos(database, c.get("userId"), key, body, {
        perEntry: MAX_PHOTOS_PER_ENTRY,
        perUser: MAX_PHOTOS_PER_USER,
      }),
    );
  });
  // Reads the photos kept with one of one's own ⛑️ Visit entries for the
  // next steps they set out. Nothing is saved here: the client saves the
  // steps with the entry through /commit.
  app.post("/api/v1/visits/next-steps", async (c) => {
    if (!readVisitPapers)
      throw new AppError(
        503,
        "NOT_CONFIGURED",
        "Reading visit papers isn't set up on this server.",
      );
    const userId = c.get("userId");
    const { entryId } = z
      .object({ entryId: z.uuid() })
      .strict()
      .parse(await c.req.json());
    const [visit] = await database.client<{ event: string }[]>`
      SELECT data->>'event' AS event FROM tracking_entries
      WHERE user_id=${userId} AND id=${entryId} AND category='medical'`;
    if (!visit)
      throw new AppError(404, "NOT_FOUND", "That visit no longer exists.");
    const photos = await listPhotos(database, userId, entryId);
    if (photos.length === 0)
      throw new AppError(
        422,
        "NO_PHOTOS",
        "This visit has no photos to read yet.",
      );
    const retry = screenshotBudget.consume(
      `screenshot:${userId}`,
      30,
      60 * 60 * 1000,
    );
    if (retry) {
      c.header("Retry-After", String(retry));
      throw new AppError(
        429,
        "RATE_LIMITED",
        "That's a lot of photos for one hour. Please try again later.",
      );
    }
    const release = screenshotReads.acquire(userId);
    try {
      return c.json({
        steps: await readVisitPapers({
          images: photos.map(({ image, mediaType }) => ({ image, mediaType })),
          visit: visit.event,
        }),
      });
    } finally {
      release();
    }
  });
  app.get("/api/v1/visit-photo-counts", async (c) =>
    c.json({ counts: await countVisitPhotos(database, c.get("userId")) }),
  );
  app.get("/api/v1/photos", async (c) => {
    const entryId = z.uuid().parse(c.req.query("entryId"));
    return c.json({
      photos: await listPhotos(database, c.get("userId"), entryId),
    });
  });
  app.post("/api/v1/photos/delete", async (c) => {
    const { id } = z
      .object({ id: z.uuid() })
      .strict()
      .parse(await c.req.json());
    await deletePhoto(database, c.get("userId"), id);
    return c.json({ deleted: true });
  });
  // Photos of one's own recurring pills, to show a doctor.
  app.post("/api/v1/pill-photos", async (c) => {
    const body = z
      .object({
        scheduleId: z.uuid(),
        images: z.array(photoSchema).min(1).max(MAX_PHOTOS_PER_PILL),
      })
      .strict()
      .refine(
        ({ images }) =>
          images.reduce((total, { image }) => total + image.length, 0) <=
          3_500_000,
        "The photos are too large together",
      )
      .parse(await c.req.json());
    const key = z.uuid().parse(c.req.header("idempotency-key"));
    return c.json(
      await saveSchedulePhotos(database, c.get("userId"), key, body, {
        perSchedule: MAX_PHOTOS_PER_PILL,
        perUser: MAX_PILL_PHOTOS_PER_USER,
      }),
    );
  });
  app.get("/api/v1/pill-photos", async (c) => {
    const scheduleId = c.req.query("scheduleId");
    if (scheduleId === undefined)
      return c.json({
        counts: await countSchedulePhotos(database, c.get("userId")),
      });
    return c.json({
      photos: await listSchedulePhotos(
        database,
        c.get("userId"),
        z.uuid().parse(scheduleId),
      ),
    });
  });
  app.post("/api/v1/pill-photos/delete", async (c) => {
    const { id } = z
      .object({ id: z.uuid() })
      .strict()
      .parse(await c.req.json());
    await deleteSchedulePhoto(database, c.get("userId"), id);
    return c.json({ deleted: true });
  });
  // An editor can keep the owner's list of typical symptoms up to date: only
  // that one field of the owner's settings, never the rest of them.
  app.post("/api/v1/shared/:ownerUserId/typical-symptoms", async (c) => {
    const ownerUserId = c.req.param("ownerUserId");
    const viewerUserId = c.get("userId");
    await requireEditorShare(database, ownerUserId, viewerUserId);
    const { symptoms } = z
      .object({ symptoms: typicalSymptomsSchema })
      .strict()
      .parse(await c.req.json());
    const key = z.uuid().parse(c.req.header("idempotency-key"));
    const { rows } = await writeOnce(
      database,
      ownerUserId,
      key,
      { route: "shared-typical-symptoms", viewerUserId, symptoms },
      async (sql) => {
        const [current] =
          await sql`SELECT id, data, revision FROM tracking_settings WHERE user_id=${ownerUserId}`;
        const row = current
          ? {
              id: String(current.id),
              kind: "settings" as const,
              date: null,
              category: null,
              revision: Number(current.revision),
              data: { ...current.data, typicalSymptoms: symptoms },
            }
          : {
              id: crypto.randomUUID(),
              kind: "settings" as const,
              date: null,
              category: null,
              revision: 0,
              data: { ...defaults, typicalSymptoms: symptoms },
            };
        await applyOperations(
          sql,
          ownerUserId,
          [{ action: "put", row }],
          viewerUserId,
        );
      },
    );
    return c.json({
      rows: rows.filter((row) => SHARED_KINDS.includes(row.kind)),
    });
  });
  app.post("/api/v1/shared/:ownerUserId/commit", async (c) => {
    const ownerUserId = c.req.param("ownerUserId");
    const viewerUserId = c.get("userId");
    await requireEditorShare(database, ownerUserId, viewerUserId);
    const body = commitSchema.parse(await c.req.json());
    const writableSharedKinds = new Set(["entry", "schedule", "checklist"]);
    if (
      body.operations.some((operation) =>
        operation.action === "put"
          ? !writableSharedKinds.has(operation.row.kind) &&
            operation.row.kind !== "settings"
          : !writableSharedKinds.has(operation.kind),
      )
    )
      throw new AppError(
        400,
        "VALIDATION",
        "Only entries, recurring schedules, checklist state and a few settings can be changed on a shared Timeline",
      );
    const key = z.uuid().parse(c.req.header("idempotency-key"));
    const { rows } = await writeOnce(
      database,
      ownerUserId,
      key,
      { route: "shared-commit", viewerUserId, body },
      async (sql) => {
        // A settings change from an editor only ever changes the few fields
        // they may edit (Home cards, typical symptoms); every other setting
        // stays as the owner has it, whatever the request carries.
        const operations = [];
        for (const operation of body.operations) {
          if (operation.action !== "put" || operation.row.kind !== "settings") {
            operations.push(operation);
            continue;
          }
          const [current] =
            await sql`SELECT id, data FROM tracking_settings WHERE user_id=${ownerUserId}`;
          const data: Record<string, unknown> = {
            ...(current ? current.data : defaults),
          };
          const wanted = operation.row.data as Record<string, unknown>;
          for (const field of SHARED_EDITABLE_SETTINGS)
            if (wanted[field] === undefined) delete data[field];
            else data[field] = wanted[field];
          operations.push({
            ...operation,
            row: {
              ...operation.row,
              id: current ? String(current.id) : operation.row.id,
              data: settingsSchema.parse(data),
            },
          } as typeof operation);
        }
        await applyOperations(sql, ownerUserId, operations, viewerUserId);
      },
    );
    return c.json({
      rows: rows.filter((row) => SHARED_KINDS.includes(row.kind)),
    });
  });
  app.get("/api/v1/history", async (c) => {
    const query = z
      .object({
        from: z.iso.date(),
        to: z.iso.date(),
        category: z.string().optional(),
      })
      .parse(c.req.query());
    if (query.from > query.to)
      throw new AppError(
        400,
        "VALIDATION",
        "History start must be on or before its end",
      );
    return c.json({
      rows: await readSnapshot(database, c.get("userId"), query),
    });
  });
  app.get("/api/v1/days/:date", async (c) => {
    const day = z.iso.date().parse(c.req.param("date"));
    return c.json({
      rows: await readSnapshot(database, c.get("userId"), { day }),
    });
  });
  app.post("/api/v1/commit", async (c) => {
    const body = commitSchema.parse(await c.req.json());
    const key = z.uuid().parse(c.req.header("idempotency-key"));
    return c.json(
      await writeOnce(
        database,
        c.get("userId"),
        key,
        { route: "commit", body },
        (sql) => applyOperations(sql, c.get("userId"), body.operations),
      ),
    );
  });
  app.post("/api/v1/fast/start", async (c) => {
    const body = z
      .object({ timezone: settingsSchema.shape.timezone })
      .strict()
      .parse(await c.req.json());
    const key = z.uuid().parse(c.req.header("idempotency-key"));
    return c.json(
      await writeOnce(
        database,
        c.get("userId"),
        key,
        { route: "fast/start", body },
        async (sql) => {
          if (
            !(await readRows(sql, c.get("userId"))).some(
              (row) => row.kind === "settings",
            )
          )
            await applyOperations(sql, c.get("userId"), [
              {
                action: "put",
                row: {
                  id: crypto.randomUUID(),
                  kind: "settings",
                  date: null,
                  category: null,
                  revision: 0,
                  data: { ...defaults, timezone: body.timezone },
                },
              },
            ]);
          const row = validateRow({
            id: crypto.randomUUID(),
            kind: "fast",
            date: null,
            category: null,
            revision: 0,
            data: {
              startTimestampMs: Date.now(),
              endTimestampMs: null,
              timezone: body.timezone,
            },
          });
          await applyOperations(sql, c.get("userId"), [{ action: "put", row }]);
        },
      ),
    );
  });
  app.post("/api/v1/fast/stop", async (c) => {
    const body = z
      .object({ id: z.uuid(), revision: z.number().int().positive() })
      .strict()
      .parse(await c.req.json());
    const key = z.uuid().parse(c.req.header("idempotency-key"));
    return c.json(
      await writeOnce(
        database,
        c.get("userId"),
        key,
        { route: "fast/stop", body },
        async (sql) => {
          const row = (await readRows(sql, c.get("userId"))).find(
            (row) =>
              row.kind === "fast" &&
              row.id === body.id &&
              row.revision === body.revision &&
              row.data.endTimestampMs === null,
          );
          if (!row)
            throw new AppError(
              409,
              "CONFLICT",
              "The active fast changed. Reload and review it.",
            );
          await applyOperations(sql, c.get("userId"), [
            {
              action: "put",
              row: {
                ...row,
                data: { ...row.data, endTimestampMs: Date.now() },
              },
            },
          ]);
        },
      ),
    );
  });
  app.get("/api/v1/export", async (c) => {
    c.header(
      "Content-Disposition",
      'attachment; filename="spartacus-export.json"',
    );
    return c.json({
      format: "spartacus",
      version: 1,
      exportedAt: new Date().toISOString(),
      data: { rows: await readSnapshot(database, c.get("userId")) },
    });
  });
  app.post("/api/v1/import/preview", async (c) => {
    const body = importSchema.parse(await c.req.json());
    const { rows: _rows, ...preview } = prepareImport(body.file, body.timezone);
    return c.json({ ...preview, fingerprint: fingerprint(body) });
  });
  app.post("/api/v1/import", async (c) => {
    const body = importSchema.parse(await c.req.json());
    const key = z.uuid().parse(c.req.header("idempotency-key"));
    const preview = prepareImport(body.file, body.timezone);
    if (preview.issues.length)
      throw new AppError(400, "INVALID_IMPORT", preview.issues.join("\n"));
    return c.json(
      await writeOnce(
        database,
        c.get("userId"),
        key,
        { route: "import", body },
        async (sql) => {
          const hash = fingerprint(body);
          const [prior] =
            await sql`SELECT fingerprint FROM data_imports WHERE user_id=${c.get("userId")}`;
          if (prior?.fingerprint === hash) return;
          if (prior || (await readRows(sql, c.get("userId"))).length)
            throw new AppError(
              409,
              "IMPORT_NOT_EMPTY",
              "Import requires an empty tracker account. Existing records have not been changed.",
            );
          await applyOperations(
            sql,
            c.get("userId"),
            preview.rows.map((row) => ({ action: "put", row })),
          );
          await sql`INSERT INTO data_imports (user_id,fingerprint) VALUES (${c.get("userId")},${hash})`;
        },
      ),
    );
  });
  app.notFound((c) =>
    c.json({ error: { code: "NOT_FOUND", message: "Not found" } }, 404),
  );
  app.onError((error, c) => {
    if (error instanceof z.ZodError)
      return c.json(
        { error: { code: "VALIDATION", message: formatIssues(error) } },
        400,
      );
    if (error instanceof JsonDepthError)
      return c.json(
        { error: { code: "VALIDATION", message: error.message } },
        400,
      );
    if (error instanceof SyntaxError)
      return c.json(
        { error: { code: "INVALID_JSON", message: "Invalid JSON" } },
        400,
      );
    if (error instanceof AppError)
      return c.json(
        { error: { code: error.code, message: error.message } },
        error.status as 400,
      );
    if ("code" in error && error.code === "23505")
      return c.json(
        {
          error: {
            code: "CONFLICT",
            message:
              "A conflicting record already exists. Reload and review your changes.",
          },
        },
        409,
      );
    console.error(
      JSON.stringify({
        requestId: c.get("requestId"),
        event: "request_failed",
        code: "code" in error ? error.code : "INTERNAL",
      }),
    );
    return c.json(
      {
        error: {
          code: "UNAVAILABLE",
          message:
            "The service could not complete this request. Your changes have not been confirmed. Retry when connected.",
        },
      },
      503,
    );
  });
  return { app, auth };
}
