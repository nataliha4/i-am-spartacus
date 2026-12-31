import {
  createContext,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "./api";
import {
  canonical,
  localDate,
  localTime,
  type Kind,
  type Snapshot,
} from "../shared/model";
import {
  diffState,
  project,
  type LegacyEntry,
  type LegacyState,
} from "../shared/legacy";

type Update<T> = T | ((previous: T) => T);
type Save = (path: string, body: unknown) => Promise<boolean>;
type Context = {
  state: LegacyState;
  setEntries: (update: Update<LegacyState["entries"]>) => Promise<boolean>;
  setRecurringSupps: (
    update: Update<LegacyState["recurringSupps"]>,
  ) => Promise<boolean>;
  setRecurringGym: (
    update: Update<LegacyState["recurringGym"]>,
  ) => Promise<boolean>;
  setRecurringMeals: (
    update: Update<LegacyState["recurringMeals"]>,
  ) => Promise<boolean>;
  setMedicalVisits: (
    update: Update<LegacyState["medicalVisits"]>,
  ) => Promise<boolean>;
  /** Changes several parts of the tracker in one save. */
  setTrackerState: (
    change: (previous: LegacyState) => Partial<LegacyState>,
  ) => Promise<boolean>;
  setAppSettings: (
    update: Update<LegacyState["appSettings"]>,
  ) => Promise<boolean>;
  setActiveFast: (
    update: Update<LegacyState["activeFast"]>,
  ) => Promise<boolean>;
  startFastRemote: () => Promise<boolean>;
  stopFastRemote: () => Promise<boolean>;
  removeEntity: (kind: Kind, id: string, revision: number) => Promise<boolean>;
  save: Save;
  refresh: () => Promise<unknown>;
  /** Whose tracker this is when it isn't one's own (someone who shares). */
  owner: Owner | null;
  /** The saved rows behind `state`, as last read or saved. */
  rows: Snapshot["rows"];
};
export type Owner = {
  userId: string;
  email: string;
  name?: string | null;
  role: "viewer" | "editor";
};
const TrackerContext = createContext<Context | null>(null);
export function useTracker() {
  const value = useContext(TrackerContext);
  if (!value) throw new Error("TrackerProvider is required");
  return value;
}
export function TrackerProvider({
  userId,
  children,
  onExpired,
  onLogout,
  owner = null,
}: {
  userId: string;
  children: ReactNode;
  onExpired: () => void;
  onLogout: () => Promise<void>;
  // Someone who shares their tracker: it's read and saved through the
  // share, with only what the share allows (no fasting actions, no own
  // settings beyond the few an editor may change).
  owner?: Owner | null;
}) {
  const queryKey = owner
    ? ["shared-tracker", userId, owner.userId]
    : ["tracker", userId];
  const route = (path: string) =>
    owner && path === "/commit" ? `/shared/${owner.userId}/commit` : path;
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false),
    [failure, setFailure] = useState<ApiError | null>(null);
  const [online, setOnline] = useState(navigator.onLine);
  const [saved, setSaved] = useState(false);
  const pending = useRef<{
    path: string;
    body: unknown;
    key: string;
    waiters: Array<(confirmed: boolean) => void>;
  } | null>(null);
  const inFlight = useRef(false);
  const query = useQuery({
    queryKey,
    queryFn: () =>
      api<Snapshot>(owner ? `/shared/${owner.userId}/state` : "/state"),
    // Someone else's tracker also changes from their own phone and the
    // shared Stats and Plan screens, so it's never taken as fresh.
    staleTime: owner ? 0 : 10000,
    refetchInterval: busy || failure ? false : 30000,
    refetchOnWindowFocus: !busy && !failure,
    refetchOnReconnect: !busy && !failure,
    retry: false,
  });
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const projection = useMemo(() => {
    try {
      return {
        state: project(query.data?.rows ?? [], timezone),
        failed: false,
      };
    } catch {
      return { state: project([], timezone), failed: true };
    }
  }, [query.data, timezone]);
  const state = projection.state;
  const stateRef = useRef(state);
  stateRef.current = state;
  const rowsRef = useRef(query.data?.rows ?? []);
  rowsRef.current = query.data?.rows ?? [];
  // Event subscriptions are installed by a small effect, never persisted to browser storage.
  useConnection(setOnline);
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (pending.current) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
      pending.current?.waiters.forEach((resolve) => resolve(false));
    };
  }, []);
  const save: Save = async (path, body) => {
    if (inFlight.current || failure?.status === 409) return false;
    if (!navigator.onLine) {
      setFailure(
        new ApiError(
          0,
          "OFFLINE",
          "You are offline. Connect before saving. Your form remains open.",
        ),
      );
      return false;
    }
    const prior = pending.current;
    if (
      prior &&
      (prior.path !== path || canonical(prior.body) !== canonical(body))
    ) {
      setFailure(
        new ApiError(
          0,
          "PENDING",
          "Retry the unconfirmed save before making another change.",
        ),
      );
      return false;
    }
    pending.current ??= { path, body, key: crypto.randomUUID(), waiters: [] };
    inFlight.current = true;
    setBusy(true);
    setSaved(false);
    await queryClient.cancelQueries({ queryKey });
    try {
      const result = await api<Snapshot>(
        route(path),
        body,
        pending.current.key,
      );
      queryClient.setQueryData(queryKey, result);
      rowsRef.current = result.rows;
      stateRef.current = project(result.rows, timezone);
      pending.current.waiters.forEach((resolve) => resolve(true));
      pending.current = null;
      setFailure(null);
      setSaved(true);
      return true;
    } catch (error) {
      const problem =
        error instanceof ApiError
          ? error
          : new ApiError(
              400,
              "INVALID",
              error instanceof Error ? error.message : "Invalid input",
            );
      if (problem.status > 0 && problem.status < 500) {
        pending.current?.waiters.forEach((resolve) => resolve(false));
        pending.current = null;
      }
      if (problem.status === 401) {
        queryClient.clear();
        onExpired();
      }
      setFailure(problem);
      // Resume the original form's success cleanup only after a retry confirms the write.
      if (pending.current)
        return new Promise<boolean>((resolve) =>
          pending.current!.waiters.push(resolve),
        );
      return false;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };
  const update =
    <K extends keyof LegacyState>(key: K) =>
    (value: Update<LegacyState[K]>) =>
      commitChange((current) => ({
        [key]:
          typeof value === "function"
            ? (value as (v: LegacyState[K]) => LegacyState[K])(
                structuredClone(current[key]),
              )
            : value,
      }));
  const commitChange = async (
    change: (previous: LegacyState) => Partial<LegacyState>,
  ) => {
    try {
      const current = stateRef.current;
      const next = { ...current, ...change(structuredClone(current)) };
      let operations = diffState(current, next, rowsRef.current);
      // On someone else's tracker, settings are only sent when they changed
      // (never the "save the detected timezone" put of a first write).
      if (
        owner &&
        canonical(next.appSettings) === canonical(current.appSettings)
      )
        operations = operations.filter(
          (operation) =>
            !(operation.action === "put" && operation.row.kind === "settings"),
        );
      if (!operations.length) return true;
      return await save("/commit", { operations });
    } catch (error) {
      setFailure(
        new ApiError(
          400,
          "INVALID",
          error instanceof Error ? error.message : "Invalid input",
        ),
      );
      return false;
    }
  };
  const refresh = async () => {
    setFailure(null);
    return query.refetch();
  };
  // Silently adopt the device's current zone as "current" when it drifts
  // from the saved setting (e.g. the user has traveled). Past entries keep
  // whatever zone they were logged in, so their own elapsed-time math stays
  // correct; only entries logged from now on pick up the new zone. A
  // "timezone" entry is logged on the day the switch happened so it shows
  // up in the Day Timeline alongside everything else.
  const savedTimezone = state.appSettings.timezone;
  useEffect(() => {
    if (
      owner ||
      busy ||
      pending.current ||
      !savedTimezone ||
      savedTimezone === timezone
    )
      return;
    const from = savedTimezone;
    const to = timezone;
    const day = localDate(Date.now(), to);
    const time = localTime(Date.now(), to);
    void (async () => {
      if (
        !(await update("entries")((prev) => ({
          ...prev,
          [day]: {
            ...prev[day],
            timezone: [
              ...((Array.isArray(prev[day]?.timezone)
                ? prev[day].timezone
                : []) as LegacyEntry[]),
              { id: crypto.randomUUID(), from, to, time },
            ] as LegacyEntry[],
          },
        })))
      )
        return;
      void update("appSettings")((prev) => ({ ...prev, timezone: to }));
    })();
  }, [savedTimezone, timezone, busy]);
  if (query.error instanceof ApiError && query.error.status === 401)
    return <SessionExpired onExpired={onExpired} />;
  if (!query.data)
    return (
      <div className="account-card" role="status">
        {query.isPending ? (
          owner ? (
            "Loading…"
          ) : (
            "Loading your tracker…"
          )
        ) : (
          <>
            <p>{query.error?.message ?? "Unable to load tracker"}</p>
            <button onClick={() => void query.refetch()}>Retry</button>
          </>
        )}
      </div>
    );
  if (projection.failed)
    return (
      <div className="account-card" role="alert">
        <p>
          Your tracker contains data that cannot be displayed. Your records have
          not been changed.
        </p>
        <p>
          Download your original data and contact the operator for help
          repairing it.
        </p>
        {!owner && (
          <>
            <a href="/api/v1/export">Download original export</a>{" "}
            <button onClick={() => void onLogout()}>Sign out</button>
          </>
        )}
      </div>
    );
  const context: Context = {
    state,
    removeEntity: (kind, id, revision) =>
      save("/commit", {
        operations: [{ action: "delete", kind, id, revision }],
      }),
    setEntries: update("entries"),
    setRecurringSupps: update("recurringSupps"),
    setRecurringGym: update("recurringGym"),
    setRecurringMeals: update("recurringMeals"),
    setMedicalVisits: update("medicalVisits"),
    setTrackerState: commitChange,
    setAppSettings: update("appSettings"),
    setActiveFast: update("activeFast"),
    save,
    refresh,
    owner,
    rows: rowsRef.current,
    startFastRemote: () =>
      owner
        ? Promise.resolve(false)
        : save("/fast/start", {
            timezone: stateRef.current.appSettings.timezone,
          }),
    stopFastRemote: () => {
      if (owner) return Promise.resolve(false);
      const active = rowsRef.current.find(
        (row) => row.kind === "fast" && row.data.endTimestampMs === null,
      );
      return active
        ? save("/fast/stop", { id: active.id, revision: active.revision })
        : Promise.resolve(false);
    },
  };
  return (
    <TrackerContext.Provider value={context}>
      <div className="save-status" aria-live="polite">
        {!online
          ? "Offline — connect to save changes."
          : busy
            ? "Saving…"
            : saved
              ? owner
                ? `✓ Saved to ${owner.name?.trim().split(/\s+/)[0] || owner.email.split("@")[0]}'s Spartacus`
                : "✓ Saved to your account"
              : null}
        {query.error && (
          <p>Unable to refresh. Showing the last confirmed data.</p>
        )}
        {failure && (
          <div role="alert">
            <p>{failure.message}</p>
            {pending.current ? (
              <button
                disabled={!online || busy}
                onClick={() => {
                  const p = pending.current!;
                  void save(p.path, p.body);
                }}
              >
                Retry unconfirmed save
              </button>
            ) : (
              <button onClick={() => void refresh()}>
                {failure.status === 409
                  ? "Reload latest data and review"
                  : "Dismiss"}
              </button>
            )}
          </div>
        )}
      </div>
      <fieldset
        className="tracker-fieldset"
        disabled={
          busy || !online || Boolean(pending.current) || failure?.status === 409
        }
        onClickCapture={(event) => {
          if (busy || !online || pending.current || failure?.status === 409) {
            event.preventDefault();
            event.stopPropagation();
          }
        }}
      >
        {children}
      </fieldset>
    </TrackerContext.Provider>
  );
}
import { useEffect } from "react";
function useConnection(setOnline: (value: boolean) => void) {
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, [setOnline]);
}
function SessionExpired({ onExpired }: { onExpired: () => void }) {
  useEffect(onExpired, [onExpired]);
  return <p>Your session expired. Please sign in again.</p>;
}
