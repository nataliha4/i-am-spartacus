import { useEffect, useState } from "react";
import { api, ApiError } from "../api";
import { project } from "../../shared/legacy";
import { localDate, localTime, scheduledOn } from "../../shared/model";
import { historyItems, timeRangeLabel } from "../../shared/selectors";
import {
  checklistMark,
  LOG_FIELD,
  PLAN_CATEGORY,
  PLAN_ICON,
  planForDay,
  planKey,
} from "../../shared/checklist";
import MoveTime, { movedNote } from "./MoveTime";
import {
  toKg,
  weightInputValue,
  hoursMinutesToDecimal,
  decimalToHoursMinutes,
  formatWeight,
} from "../../shared/units";
import NoteLine from "./NoteLine";
import SharedStats from "./SharedStats";
import SharedPlan from "./SharedPlan";
import ScreenshotImport from "./ScreenshotImport";
import { SymptomPicker } from "./TypicalSymptoms";

export const firstName = (name, email) => name?.trim().split(/\s+/)[0] || email;

const ENTRY_CATEGORIES = [
  { category: "symptoms", icon: "🤒", label: "Symptom" },
  { category: "food", icon: "🍎", label: "Food" },
  { category: "supplements", icon: "💊", label: "Pills" },
  { category: "gym", icon: "🤸", label: "Activity" },
  { category: "medical", icon: "⛑️", label: "Visits" },
  { category: "weight", icon: "⚖️", label: "Weight" },
  { category: "vitals", icon: "🩺", label: "Blood Pressure" },
  { category: "sleep", icon: "😴", label: "Sleep" },
  { category: "journal", icon: "📔", label: "Journal" },
];

/** "Sam shares with you · you share with 1 person", for its folded card. */
export function familySummary(shares) {
  if (!shares) return "Loading…";
  const withMe = shares.sharedWithMe.length;
  const byMe = shares.sharedByMe.length;
  if (!withMe && !byMe) return "Not shared with anyone yet";
  return [
    withMe &&
      `${shares.sharedWithMe
        .map((owner) => firstName(owner.name, owner.email))
        .join(", ")} ${withMe === 1 ? "shares" : "share"} with you`,
    byMe && `you share with ${byMe} ${byMe === 1 ? "person" : "people"}`,
  ]
    .filter(Boolean)
    .join(" · ");
}

/**
 * Family sharing, inside its Settings card: the people who share with me
 * (tap one to switch to them) and who I share my Spartacus with.
 */
export function FamilySharing({ model }) {
  const { styles, shares, setShares, setViewing, setActiveTab } = model;
  const [email, setEmail] = useState("");
  const [canEdit, setCanEdit] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [addError, setAddError] = useState("");
  const [busy, setBusy] = useState(false);
  const subTitle = {
    fontSize: "15px",
    fontWeight: 700,
    color: "#333",
    margin: "0.75rem 0 0.5rem",
  };
  const row = {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "0.75rem 1rem",
    backgroundColor: "#fff",
    border: "2px solid #e0e0e0",
    borderRadius: "8px",
    marginBottom: "0.5rem",
    gap: "0.5rem",
  };
  if (!shares) return <div style={styles.emptyState}>Loading…</div>;
  return (
    <div>
      <div style={subTitle}>👀 Shared with me</div>
      {shares.sharedWithMe.length === 0 && (
        <div style={{ ...styles.emptyState, padding: "0.5rem 0" }}>
          No one has shared their Spartacus with you yet.
        </div>
      )}
      {shares.sharedWithMe.map((owner) => (
        <button
          type="button"
          key={owner.userId}
          onClick={() => {
            setViewing(owner);
            setActiveTab("dashboard");
          }}
          style={{
            ...row,
            width: "100%",
            textAlign: "left",
            fontFamily: "inherit",
            fontSize: "inherit",
            cursor: "pointer",
          }}
        >
          <div style={{ overflowWrap: "anywhere", minWidth: 0 }}>
            <div style={{ fontWeight: "600" }}>
              🧑 {firstName(owner.name, owner.email)}
            </div>
            <div style={{ fontSize: "12px", color: "#666" }}>{owner.email}</div>
          </div>
          <span style={{ color: "#666", flexShrink: 0, fontSize: "13px" }}>
            {owner.role === "editor" ? "You can edit" : "You can view"} ›
          </span>
        </button>
      ))}

      <div style={{ ...subTitle, marginTop: "1.25rem" }}>
        👪 Share my Spartacus
      </div>
      {shares?.sharedByMe.length > 0 && (
        <div style={{ marginBottom: "1rem" }}>
          {shares.sharedByMe.map((viewer) => (
            <div
              key={viewer.userId}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "0.75rem 1rem",
                backgroundColor: "#fff",
                border: "2px solid #e0e0e0",
                borderRadius: "8px",
                marginBottom: "0.5rem",
                gap: "0.5rem",
                flexWrap: "wrap",
              }}
            >
              <div style={{ overflowWrap: "anywhere", minWidth: 0 }}>
                <div style={{ fontWeight: "600" }}>
                  🧑 {firstName(viewer.name, viewer.email)}
                </div>
                <div style={{ fontSize: "12px", color: "#666" }}>
                  {viewer.email}
                </div>
              </div>
              <div
                style={{
                  display: "flex",
                  gap: "0.5rem",
                  alignItems: "center",
                }}
              >
                <span style={{ fontSize: "13px", color: "#666" }}>
                  {viewer.role === "editor" ? "Can add entries" : "Can view"}
                </span>
                <button
                  style={styles.cancelButton}
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      setShares(
                        await api("/shares", {
                          email: viewer.email,
                          role: viewer.role === "editor" ? "viewer" : "editor",
                        }),
                      );
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  {viewer.role === "editor"
                    ? "Make view-only"
                    : "Allow adding entries"}
                </button>
                <button
                  style={styles.deleteButton}
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      setShares(
                        await api("/shares/remove", {
                          viewerUserId: viewer.userId,
                        }),
                      );
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  Remove
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      {!showAddForm && shares?.sharedByMe.length === 0 && (
        <div style={styles.emptyState}>Not shared with anyone yet.</div>
      )}
      {!showAddForm && shares && (
        <div
          onClick={() => setShowAddForm(true)}
          style={{
            textAlign: "center",
            color: "#666",
            fontWeight: "600",
            fontSize: "14px",
            cursor: "pointer",
          }}
        >
          {shares.sharedByMe.length > 0
            ? "+ Add more people"
            : "+ Add someone to share with"}
        </div>
      )}
      {showAddForm && (
        <>
          <div
            style={{
              fontSize: "13px",
              color: "#666",
              marginBottom: "1.5rem",
            }}
          >
            Anyone you add can see your Day Timeline (meds, meals, symptoms,
            fasting), your Stats, and your recurring Plan (pills, activities) in
            read-only form. Give someone editor access and they can also add,
            edit and delete entries and recurring schedules there — they still
            can't start or stop a fast, or see your Settings.
          </div>
          <div style={styles.formGroup}>
            <label style={styles.label} htmlFor="family-share-email">
              Add by email
            </label>
            <input
              id="family-share-email"
              type="email"
              value={email}
              placeholder="e.g., mom@example.com"
              onChange={(e) => {
                setEmail(e.target.value);
                setAddError("");
              }}
              style={styles.input}
            />
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.5rem",
              marginBottom: "1rem",
            }}
          >
            <input
              id="family-share-editor"
              type="checkbox"
              checked={canEdit}
              onChange={(e) => setCanEdit(e.target.checked)}
            />
            <label htmlFor="family-share-editor" style={{ fontSize: "14px" }}>
              Also let them add entries to your Timeline
            </label>
          </div>
          {addError && (
            <p role="alert" style={{ color: "#e74c3c" }}>
              {addError}
            </p>
          )}
          <button
            style={styles.button}
            disabled={busy || !email}
            onClick={async () => {
              setBusy(true);
              setAddError("");
              try {
                setShares(
                  await api("/shares", {
                    email,
                    role: canEdit ? "editor" : "viewer",
                  }),
                );
                setEmail("");
                setCanEdit(false);
                setShowAddForm(false);
              } catch (error) {
                setAddError(
                  error instanceof ApiError
                    ? error.message
                    : "Unable to add that person",
                );
              } finally {
                setBusy(false);
              }
            }}
          >
            Share with this person
          </button>
          <button
            style={{ ...styles.cancelButton, marginLeft: "0.5rem" }}
            disabled={busy}
            onClick={() => {
              setShowAddForm(false);
              setEmail("");
              setCanEdit(false);
              setAddError("");
            }}
          >
            Cancel
          </button>
        </>
      )}
    </div>
  );
}

const CATEGORY_FIELDS = {
  symptoms: {
    main: "symptom",
    mainLabel: "Symptom",
    placeholder: "e.g., Headache",
    hasLevel: true,
    hasNotes: true,
  },
  food: {
    main: "note",
    mainLabel: "Food",
    placeholder: "e.g., Grilled chicken, rice, and broccoli",
    hasNotes: true,
    hasUntil: true,
  },
  supplements: {
    main: "name",
    mainLabel: "Pill",
    placeholder: "e.g., Magnesium",
    hasNotes: true,
  },
  gym: {
    main: "activity",
    mainLabel: "Activity",
    placeholder: "e.g., Planet Fitness — Leg Day",
    hasNotes: true,
  },
  medical: {
    main: "event",
    mainLabel: "Visit",
    placeholder: "e.g., Doctor visit",
    hasNotes: true,
  },
  weight: {
    main: "weight",
    mainLabel: "Weight",
    isNumber: true,
    hasTarget: true,
  },
  vitals: {
    mainLabel: "Blood Pressure",
    hasNotes: true,
  },
  sleep: {
    mainLabel: "Sleep",
    hasNotes: true,
  },
  journal: {
    main: "text",
    mainLabel: "What happened?",
    placeholder: "e.g., Took a nap",
    hasUntil: true,
  },
};

function AddedBy({ email }) {
  return (
    <div style={{ marginTop: "0.3rem", fontSize: "12px", color: "#999" }}>
      Added by {email}
    </div>
  );
}

export function EntryForm({
  styles,
  category,
  initial,
  initialDate,
  busy,
  weightUnit,
  targetWeight,
  typicalSymptoms = [],
  onAddTypical,
  onCancel,
  onSubmit,
  onDelete,
  addedBy,
}) {
  const config = CATEGORY_FIELDS[category];
  const isWeight = category === "weight";
  const isVitals = category === "vitals";
  const isSleep = category === "sleep";
  const [main, setMain] = useState(
    initial && !isVitals && !isSleep
      ? isWeight
        ? String(weightInputValue(Number(initial.weight), weightUnit))
        : String(initial[config.main] ?? "")
      : "",
  );
  const [level, setLevel] = useState(initial?.level ?? 3);
  const [systolic, setSystolic] = useState(
    initial?.systolic != null ? String(initial.systolic) : "",
  );
  const [diastolic, setDiastolic] = useState(
    initial?.diastolic != null ? String(initial.diastolic) : "",
  );
  const [pulse, setPulse] = useState(
    initial?.pulse != null ? String(initial.pulse) : "",
  );
  const initialSleep =
    initial?.totalHours != null
      ? decimalToHoursMinutes(Number(initial.totalHours))
      : null;
  const [totalHoursH, setTotalHoursH] = useState(
    initialSleep ? String(initialSleep.hours) : "",
  );
  const [totalHoursM, setTotalHoursM] = useState(
    initialSleep ? String(initialSleep.minutes) : "",
  );
  const initialDeep =
    initial?.deepHours != null
      ? decimalToHoursMinutes(Number(initial.deepHours))
      : null;
  const [deepHoursH, setDeepHoursH] = useState(
    initialDeep ? String(initialDeep.hours) : "",
  );
  const [deepHoursM, setDeepHoursM] = useState(
    initialDeep ? String(initialDeep.minutes) : "",
  );
  const initialRem =
    initial?.remHours != null
      ? decimalToHoursMinutes(Number(initial.remHours))
      : null;
  const [remHoursH, setRemHoursH] = useState(
    initialRem ? String(initialRem.hours) : "",
  );
  const [remHoursM, setRemHoursM] = useState(
    initialRem ? String(initialRem.minutes) : "",
  );
  const [date, setDate] = useState(initialDate);
  const [time, setTime] = useState(initial?.time || "");
  const [until, setUntil] = useState(initial?.until || "");
  const [notes, setNotes] = useState(initial?.notes || "");
  const [formError, setFormError] = useState("");

  return (
    <div
      style={{
        padding: "1rem 1.25rem",
        backgroundColor: "#fff",
        border: "2px solid #333",
        borderRadius: "8px",
        marginBottom: "0.75rem",
      }}
    >
      {addedBy && (
        <div style={{ marginBottom: "0.5rem" }}>
          <AddedBy email={addedBy} />
        </div>
      )}
      {isVitals ? (
        <>
          <div style={styles.twoColumnForm}>
            <div>
              <label style={styles.label}>Systolic</label>
              <input
                type="number"
                value={systolic}
                placeholder="e.g., 120"
                onChange={(e) => setSystolic(e.target.value)}
                style={styles.editInput}
              />
            </div>
            <div>
              <label style={styles.label}>Diastolic</label>
              <input
                type="number"
                value={diastolic}
                placeholder="e.g., 80"
                onChange={(e) => setDiastolic(e.target.value)}
                style={styles.editInput}
              />
            </div>
          </div>
          <div style={styles.formGroup}>
            <label style={styles.label}>Pulse (optional)</label>
            <input
              type="number"
              value={pulse}
              placeholder="e.g., 72"
              onChange={(e) => setPulse(e.target.value)}
              style={styles.editInput}
            />
          </div>
        </>
      ) : isSleep ? (
        <>
          <label style={styles.label}>Total sleep</label>
          <div style={styles.twoColumnForm}>
            <div>
              <label style={styles.label}>Hours</label>
              <input
                type="number"
                value={totalHoursH}
                placeholder="e.g., 7"
                onChange={(e) => setTotalHoursH(e.target.value)}
                style={styles.editInput}
              />
            </div>
            <div>
              <label style={styles.label}>Minutes</label>
              <input
                type="number"
                value={totalHoursM}
                placeholder="e.g., 30"
                onChange={(e) => setTotalHoursM(e.target.value)}
                style={styles.editInput}
              />
            </div>
          </div>
          <label style={styles.label}>Deep sleep (optional)</label>
          <div style={styles.twoColumnForm}>
            <div>
              <label style={styles.label}>Hours</label>
              <input
                type="number"
                value={deepHoursH}
                placeholder="e.g., 0"
                onChange={(e) => setDeepHoursH(e.target.value)}
                style={styles.editInput}
              />
            </div>
            <div>
              <label style={styles.label}>Minutes</label>
              <input
                type="number"
                value={deepHoursM}
                placeholder="e.g., 56"
                onChange={(e) => setDeepHoursM(e.target.value)}
                style={styles.editInput}
              />
            </div>
          </div>
          <label style={styles.label}>REM sleep (optional)</label>
          <div style={styles.twoColumnForm}>
            <div>
              <label style={styles.label}>Hours</label>
              <input
                type="number"
                value={remHoursH}
                placeholder="e.g., 1"
                onChange={(e) => setRemHoursH(e.target.value)}
                style={styles.editInput}
              />
            </div>
            <div>
              <label style={styles.label}>Minutes</label>
              <input
                type="number"
                value={remHoursM}
                placeholder="e.g., 9"
                onChange={(e) => setRemHoursM(e.target.value)}
                style={styles.editInput}
              />
            </div>
          </div>
        </>
      ) : category === "symptoms" ? (
        <SymptomPicker
          symptoms={typicalSymptoms}
          value={main}
          onChange={setMain}
          styles={styles}
          inputStyle={styles.editInput}
          onAddTypical={onAddTypical}
        />
      ) : (
        <div style={styles.formGroup}>
          <label style={styles.label}>
            {isWeight
              ? `${config.mainLabel} (${weightUnit})`
              : config.mainLabel}
          </label>
          <input
            type={config.isNumber ? "number" : "text"}
            step={config.isNumber ? "0.1" : undefined}
            value={main}
            placeholder={config.placeholder}
            onChange={(e) => setMain(e.target.value)}
            style={styles.editInput}
          />
        </div>
      )}
      {config.hasLevel && (
        <div style={styles.formGroup}>
          <label style={styles.label}>Severity (1-5)</label>
          <input
            type="range"
            min="1"
            max="5"
            value={level}
            onChange={(e) => setLevel(parseInt(e.target.value))}
            style={{ width: "100%" }}
          />
          <div style={{ textAlign: "center", fontSize: "13px", color: "#666" }}>
            Level: {level} / 5
          </div>
        </div>
      )}
      {config.hasTarget && (
        <div style={styles.formGroup}>
          <label style={styles.label}>Target</label>
          <div
            style={{
              ...styles.editInput,
              color: "#666",
              boxSizing: "border-box",
            }}
          >
            {targetWeight
              ? formatWeight(parseFloat(targetWeight), weightUnit)
              : "Not set"}
          </div>
        </div>
      )}
      <div style={styles.dateTimeRow}>
        <div>
          <label style={styles.label}>Date</label>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            style={styles.editInput}
          />
        </div>
        <div>
          <label style={styles.label}>Time</label>
          <input
            type="time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
            style={styles.editInput}
          />
        </div>
      </div>
      {config.hasUntil && (
        <div style={styles.formGroup}>
          <label style={styles.label} htmlFor="shared-entry-until">
            Until (optional)
          </label>
          <input
            id="shared-entry-until"
            type="time"
            value={until}
            onChange={(e) => setUntil(e.target.value)}
            style={styles.editInput}
          />
        </div>
      )}
      {config.hasNotes && (
        <div style={styles.formGroup}>
          <label style={styles.label}>Notes</label>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            style={styles.editInput}
          />
        </div>
      )}
      {formError && (
        <p role="alert" style={{ color: "#e74c3c" }}>
          {formError}
        </p>
      )}
      <div
        style={{
          display: "flex",
          gap: "0.5rem",
          marginTop: "0.5rem",
          flexWrap: "wrap",
        }}
      >
        <button
          style={styles.saveButton}
          disabled={busy}
          onClick={() => {
            const data = { time: time || "" };
            if (isVitals) {
              const systolicNum = Number(systolic);
              const diastolicNum = Number(diastolic);
              if (!Number.isFinite(systolicNum) || systolicNum <= 0) {
                setFormError("Enter a valid systolic reading");
                return;
              }
              if (!Number.isFinite(diastolicNum) || diastolicNum <= 0) {
                setFormError("Enter a valid diastolic reading");
                return;
              }
              data.systolic = systolicNum;
              data.diastolic = diastolicNum;
              if (pulse) {
                const pulseNum = Number(pulse);
                if (!Number.isFinite(pulseNum) || pulseNum <= 0) {
                  setFormError("Enter a valid pulse");
                  return;
                }
                data.pulse = pulseNum;
              }
              if (notes) data.notes = notes;
            } else if (isSleep) {
              const totalHoursNum = hoursMinutesToDecimal(
                Number(totalHoursH) || 0,
                Number(totalHoursM) || 0,
              );
              if (totalHoursNum <= 0) {
                setFormError("Enter a valid total sleep time");
                return;
              }
              data.totalHours = totalHoursNum;
              const deepHoursNum = hoursMinutesToDecimal(
                Number(deepHoursH) || 0,
                Number(deepHoursM) || 0,
              );
              if (deepHoursNum > 0) data.deepHours = deepHoursNum;
              const remHoursNum = hoursMinutesToDecimal(
                Number(remHoursH) || 0,
                Number(remHoursM) || 0,
              );
              if (remHoursNum > 0) data.remHours = remHoursNum;
              if (notes) data.notes = notes;
            } else if (isWeight) {
              const weightNum = Number(main);
              if (!Number.isFinite(weightNum) || weightNum <= 0) {
                setFormError("Enter a valid weight");
                return;
              }
              data.weight = toKg(weightNum, weightUnit);
            } else {
              if (!main.trim()) {
                setFormError("This field is required");
                return;
              }
              data[config.main] = main;
              if (config.hasLevel) data.level = level;
              if (config.hasNotes && notes) data.notes = notes;
              if (config.hasUntil && until) {
                if (time && until <= time) {
                  setFormError("The until time has to be after the start time");
                  return;
                }
                data.until = until;
              }
            }
            if (!date) {
              setFormError("Pick a date");
              return;
            }
            setFormError("");
            onSubmit(data, date);
          }}
        >
          Save
        </button>
        <button style={styles.cancelButton} onClick={onCancel} disabled={busy}>
          Cancel
        </button>
        {onDelete && (
          <button
            style={styles.deleteButton}
            onClick={onDelete}
            disabled={busy}
          >
            Delete
          </button>
        )}
      </div>
    </div>
  );
}

export function SharedTimeline({
  owner,
  styles,
  parseLocalDate,
  formatDateLocal,
  formatTime12h,
  onBack,
  // "stats" or "plan": just that screen, as the person's Stats or Plan tab
  // (no back button or sub-tabs), on the app's day.
  section,
  initialDate,
  // Tells the app when this screen moves to another day, so Home follows.
  onDateChange,
  // The person's colour, for the Recurring card's tabs.
  color = "#6b46c1",
}) {
  const [state, setState] = useState(null);
  const [error, setError] = useState("");
  const [date, setDate] = useState(null);
  const [adding, setAdding] = useState(null); // category string | null
  const [editingId, setEditingId] = useState(null);
  const [revealedId, setRevealedId] = useState(null);
  // An entry opened on one day closes when the day changes, so it can't
  // linger off screen and keep the Add Entry card hidden.
  useEffect(() => {
    setEditingId(null);
    setRevealedId(null);
  }, [date]);
  // Reading entries from a screenshot is offered only when the server has it.
  const [screenshotImport, setScreenshotImport] = useState(false);
  const [importing, setImporting] = useState(false);
  // The Add Entry tiles start folded (📷 From a screenshot stays visible);
  // they fold back once an entry is saved or cancelled.
  const [addOpen, setAddOpen] = useState(false);
  useEffect(() => {
    if (!adding) setAddOpen(false);
  }, [adding]);
  const [importNotice, setImportNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const [confirmingUpcomingId, setConfirmingUpcomingId] = useState(null);
  const [confirmTime, setConfirmTime] = useState("");
  const [confirmNotes, setConfirmNotes] = useState("");
  // Which of the three sub-tabs is shown on this shared Timeline.
  const [sharedView, setSharedView] = useState(section ?? "timeline");
  useEffect(() => {
    if (section) setSharedView(section);
  }, [section]);
  useEffect(() => {
    if (section && initialDate) setDate(initialDate);
  }, [section, initialDate]);
  useEffect(() => {
    if (section && date && date !== initialDate) onDateChange?.(date);
    // Only a change made here is reported back.
  }, [date]);
  const isEditor = owner.role === "editor";
  const weightUnit = state?.appSettings.weightUnit || "kg";

  // Raw rows are kept so a done/skipped mark can be found and removed.
  const [rows, setRows] = useState([]);
  const refetch = () =>
    api(`/shared/${owner.userId}/state`).then(({ rows }) => {
      setRows(rows);
      setState((previous) =>
        project(rows, previous ? previous.appSettings.timezone : "UTC"),
      );
    });

  useEffect(() => {
    api("/features")
      .then((features) =>
        setScreenshotImport(Boolean(features.screenshotImport)),
      )
      .catch(() => setScreenshotImport(false));
  }, []);

  useEffect(() => {
    api(`/shared/${owner.userId}/state`)
      .then(({ rows }) => {
        setRows(rows);
        const projected = project(rows, "UTC");
        setState(projected);
        setDate(
          (section && initialDate) ||
            localDate(Date.now(), projected.appSettings.timezone),
        );
      })
      .catch((error) =>
        setError(
          error instanceof ApiError
            ? error.message
            : "Unable to load this Timeline",
        ),
      );
  }, [owner.userId]);

  const items =
    state && date
      ? historyItems(
          state.entries[date] || {},
          [],
          state.appSettings.weightUnit || "kg",
        )
      : [];
  const today = state
    ? localDate(Date.now(), state.appSettings.timezone)
    : null;
  const isOwnerToday = Boolean(state && date && date === today);
  const relativeDayLabel = (() => {
    if (!date || !today || isOwnerToday) return null;
    const [dy, dm, dd] = date.split("-").map(Number);
    const [ty, tm, td] = today.split("-").map(Number);
    const diff = Math.round(
      (Date.UTC(dy, dm - 1, dd) - Date.UTC(ty, tm - 1, td)) / 86400000,
    );
    if (diff === -1) return "Yesterday";
    if (diff === 1) return "Tomorrow";
    return diff < 0 ? `${Math.abs(diff)} days ago` : `${diff} days from now`;
  })();

  // The owner's typical symptoms; editors keep the list up to date.
  async function saveTypicalSymptoms(symptoms) {
    setActionError("");
    try {
      await api(
        `/shared/${owner.userId}/typical-symptoms`,
        { symptoms },
        crypto.randomUUID(),
      );
      await refetch();
      return true;
    } catch (error) {
      setActionError(
        error instanceof ApiError ? error.message : "Unable to save",
      );
      return false;
    }
  }
  const addTypicalSymptom = (name) =>
    saveTypicalSymptoms([...(state?.appSettings.typicalSymptoms || []), name]);

  async function saveEntry(
    category,
    data,
    existing,
    entryDate = date,
    { stay = false } = {},
  ) {
    setBusy(true);
    setActionError("");
    try {
      const row = existing
        ? {
            id: existing.id,
            kind: "entry",
            date: entryDate,
            category,
            revision: existing.revision,
            data,
          }
        : {
            id: crypto.randomUUID(),
            kind: "entry",
            date: entryDate,
            category,
            revision: 0,
            data,
          };
      await api(
        `/shared/${owner.userId}/commit`,
        { operations: [{ action: "put", row }] },
        crypto.randomUUID(),
      );
      await refetch();
      setAdding(null);
      setEditingId(null);
      if (!stay) setDate(entryDate);
      return true;
    } catch (error) {
      setActionError(
        error instanceof ApiError ? error.message : "Unable to save",
      );
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function deleteEntry(item) {
    setBusy(true);
    setActionError("");
    try {
      await api(
        `/shared/${owner.userId}/commit`,
        {
          operations: [
            {
              action: "delete",
              kind: "entry",
              id: item.id,
              revision: item.revision,
            },
          ],
        },
        crypto.randomUUID(),
      );
      await refetch();
      setEditingId(null);
      return true;
    } catch (error) {
      setActionError(
        error instanceof ApiError ? error.message : "Unable to delete",
      );
      return false;
    } finally {
      setBusy(false);
    }
  }

  // `day` is where the entry is logged; `scheduledDay` the day the item
  // belongs to (an item moved in from another day is ticked off there).
  async function confirmUpcomingDone(
    item,
    type,
    time,
    notes,
    day = today,
    scheduledDay = day,
  ) {
    setBusy(true);
    setActionError("");
    try {
      const category = PLAN_CATEGORY[type];
      const entryRow = {
        id: crypto.randomUUID(),
        kind: "entry",
        date: day,
        category,
        revision: 0,
        data: {
          [LOG_FIELD[category]]: item.name,
          time,
          notes: notes || "",
        },
      };
      const key = planKey(type, item.id);
      await api(
        `/shared/${owner.userId}/commit`,
        {
          operations: [
            { action: "put", row: entryRow },
            checklistMark(rows, scheduledDay, key, { done: true }),
          ],
        },
        crypto.randomUUID(),
      );
      await refetch();
      setConfirmingUpcomingId(null);
      setConfirmNotes("");
    } catch (error) {
      setActionError(
        error instanceof ApiError ? error.message : "Unable to save",
      );
    } finally {
      setBusy(false);
    }
  }

  // Undoes a skip ("failed") or a done tick on the owner's Plan for a day.
  // A logged dose stays on the Timeline; only the checklist mark goes.
  async function clearPlanMark(item, type, day, mark) {
    setBusy(true);
    setActionError("");
    try {
      const key = planKey(type, item.id);
      const other = mark === "done" ? "failed" : "done";
      const operations = rows
        .filter(
          (row) =>
            row.kind === "checklist" &&
            row.date === day &&
            row.data?.key === key &&
            row.data?.[mark],
        )
        .map((row) =>
          row.data[other] || row.data.movedTo
            ? {
                action: "put",
                row: {
                  id: row.id,
                  kind: row.kind,
                  date: row.date,
                  category: row.category,
                  revision: row.revision,
                  data: { ...row.data, [mark]: false },
                },
              }
            : {
                action: "delete",
                kind: "checklist",
                id: row.id,
                revision: row.revision,
              },
        );
      if (operations.length > 0)
        await api(
          `/shared/${owner.userId}/commit`,
          { operations },
          crypto.randomUUID(),
        );
      await refetch();
      return true;
    } catch (error) {
      setActionError(
        error instanceof ApiError ? error.message : "Unable to save",
      );
      return false;
    } finally {
      setBusy(false);
    }
  }

  // Moves one planned item (belonging to `day`) to another time, on that day
  // or another (`date`), or back to its usual time when `time` is null. The
  // recurring schedule is untouched.
  async function movePlanItem(item, type, day, time, date = null) {
    const move = time
      ? {
          movedTo: time,
          ...(date && date !== day ? { movedToDate: date } : {}),
        }
      : {};
    setBusy(true);
    setActionError("");
    try {
      const key = planKey(type, item.id);
      const existing = rows.filter(
        (row) =>
          row.kind === "checklist" && row.date === day && row.data?.key === key,
      );
      const operations = existing.map((row) => {
        const { movedTo: _old, movedToDate: _oldDate, ...data } = row.data;
        if (!time && !data.done && !data.failed)
          return {
            action: "delete",
            kind: "checklist",
            id: row.id,
            revision: row.revision,
          };
        return {
          action: "put",
          row: {
            id: row.id,
            kind: row.kind,
            date: row.date,
            category: row.category,
            revision: row.revision,
            data: { ...data, ...move },
          },
        };
      });
      if (time && existing.length === 0)
        operations.push({
          action: "put",
          row: {
            id: crypto.randomUUID(),
            kind: "checklist",
            date: day,
            category: null,
            revision: 0,
            data: { key, done: false, failed: false, ...move },
          },
        });
      if (operations.length > 0)
        await api(
          `/shared/${owner.userId}/commit`,
          { operations },
          crypto.randomUUID(),
        );
      await refetch();
      return true;
    } catch (error) {
      setActionError(
        error instanceof ApiError ? error.message : "Unable to save",
      );
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function markUpcomingSkipped(item, type, day = today) {
    setBusy(true);
    setActionError("");
    try {
      const key = planKey(type, item.id);
      await api(
        `/shared/${owner.userId}/commit`,
        { operations: [checklistMark(rows, day, key, { failed: true })] },
        crypto.randomUUID(),
      );
      await refetch();
      setConfirmingUpcomingId(null);
      setConfirmNotes("");
    } catch (error) {
      setActionError(
        error instanceof ApiError ? error.message : "Unable to save",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={styles.content}>
      {!section && (
        <button
          style={{ ...styles.cancelButton, marginBottom: "1rem" }}
          onClick={onBack}
        >
          ‹ Back to my Spartacus
        </button>
      )}
      {error && <p role="alert">{error}</p>}
      {state && (
        <>
          {!section && <div style={styles.cardTitle}>{owner.email}</div>}
          <div
            style={{
              display: section ? "none" : "flex",
              gap: "0.4rem",
              marginBottom: "1.2rem",
            }}
          >
            {[
              { key: "timeline", icon: "🧾", label: "Timeline" },
              { key: "stats", icon: "📊", label: "Stats" },
              { key: "plan", icon: "🎯", label: "Plan" },
            ].map((tab) => (
              <button
                key={tab.key}
                onClick={() => setSharedView(tab.key)}
                style={{
                  flex: 1,
                  textAlign: "center",
                  padding: "0.6rem 0.2rem",
                  borderRadius: "8px",
                  fontWeight: "600",
                  fontSize: "13px",
                  cursor: "pointer",
                  backgroundColor: sharedView === tab.key ? "#333" : "#fff",
                  color: sharedView === tab.key ? "#fff" : "#333",
                  border: `1px solid ${sharedView === tab.key ? "#333" : "#e0e0e0"}`,
                }}
                type="button"
              >
                {tab.icon} {tab.label}
              </button>
            ))}
          </div>

          {sharedView === "timeline" && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "0.5rem",
                marginBottom: relativeDayLabel ? "0.4rem" : "1.5rem",
              }}
            >
              <button
                style={styles.cancelButton}
                onClick={() => {
                  const d = parseLocalDate(date);
                  d.setDate(d.getDate() - 1);
                  setDate(formatDateLocal(d));
                }}
              >
                ‹
              </button>
              <input
                type="date"
                aria-label="Viewed date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                style={{ ...styles.input, width: "auto" }}
              />
              <button
                style={styles.cancelButton}
                onClick={() => {
                  const d = parseLocalDate(date);
                  d.setDate(d.getDate() + 1);
                  setDate(formatDateLocal(d));
                }}
              >
                ›
              </button>
            </div>
          )}
          {sharedView === "timeline" && relativeDayLabel && (
            <div
              style={{
                textAlign: "center",
                color: "#856404",
                fontSize: "13px",
                fontWeight: "600",
                marginBottom: "1.25rem",
              }}
            >
              {relativeDayLabel}
            </div>
          )}
          {actionError && sharedView !== "plan" && (
            <p role="alert" style={{ color: "#e74c3c" }}>
              {actionError}
            </p>
          )}

          {/* Adding is what's done most here, so it comes first. */}
          {sharedView === "timeline" && isEditor && editingId === null && (
            <div id="shared-add-entry-card" style={styles.card}>
              <div
                style={{
                  ...styles.cardTitle,
                  cursor: adding || importing ? "default" : "pointer",
                }}
                onClick={
                  adding || importing
                    ? undefined
                    : () => setAddOpen((open) => !open)
                }
              >
                <span>➕ Add Entry</span>
                {!adding && !importing && (
                  <span style={{ fontSize: "14px", color: "#666" }}>
                    {addOpen ? "▲" : "▼"}
                  </span>
                )}
              </div>
              {(addOpen || adding) && !isOwnerToday && (
                <div
                  style={{
                    backgroundColor: "#fff3cd",
                    border: "1px solid #f0c36d",
                    borderRadius: "8px",
                    padding: "0.6rem 0.9rem",
                    fontSize: "13px",
                    color: "#856404",
                    marginBottom: "1rem",
                  }}
                >
                  ⚠️ This will be added to{" "}
                  {parseLocalDate(date).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
                  , not today.{" "}
                  <span
                    onClick={() =>
                      setDate(localDate(Date.now(), state.appSettings.timezone))
                    }
                    style={{
                      fontWeight: "600",
                      textDecoration: "underline",
                      cursor: "pointer",
                    }}
                  >
                    Add to today instead
                  </span>
                </div>
              )}
              {adding && (
                <EntryForm
                  styles={styles}
                  category={adding}
                  initial={null}
                  initialDate={date}
                  busy={busy}
                  weightUnit={weightUnit}
                  targetWeight={state.appSettings.targetWeight}
                  typicalSymptoms={state.appSettings.typicalSymptoms || []}
                  onAddTypical={isEditor ? addTypicalSymptom : undefined}
                  onCancel={() => setAdding(null)}
                  onSubmit={(data, entryDate) =>
                    saveEntry(adding, data, null, entryDate)
                  }
                />
              )}
              {importNotice && !adding && !importing && (
                <div
                  role="status"
                  style={{
                    backgroundColor: "#eafaf1",
                    border: "1px solid #27ae60",
                    borderRadius: "8px",
                    padding: "0.6rem 0.9rem",
                    fontSize: "14px",
                    color: "#1e7e4f",
                    marginBottom: "0.75rem",
                  }}
                >
                  {importNotice}
                </div>
              )}
              {screenshotImport && !adding && (
                <ScreenshotImport
                  owner={owner}
                  state={state}
                  rows={rows}
                  styles={styles}
                  viewedDate={date}
                  today={today}
                  weightUnit={weightUnit}
                  formatTime12h={formatTime12h}
                  parseLocalDate={parseLocalDate}
                  onActiveChange={setImporting}
                  onSaved={async (count) => {
                    await refetch();
                    setImportNotice(
                      `Added ${count} ${count === 1 ? "entry" : "entries"} from the screenshot.`,
                    );
                  }}
                  renderEditor={(item, onSubmit, onCancel) => (
                    <EntryForm
                      styles={styles}
                      category={item.category}
                      initial={item.data}
                      initialDate={item.date}
                      busy={false}
                      weightUnit={weightUnit}
                      targetWeight={state.appSettings.targetWeight}
                      typicalSymptoms={state.appSettings.typicalSymptoms || []}
                      onAddTypical={isEditor ? addTypicalSymptom : undefined}
                      onCancel={onCancel}
                      onSubmit={onSubmit}
                    />
                  )}
                />
              )}
              {addOpen && !adding && !importing && (
                <div
                  style={{
                    display: "flex",
                    gap: "0.5rem",
                    flexWrap: "wrap",
                  }}
                >
                  {ENTRY_CATEGORIES.map((opt) => (
                    <button
                      key={opt.category}
                      style={styles.button}
                      onClick={() => {
                        setImportNotice("");
                        setAdding(opt.category);
                      }}
                    >
                      {opt.icon} {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {sharedView === "timeline" &&
            isOwnerToday &&
            (() => {
              const now = new Date();
              const nowTotalMin = now.getHours() * 60 + now.getMinutes();
              const allPendingItems = planForDay(
                state,
                today,
                scheduledOn,
              ).filter(
                ({ item, done, failed }) =>
                  !done && !failed && !item.movedAway && item.time,
              );
              if (allPendingItems.length === 0) return null;
              const nearestTime = allPendingItems[0].item.time;
              const upcomingItems = allPendingItems.filter(
                ({ item }) => item.time === nearestTime,
              );
              return (
                <div id="shared-upcoming-card" style={styles.card}>
                  <div style={styles.cardTitle}>🔔 Upcoming</div>
                  {upcomingItems.map(({ item, type, scheduledDate, rowId }) => {
                    const typeIcon = PLAN_ICON[PLAN_CATEGORY[type]];
                    const [h, m] = item.time.split(":").map(Number);
                    const scheduledMin = h * 60 + m;
                    const diffMin = scheduledMin - nowTotalMin;
                    let urgencyColor, urgencyBg;
                    if (diffMin > 60) {
                      urgencyColor = "#999";
                      urgencyBg = "#f5f5f5";
                    } else if (diffMin > 0) {
                      urgencyColor = "#27ae60";
                      urgencyBg = "#eafaf1";
                    } else if (diffMin > -60) {
                      urgencyColor = "#856404";
                      urgencyBg = "#fff3cd";
                    } else {
                      urgencyColor = "#c0392b";
                      urgencyBg = "#fdecea";
                    }
                    if (isEditor && confirmingUpcomingId === rowId) {
                      return (
                        <div
                          key={rowId}
                          style={{
                            padding: "1rem 1.25rem",
                            backgroundColor: "#fff",
                            border: "2px solid #333",
                            borderRadius: "8px",
                            marginBottom: "0.75rem",
                          }}
                        >
                          <div
                            style={{
                              fontWeight: "600",
                              fontSize: "17px",
                              marginBottom: "0.75rem",
                            }}
                          >
                            {typeIcon} {item.name}
                          </div>
                          <MoveTime
                            item={item}
                            styles={styles}
                            formatTime12h={formatTime12h}
                            scheduledDate={scheduledDate}
                            viewedDate={today}
                            onMove={async (time, date) => {
                              if (
                                await movePlanItem(
                                  item,
                                  type,
                                  scheduledDate,
                                  time,
                                  date,
                                )
                              ) {
                                setConfirmingUpcomingId(null);
                                setConfirmNotes("");
                              }
                            }}
                          >
                            <label style={{ fontSize: "13px", color: "#666" }}>
                              Time
                            </label>
                            <input
                              type="time"
                              value={confirmTime}
                              onChange={(e) => setConfirmTime(e.target.value)}
                              style={styles.editInput}
                            />
                            <label style={{ fontSize: "13px", color: "#666" }}>
                              Notes (optional)
                            </label>
                            <textarea
                              placeholder="e.g., dosage, duration..."
                              value={confirmNotes}
                              onChange={(e) => setConfirmNotes(e.target.value)}
                              style={{
                                ...styles.editInput,
                                minHeight: "60px",
                              }}
                            />
                            <div
                              style={{
                                display: "flex",
                                gap: "0.5rem",
                                marginTop: "0.5rem",
                                flexWrap: "wrap",
                                alignItems: "center",
                              }}
                            >
                              <button
                                disabled={busy}
                                onClick={() =>
                                  confirmUpcomingDone(
                                    item,
                                    type,
                                    confirmTime,
                                    confirmNotes,
                                    today,
                                    scheduledDate,
                                  )
                                }
                                style={styles.saveButton}
                              >
                                Confirm
                              </button>
                              <button
                                disabled={busy}
                                onClick={() => {
                                  setConfirmingUpcomingId(null);
                                  setConfirmNotes("");
                                }}
                                style={styles.cancelButton}
                              >
                                Cancel
                              </button>
                              <span
                                onClick={() =>
                                  !busy &&
                                  markUpcomingSkipped(item, type, scheduledDate)
                                }
                                style={{
                                  color: "#e74c3c",
                                  fontWeight: "700",
                                  fontSize: "15px",
                                  cursor: "pointer",
                                  marginLeft: "auto",
                                }}
                              >
                                Mark as Skipped
                              </span>
                            </div>
                          </MoveTime>
                        </div>
                      );
                    }
                    return (
                      <div
                        key={rowId}
                        onClick={
                          isEditor
                            ? () => {
                                setConfirmingUpcomingId(rowId);
                                setConfirmTime(
                                  localTime(
                                    Date.now(),
                                    state.appSettings.timezone,
                                  ),
                                );
                              }
                            : undefined
                        }
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "0.75rem",
                          padding: "1rem 1.25rem",
                          backgroundColor: urgencyBg,
                          border: `2px solid ${urgencyColor}`,
                          borderRadius: "8px",
                          marginBottom: "0.75rem",
                          cursor: isEditor ? "pointer" : "default",
                        }}
                      >
                        <div style={{ fontSize: "18px" }}>{typeIcon}</div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div
                            style={{
                              fontWeight: "600",
                              fontSize: "17px",
                              color: "#333",
                            }}
                          >
                            {item.name}
                          </div>
                          {item.moved && (
                            <div
                              style={{
                                fontSize: "13px",
                                color: "#888",
                                marginTop: "2px",
                              }}
                            >
                              {movedNote(item, formatTime12h)}
                            </div>
                          )}
                        </div>
                        <div
                          style={{
                            fontSize: "14px",
                            color: urgencyColor,
                            fontWeight: "600",
                          }}
                        >
                          {diffMin <= -60
                            ? `Overdue · ${formatTime12h(item.time)}`
                            : diffMin <= 0
                              ? `Due now · ${formatTime12h(item.time)}`
                              : formatTime12h(item.time)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })()}

          {sharedView === "stats" && (
            <SharedStats
              state={state}
              styles={styles}
              parseLocalDate={parseLocalDate}
              formatDateLocal={formatDateLocal}
              formatTime12h={formatTime12h}
              canEdit={(item) => isEditor && item.category !== "fasting"}
              renderEditor={(item, entryDate, onDone) => (
                <EntryForm
                  styles={styles}
                  category={item.category}
                  initial={item.entry}
                  initialDate={entryDate}
                  busy={busy}
                  weightUnit={weightUnit}
                  targetWeight={state.appSettings.targetWeight}
                  typicalSymptoms={state.appSettings.typicalSymptoms || []}
                  onAddTypical={isEditor ? addTypicalSymptom : undefined}
                  addedBy={item.addedByEmail}
                  onCancel={onDone}
                  onSubmit={async (data, newDate) => {
                    if (
                      await saveEntry(item.category, data, item, newDate, {
                        stay: true,
                      })
                    )
                      onDone();
                  }}
                  onDelete={async () => {
                    if (await deleteEntry(item)) onDone();
                  }}
                />
              )}
            />
          )}

          {sharedView === "plan" && (
            <SharedPlan
              owner={owner}
              state={state}
              styles={styles}
              formatTime12h={formatTime12h}
              onChanged={refetch}
              today={today}
              date={date}
              setDate={setDate}
              parseLocalDate={parseLocalDate}
              formatDateLocal={formatDateLocal}
              confirmUpcomingDone={confirmUpcomingDone}
              markUpcomingSkipped={markUpcomingSkipped}
              clearPlanMark={clearPlanMark}
              movePlanItem={movePlanItem}
              saveTypicalSymptoms={saveTypicalSymptoms}
              color={color}
            />
          )}

          {sharedView === "timeline" && (
            <>
              <div style={styles.card}>
                {items.length === 0 && (
                  <div style={styles.emptyState}>Nothing logged this day.</div>
                )}
                {items.map((item) => {
                  const editable = isEditor && item.category !== "fasting";
                  if (editingId === item.id)
                    return (
                      <EntryForm
                        key={item.id}
                        styles={styles}
                        category={item.category}
                        initial={item.entry}
                        initialDate={date}
                        busy={busy}
                        weightUnit={weightUnit}
                        targetWeight={state.appSettings.targetWeight}
                        typicalSymptoms={
                          state.appSettings.typicalSymptoms || []
                        }
                        onAddTypical={isEditor ? addTypicalSymptom : undefined}
                        addedBy={item.addedByEmail}
                        onCancel={() => setEditingId(null)}
                        onSubmit={(data, entryDate) =>
                          saveEntry(item.category, data, item, entryDate)
                        }
                        onDelete={() => deleteEntry(item)}
                      />
                    );
                  // Rows without an editor reveal "Added by" on tap instead.
                  const revealable = !editable && Boolean(item.addedByEmail);
                  return (
                    <div
                      key={item.id}
                      style={{
                        ...styles.entry,
                        cursor: editable || revealable ? "pointer" : "default",
                      }}
                      onClick={
                        editable
                          ? () => setEditingId(item.id)
                          : revealable
                            ? () =>
                                setRevealedId((id) =>
                                  id === item.id ? null : item.id,
                                )
                            : undefined
                      }
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          gap: "0.75rem",
                        }}
                      >
                        <strong>
                          {item.icon} {item.label}
                        </strong>
                        <span
                          style={{
                            ...styles.entryMeta,
                            whiteSpace: "nowrap",
                            flexShrink: 0,
                          }}
                        >
                          {timeRangeLabel(item.time, item.until, formatTime12h)}
                        </span>
                      </div>
                      {item.detail && (
                        <div style={{ marginTop: "0.3rem", color: "#666" }}>
                          {item.detail.split("\n").map((line, j) => (
                            <div key={j} style={{ whiteSpace: "pre-line" }}>
                              <NoteLine line={line} collapsible />
                            </div>
                          ))}
                        </div>
                      )}
                      {revealable && revealedId === item.id && (
                        <AddedBy email={item.addedByEmail} />
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
