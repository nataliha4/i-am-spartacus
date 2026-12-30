import { useEffect, useRef, useState } from "react";
import { localDate } from "../../shared/model";
import ForTheDoctor from "./ForTheDoctor";
import PastVisits from "./PastVisits";
import { readNextSteps, useVisitReading } from "./NextSteps";
import { PendingPhotos, keepVisitPhotos } from "./KeptPhotos";
import {
  dateChip,
  daysUntil,
  nextWindowText,
  nextYearly,
  splitVisits,
  whenLabel,
  windowChip,
  windowNote,
  windowState,
} from "./visitDates";

const PURPLE = "#6b46c1";
const linkStyle = {
  border: 0,
  padding: 0,
  background: "transparent",
  color: PURPLE,
  fontSize: "15px",
  fontWeight: 700,
  cursor: "pointer",
};
const fieldStyle = {
  width: "100%",
  padding: "0.65rem 0.75rem",
  fontSize: "16px",
  border: "2px solid #d0d0d0",
  borderRadius: "8px",
  boxSizing: "border-box",
  background: "#fff",
  fontFamily: "inherit",
};
const labelStyle = {
  display: "block",
  fontWeight: 700,
  fontSize: "15px",
  margin: "0.75rem 0 0.35rem",
  color: "#333",
};
const hintStyle = { fontSize: "13px", color: "#777", marginTop: "0.3rem" };

/** What a visit record holds, without the bookkeeping fields. */
function visitData(visit) {
  const { id: _id, _revision: _rev, ...data } = visit;
  return data;
}

/** The small calendar square on each visit row. */
function Chip({ top, text, dashed }) {
  return (
    <div
      aria-hidden="true"
      style={{
        flex: "none",
        width: "46px",
        borderRadius: "8px",
        overflow: "hidden",
        textAlign: "center",
        background: "#fff",
        border: `1px ${dashed ? "dashed" : "solid"} #ccc`,
        fontWeight: 800,
        color: dashed ? "#666" : "#333",
      }}
    >
      <div
        style={{
          background: dashed ? "#9aa5b1" : "#e74c3c",
          color: "#fff",
          fontSize: "10px",
          padding: "1px 0",
          lineHeight: 1.3,
        }}
      >
        {top}
      </div>
      <div
        style={{
          fontSize: dashed ? "12px" : "18px",
          padding: dashed ? "5px 2px" : "2px 0",
          lineHeight: 1.2,
        }}
      >
        {text}
      </div>
    </div>
  );
}

/** Row colors: purple within a week, amber once past and still open. */
function rowColors(days) {
  if (days < 0) return { border: "#e0a800", background: "#fff8e1" };
  if (days <= 7) return { border: PURPLE, background: "#f6f2ff" };
  return { border: "#e0e0e0", background: "#fff" };
}

/**
 * Booked visits in the next week (and past ones still open), for Home's
 * Upcoming card. Tapping one opens it on the Plan screen.
 */
export function UpcomingVisitRows({ visits, today, formatTime12h, onOpen }) {
  if (!visits.length) return null;
  return (
    <div id="upcoming-visits">
      {visits.map((visit) => {
        const days = daysUntil(visit.date, today);
        const chip = dateChip(visit.date);
        const colors = rowColors(days);
        return (
          <button
            key={visit.id}
            type="button"
            onClick={() => onOpen(visit.id)}
            style={{
              display: "flex",
              gap: "0.75rem",
              alignItems: "center",
              width: "100%",
              textAlign: "left",
              padding: "0.65rem 0.75rem",
              marginBottom: "0.6rem",
              borderRadius: "10px",
              border: `2px solid ${colors.border}`,
              background: colors.background,
              cursor: "pointer",
              font: "inherit",
              color: "#333",
            }}
          >
            <Chip top={chip.month} text={chip.day} />
            <span style={{ minWidth: 0 }}>
              <span
                style={{ display: "block", fontWeight: 700, fontSize: "16px" }}
              >
                {visit.name}
              </span>
              <span
                style={{
                  display: "block",
                  fontSize: "13px",
                  color: "#666",
                  marginTop: "2px",
                }}
              >
                ⛑️{" "}
                {whenLabel(
                  visit,
                  today,
                  visit.time ? formatTime12h(visit.time) : "",
                )}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

const emptyForm = {
  id: null,
  name: "",
  mode: "booked",
  date: "",
  time: "",
  dueFrom: "",
  dueTo: "",
  yearly: false,
  notes: "",
};

/** The ⛑️ Medical Visits card on the Plan screen. */
export default function MedicalVisits({ model }) {
  const {
    styles,
    medicalVisits,
    setMedicalVisits,
    setTrackerState,
    appSettings,
    formatTime12h,
    openVisitId,
    setOpenVisitId,
  } = model;
  const today = localDate(Date.now(), appSettings.timezone);
  const { scheduled, toSchedule } = splitVisits(medicalVisits);
  const [form, setForm] = useState(null);
  const [formError, setFormError] = useState("");
  const [openId, setOpenId] = useState(null);
  const [howItWent, setHowItWent] = useState("");
  const [notice, setNotice] = useState(null);
  const [doctorOpen, setDoctorOpen] = useState(false);
  // Photos picked for the open visit, kept with its entry once it's Done.
  const [visitFiles, setVisitFiles] = useState([]);
  // Next steps being read from a just-finished visit's photos.
  const visitReading = useVisitReading();
  const [readStatus, setReadStatus] = useState(null);
  const readStepsFor = (name, entryId) => {
    setReadStatus({ name, state: "reading" });
    readNextSteps(setTrackerState, entryId)
      .then(({ kept }) =>
        setReadStatus({ name, state: "done", count: kept.length }),
      )
      .catch(() => setReadStatus({ name, state: "failed" }));
  };
  const cardRef = useRef(null);

  // Opened from Home's Upcoming card: show that visit, in view.
  useEffect(() => {
    if (!openVisitId) return;
    setOpenId(openVisitId);
    setHowItWent("");
    setVisitFiles([]);
    setOpenVisitId(null);
    requestAnimationFrame(() =>
      cardRef.current?.scrollIntoView({ block: "start" }),
    );
  }, [openVisitId, setOpenVisitId]);

  const startForm = (visit) => {
    setNotice(null);
    setFormError("");
    setOpenId(null);
    setForm(
      visit
        ? {
            id: visit.id,
            name: visit.name ?? "",
            mode: "booked",
            date: visit.date ?? "",
            time: visit.time ?? "",
            dueFrom: visit.dueFrom ?? "",
            dueTo: visit.dueTo ?? "",
            yearly: Boolean(visit.yearly),
            notes: visit.notes ?? "",
          }
        : { ...emptyForm },
    );
  };
  const field = (key) => (event) =>
    setForm((prev) => ({
      ...prev,
      [key]:
        event.target.type === "checkbox"
          ? event.target.checked
          : event.target.value,
    }));

  const saveForm = async () => {
    const name = form.name.trim();
    if (!name) return setFormError("Name the visit.");
    const data = { name };
    if (form.mode === "booked") {
      if (!form.date) return setFormError("Pick the date it's booked for.");
      data.date = form.date;
      if (form.time) data.time = form.time;
      // A booked visit remembers the months it was due, for next year.
      if (form.dueFrom) data.dueFrom = form.dueFrom;
      if (form.dueFrom && form.dueTo && form.dueTo !== form.dueFrom)
        data.dueTo = form.dueTo;
    } else {
      if (!form.dueFrom) return setFormError("Pick the month it's due.");
      if (form.dueTo && form.dueTo < form.dueFrom)
        return setFormError("The window has to end after it starts.");
      data.dueFrom = form.dueFrom;
      if (form.dueTo && form.dueTo !== form.dueFrom) data.dueTo = form.dueTo;
    }
    if (form.yearly) data.yearly = true;
    if (form.notes.trim()) data.notes = form.notes.trim();
    const id = form.id ?? crypto.randomUUID();
    const saved = await setMedicalVisits((prev) => ({
      ...prev,
      [id]: {
        ...data,
        id,
        ...(form.id && prev[form.id]
          ? { _revision: prev[form.id]._revision }
          : {}),
      },
    }));
    if (!saved) return;
    setForm(null);
    setNotice({ text: `✓ ${name} ${form.id ? "saved" : "added"}` });
  };

  const removeVisit = async (visit, verb) => {
    const saved = await setMedicalVisits((prev) => {
      const { [visit.id]: _gone, ...rest } = prev;
      return rest;
    });
    if (!saved) return;
    setForm(null);
    setOpenId(null);
    setNotice({
      text: `${visit.name} ${verb}`,
      undo: async () => {
        const id = crypto.randomUUID();
        if (
          await setMedicalVisits((prev) => ({
            ...prev,
            [id]: { ...visitData(visit), id },
          }))
        )
          setNotice(null);
      },
    });
  };

  const markDone = async (visit) => {
    const entryDate = visit.date <= today ? visit.date : today;
    const entryId = crypto.randomUUID();
    const entry = {
      event: visit.name,
      timestamp: new Date().toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      }),
      timezone: appSettings.timezone,
      id: entryId,
    };
    if (visit.time) entry.time = visit.time;
    const notes = howItWent.trim() || visit.notes;
    if (notes) entry.notes = notes;
    const next = visit.yearly ? nextYearly(visit) : null;
    const saved = await setTrackerState((prev) => {
      const day = prev.entries[entryDate] ?? {};
      const visits = { ...prev.medicalVisits };
      if (next)
        visits[visit.id] = {
          ...next,
          id: visit.id,
          _revision: visits[visit.id]?._revision,
        };
      else delete visits[visit.id];
      return {
        entries: {
          ...prev.entries,
          [entryDate]: {
            ...day,
            medical: [
              ...(Array.isArray(day.medical) ? day.medical : []),
              entry,
            ],
          },
        },
        medicalVisits: visits,
      };
    });
    if (!saved) return;
    // The visit is logged either way; photos that can't be kept are only
    // mentioned, and can be added from the Visit on the Timeline.
    let photoText = "";
    if (visitFiles.length)
      try {
        await keepVisitPhotos(entryId, visitFiles);
        photoText = ` 📷 ${visitFiles.length === 1 ? "Photo" : "Photos"} kept with it.`;
        if (visitReading) readStepsFor(visit.name, entryId);
      } catch {
        photoText =
          " The photos couldn't be kept; add them from the Visit on your Timeline.";
      }
    setVisitFiles([]);
    setOpenId(null);
    setHowItWent("");
    setNotice({
      text: `✓ ${visit.name} logged on your Timeline.${photoText}${
        next
          ? ` 🔁 Next one added to To schedule: ${nextWindowText(next)}.`
          : ""
      }`,
      undo: async () => {
        const restoreId = next ? visit.id : crypto.randomUUID();
        const undone = await setTrackerState((prev) => {
          const day = prev.entries[entryDate] ?? {};
          return {
            entries: {
              ...prev.entries,
              [entryDate]: {
                ...day,
                medical: (Array.isArray(day.medical) ? day.medical : []).filter(
                  (item) => item.id !== entryId,
                ),
              },
            },
            medicalVisits: {
              ...prev.medicalVisits,
              [restoreId]: {
                ...visitData(visit),
                id: restoreId,
                ...(next
                  ? { _revision: prev.medicalVisits[visit.id]?._revision }
                  : {}),
              },
            },
          };
        });
        if (undone) setNotice(null);
      },
    });
  };

  const sectionTitle = (text, first) => (
    <div
      style={{
        fontSize: "13px",
        fontWeight: 800,
        letterSpacing: "0.06em",
        textTransform: "uppercase",
        color: "#888",
        margin: first ? "0 0 0.5rem" : "1rem 0 0.5rem",
      }}
    >
      {text}
    </div>
  );
  const yearlyBadge = (
    <span
      style={{
        fontSize: "12px",
        background: "#eee",
        borderRadius: "10px",
        padding: "1px 7px",
        color: "#555",
        marginLeft: "0.35rem",
        fontWeight: 600,
        whiteSpace: "nowrap",
      }}
    >
      🔁 yearly
    </span>
  );
  const rowBase = {
    display: "flex",
    gap: "0.75rem",
    alignItems: "center",
    width: "100%",
    textAlign: "left",
    padding: "0.65rem 0.75rem",
    marginBottom: "0.6rem",
    borderRadius: "10px",
    cursor: "pointer",
    font: "inherit",
    color: "#333",
  };

  const renderScheduled = (visit) => {
    const days = daysUntil(visit.date, today);
    const chip = dateChip(visit.date);
    const colors = rowColors(days);
    const meta = [
      whenLabel(visit, today, visit.time ? formatTime12h(visit.time) : ""),
      visit.notes || null,
    ]
      .filter(Boolean)
      .join(" · ");
    if (openId === visit.id)
      return (
        <div
          key={visit.id}
          style={{
            background: "#fff",
            border: "2px solid #333",
            borderRadius: "10px",
            padding: "0.9rem",
            marginBottom: "0.6rem",
          }}
        >
          <div onClick={() => setOpenId(null)} style={{ cursor: "pointer" }}>
            <div style={{ fontWeight: 700, fontSize: "16px" }}>
              ⛑️ {visit.name}
              {visit.yearly && yearlyBadge}
            </div>
            <div style={{ fontSize: "13px", color: "#666", marginTop: "2px" }}>
              {meta}
            </div>
          </div>
          {days === 0 && !doctorOpen && (
            <ForTheDoctor model={model} today={today} />
          )}
          {days <= 0 && (
            <>
              <label style={labelStyle} htmlFor="visit-how-it-went">
                How did it go? (optional)
              </label>
              <textarea
                id="visit-how-it-went"
                value={howItWent}
                onChange={(e) => setHowItWent(e.target.value)}
                placeholder="e.g., PT twice a week, recheck in 6 weeks"
                style={{ ...fieldStyle, minHeight: "60px" }}
              />
              <div style={labelStyle}>📷 Photos (optional)</div>
              <PendingPhotos files={visitFiles} setFiles={setVisitFiles} />
              <div style={hintStyle}>
                e.g., the after-visit summary or a referral
              </div>
            </>
          )}
          <div
            style={{
              display: "flex",
              gap: "0.5rem",
              flexWrap: "wrap",
              alignItems: "center",
              marginTop: "0.75rem",
            }}
          >
            {days <= 0 && (
              <button
                type="button"
                onClick={() => markDone(visit)}
                style={{ ...styles.saveButton, background: "#333" }}
              >
                ✓ Done
              </button>
            )}
            <button
              type="button"
              onClick={() => startForm(visit)}
              style={styles.cancelButton}
            >
              📅 New date
            </button>
            <button
              type="button"
              onClick={() => removeVisit(visit, "cancelled")}
              style={{ ...linkStyle, color: "#e74c3c", marginLeft: "auto" }}
            >
              Cancel visit
            </button>
          </div>
          {days <= 0 && (
            <div style={hintStyle}>
              Done logs a ⛑️ Visit on {days === 0 ? "today's" : "that day's"}{" "}
              Timeline{visitFiles.length ? ", with its photos" : ""}.
            </div>
          )}
        </div>
      );
    return (
      <button
        key={visit.id}
        type="button"
        onClick={() => {
          setNotice(null);
          setForm(null);
          setHowItWent("");
          setVisitFiles([]);
          setOpenId(visit.id);
        }}
        style={{
          ...rowBase,
          border: `2px solid ${colors.border}`,
          background: colors.background,
        }}
      >
        <Chip top={chip.month} text={chip.day} />
        <span style={{ minWidth: 0 }}>
          <span style={{ display: "block", fontWeight: 700, fontSize: "16px" }}>
            {visit.name}
            {visit.yearly && yearlyBadge}
          </span>
          <span
            style={{
              display: "block",
              fontSize: "13px",
              color: days < 0 ? "#856404" : "#666",
              marginTop: "2px",
            }}
          >
            {meta}
          </span>
        </span>
      </button>
    );
  };

  const renderToSchedule = (visit) => {
    const state = windowState(visit, today);
    const chip = windowChip(visit, today);
    const overdue = state === "overdue";
    return (
      <button
        key={visit.id}
        type="button"
        onClick={() => startForm(visit)}
        style={{
          ...rowBase,
          border: `2px solid ${overdue ? "#e74c3c" : "#e0e0e0"}`,
          background: overdue ? "#fdecea" : "#fff",
        }}
      >
        <Chip top={chip.top} text={chip.text} dashed />
        <span style={{ minWidth: 0, flex: 1 }}>
          <span style={{ display: "block", fontWeight: 700, fontSize: "16px" }}>
            {visit.name}
            {visit.yearly && yearlyBadge}
          </span>
          <span
            style={{
              display: "block",
              fontSize: "13px",
              color: overdue ? "#c0392b" : "#666",
              marginTop: "2px",
            }}
          >
            {windowNote(visit, today)}
            {visit.notes ? ` · ${visit.notes}` : ""}
          </span>
        </span>
        <span style={{ ...linkStyle, flex: "none" }}>Set date</span>
      </button>
    );
  };

  const renderForm = () => {
    const segment = (mode, text) => (
      <button
        type="button"
        aria-pressed={form.mode === mode}
        onClick={() => setForm((prev) => ({ ...prev, mode }))}
        style={{
          flex: 1,
          border: 0,
          borderRadius: "6px",
          padding: "0.5rem 0.25rem",
          fontWeight: 700,
          fontSize: "14px",
          cursor: "pointer",
          background: form.mode === mode ? "#333" : "transparent",
          color: form.mode === mode ? "#fff" : "#333",
        }}
      >
        {text}
      </button>
    );
    return (
      <div
        id="visit-form"
        style={{
          background: "#fff",
          border: "2px solid #333",
          borderRadius: "10px",
          padding: "0.9rem",
          marginBottom: "0.75rem",
        }}
      >
        <div style={{ fontWeight: 700, fontSize: "17px" }}>
          {form.id ? "⛑️ Edit visit" : "⛑️ Add Medical Visit"}
        </div>
        <label style={labelStyle} htmlFor="visit-name">
          What
        </label>
        <input
          id="visit-name"
          value={form.name}
          onChange={field("name")}
          placeholder="e.g., Annual primary care"
          maxLength={200}
          style={fieldStyle}
        />
        <div style={labelStyle}>When</div>
        <div
          style={{
            display: "flex",
            gap: "2px",
            padding: "3px",
            border: "1px solid #e0e0e0",
            borderRadius: "8px",
            background: "#fff",
          }}
        >
          {segment("booked", "📅 Booked")}
          {segment("later", "🗓️ Not booked yet")}
        </div>
        {form.mode === "booked" ? (
          <div style={{ display: "flex", gap: "0.6rem" }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <label style={labelStyle} htmlFor="visit-date">
                Date
              </label>
              <input
                id="visit-date"
                type="date"
                value={form.date}
                onChange={field("date")}
                style={fieldStyle}
              />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <label style={labelStyle} htmlFor="visit-time">
                Time (optional)
              </label>
              <input
                id="visit-time"
                type="time"
                value={form.time}
                onChange={field("time")}
                style={fieldStyle}
              />
            </div>
          </div>
        ) : (
          <>
            <div style={{ display: "flex", gap: "0.6rem" }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <label style={labelStyle} htmlFor="visit-due-from">
                  Due from
                </label>
                <input
                  id="visit-due-from"
                  type="month"
                  value={form.dueFrom}
                  onChange={field("dueFrom")}
                  style={fieldStyle}
                />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <label style={labelStyle} htmlFor="visit-due-to">
                  Until (optional)
                </label>
                <input
                  id="visit-due-to"
                  type="month"
                  value={form.dueTo}
                  onChange={field("dueTo")}
                  style={fieldStyle}
                />
              </div>
            </div>
            <div style={hintStyle}>
              It&apos;s listed under &quot;To schedule&quot; until you set a
              date.
            </div>
          </>
        )}
        <label
          style={{
            display: "flex",
            gap: "0.5rem",
            alignItems: "center",
            marginTop: "0.9rem",
            fontWeight: 600,
            fontSize: "15px",
            cursor: "pointer",
          }}
        >
          <input
            type="checkbox"
            checked={form.yearly}
            onChange={field("yearly")}
            style={{ width: "20px", height: "20px" }}
          />
          🔁 Repeats yearly
        </label>
        {form.yearly && (
          <div style={{ ...hintStyle, marginLeft: "1.75rem" }}>
            When it&apos;s done, next year&apos;s visit is added to &quot;To
            schedule&quot; automatically.
          </div>
        )}
        <label style={labelStyle} htmlFor="visit-notes">
          Notes (optional)
        </label>
        <input
          id="visit-notes"
          value={form.notes}
          onChange={field("notes")}
          placeholder="e.g., Dr. Kim, fasting blood work"
          maxLength={2000}
          style={fieldStyle}
        />
        {formError && (
          <div role="alert" style={{ color: "#c0392b", marginTop: "0.6rem" }}>
            {formError}
          </div>
        )}
        <div
          style={{
            display: "flex",
            gap: "0.5rem",
            alignItems: "center",
            flexWrap: "wrap",
            marginTop: "0.9rem",
          }}
        >
          <button
            type="button"
            onClick={saveForm}
            style={{ ...styles.saveButton, background: "#333" }}
          >
            {form.id ? "Save" : "Add visit"}
          </button>
          <button
            type="button"
            onClick={() => setForm(null)}
            style={styles.cancelButton}
          >
            Cancel
          </button>
          {form.id && medicalVisits[form.id] && (
            <button
              type="button"
              onClick={() => removeVisit(medicalVisits[form.id], "removed")}
              style={{ ...linkStyle, color: "#e74c3c", marginLeft: "auto" }}
            >
              Remove visit
            </button>
          )}
        </div>
      </div>
    );
  };

  const empty = scheduled.length === 0 && toSchedule.length === 0;
  return (
    <div id="medical-visits-card" ref={cardRef} style={styles.card}>
      <div
        style={{
          ...styles.cardTitle,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: "0.5rem",
        }}
      >
        <span style={{ whiteSpace: "nowrap" }}>⛑️ Medical Visits</span>
        <button
          type="button"
          aria-expanded={doctorOpen}
          onClick={() => setDoctorOpen((open) => !open)}
          style={{ ...linkStyle, fontSize: "14px", whiteSpace: "nowrap" }}
        >
          🩺 For the doctor {doctorOpen ? "▲" : "▼"}
        </button>
      </div>
      {doctorOpen && <ForTheDoctor model={model} today={today} />}
      {readStatus && (
        <div
          role="status"
          data-testid="next-steps-status"
          style={{
            fontSize: "14px",
            color: readStatus.state === "failed" ? "#c0392b" : "#3d2a70",
            background: "#fbf9ff",
            border: "1px solid #d9cff2",
            borderRadius: "8px",
            padding: "0.5rem 0.65rem",
            marginBottom: "0.75rem",
          }}
        >
          {readStatus.state === "reading" &&
            `📋 Reading next steps from ${readStatus.name}'s photos…`}
          {readStatus.state === "done" &&
            (readStatus.count > 0
              ? `📋 ${readStatus.count} next ${readStatus.count === 1 ? "step" : "steps"} added to ${readStatus.name}: see 🗂️ Past visits.`
              : `📋 No next steps found in ${readStatus.name}'s photos.`)}
          {readStatus.state === "failed" &&
            `Couldn't read next steps for ${readStatus.name}. Try 📋 Read next steps in 🗂️ Past visits.`}
        </div>
      )}
      {notice && (
        <div
          role="status"
          style={{
            background: "#eafaf1",
            border: "2px solid #27ae60",
            borderRadius: "10px",
            padding: "0.65rem 0.75rem",
            fontSize: "14px",
            marginBottom: "0.75rem",
          }}
        >
          {notice.text}
          {notice.undo && (
            <>
              {" · "}
              <button
                type="button"
                onClick={notice.undo}
                style={{ ...linkStyle, fontSize: "14px" }}
              >
                Undo
              </button>
            </>
          )}
        </div>
      )}
      {form && !form.id && renderForm()}
      {empty && !form && (
        <div
          style={{ fontSize: "15px", color: "#666", marginBottom: "0.75rem" }}
        >
          No visits planned yet. Add booked appointments, and the ones you still
          need to schedule.
        </div>
      )}
      {scheduled.length > 0 && (
        <>
          {sectionTitle("Scheduled", true)}
          {scheduled.map((visit) =>
            form?.id === visit.id ? (
              <div key={visit.id}>{renderForm()}</div>
            ) : (
              renderScheduled(visit)
            ),
          )}
        </>
      )}
      {toSchedule.length > 0 && (
        <>
          {sectionTitle("To schedule", scheduled.length === 0)}
          {toSchedule.map((visit) =>
            form?.id === visit.id ? (
              <div key={visit.id}>{renderForm()}</div>
            ) : (
              renderToSchedule(visit)
            ),
          )}
        </>
      )}
      {!form && (
        <button
          type="button"
          onClick={() => startForm(null)}
          style={{ ...linkStyle, marginTop: "0.25rem" }}
        >
          + Add visit
        </button>
      )}
      <PastVisits
        entries={model.entries}
        formatTime12h={formatTime12h}
        setTrackerState={setTrackerState}
        visitReading={visitReading}
      />
    </div>
  );
}
