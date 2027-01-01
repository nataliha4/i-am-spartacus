import { useEffect, useState } from "react";
import { HOME_CARDS } from "../../shared/model";
import { decimalToHoursMinutes } from "../../shared/units";

// Every card a Home can show. `untracked` names the Do not track setting
// that hides a card whatever Home cards says.
export const HOME_CARD_INFO = {
  fasting: { label: "⏳ Fasting", untracked: "hideFastingCard" },
  weight: { label: "⚖️ Weight", untracked: "hideWeightCard" },
  upcoming: { label: "🔔 Upcoming" },
  today: { label: "🧾 Day Timeline" },
  vitals: { label: "🩺 Blood Pressure", untracked: "hideVitalsCard" },
  sleep: { label: "😴 Sleep", untracked: "hideSleepCard" },
};

/**
 * The cards in the order Home shows them: the saved order (a card added to
 * the app later goes at the end), each with whether it's ticked and whether
 * Do not track hides it anyway.
 */
export function homeCardLayout(settings) {
  const saved = settings.homeCards;
  const order = [
    ...(saved?.order || []).filter((id) => HOME_CARD_INFO[id]),
    ...HOME_CARDS.filter((id) => !saved?.order?.includes(id)),
  ];
  const hidden = new Set(saved?.hidden || []);
  return order.map((id) => ({
    id,
    ...HOME_CARD_INFO[id],
    ticked: !hidden.has(id),
    tracked:
      !HOME_CARD_INFO[id].untracked || !settings[HOME_CARD_INFO[id].untracked],
  }));
}

const cardName = (card) => card.label.replace(/^\S+\s/, "");

/** Where each card goes on Home (a CSS order), or null when it's not shown. */
export function homeCardPlaces(settings) {
  const places = {};
  homeCardLayout(settings).forEach((card, index) => {
    places[card.id] = card.ticked && card.tracked ? index : null;
  });
  return places;
}

export function homeCardsSummary(settings) {
  const layout = homeCardLayout(settings);
  const untracked = layout
    .filter((card) => !card.tracked)
    .map((card) => cardName(card));
  const notTracking = untracked.length
    ? ` · not tracking ${untracked.join(", ")}`
    : "";
  if (!settings.homeCards && !untracked.length)
    return "All cards, in the usual order";
  const shown = layout
    .filter((card) => card.ticked && card.tracked)
    .map((card) => cardName(card));
  if (shown.length === 0) return `No cards${notTracking}`;
  const more = shown.length > 3 ? `, +${shown.length - 3} more` : "";
  return `${shown.slice(0, 3).join(", ")}${more}${notTracking}`;
}

/**
 * The cards split into what Home shows and what it doesn't, each in its
 * saved order. A card that isn't tracked is never shown.
 */
export function homeCardSections(settings) {
  const layout = homeCardLayout(settings);
  return {
    shown: layout.filter((card) => card.ticked && card.tracked),
    hidden: layout.filter((card) => !(card.ticked && card.tracked)),
  };
}

const DIVIDER = "divider";

/**
 * Two lists, "Shown on Home" and "Not shown": drag ⠿ (or use ▲ ▼, which
 * cross the divider at its edge) to order and show or hide cards. Track
 * is the category's Do not track setting, turned around: untracking a card
 * takes it off Home, tracking it again brings it back at the bottom.
 * Every change is saved at once.
 */
export function HomeCardsEditor({
  settings: saved,
  onSave,
  color,
  whose,
  canTrack = true,
}) {
  // A change shows at once, while it saves; the saved settings take over
  // once they've caught up (or straight away if the save fails).
  const [draft, setDraft] = useState(null);
  const savedKey = JSON.stringify([
    saved.homeCards ?? null,
    ...Object.values(HOME_CARD_INFO)
      .filter((info) => info.untracked)
      .map((info) => !!saved[info.untracked]),
  ]);
  useEffect(() => setDraft(null), [savedKey]);
  const settings = draft ?? saved;
  const { shown, hidden } = homeCardSections(settings);
  // One list with the divider in it, so a move is just a splice.
  const items = [...shown, DIVIDER, ...hidden];
  const dividerAt = shown.length;
  const [dragging, setDragging] = useState(null);
  const [over, setOver] = useState(null);
  const commit = (next) => {
    setDraft(next);
    Promise.resolve(onSave(next)).then(
      (ok) => ok === false && setDraft(null),
      () => setDraft(null),
    );
  };
  // Save a new arrangement: what's above the divider shows. A card that
  // isn't tracked comes onto Home only by tracking it again.
  const save = (list, extra = {}) => {
    const at = list.indexOf(DIVIDER);
    const up = list.slice(0, at);
    const down = list.slice(at + 1);
    const next = { ...settings, ...extra };
    for (const card of up)
      if (card.untracked && next[card.untracked]) {
        if (!canTrack) return;
        next[card.untracked] = false;
      }
    commit({
      ...next,
      homeCards: {
        order: [...up, ...down].map((card) => card.id),
        hidden: down
          .filter((card) => !card.untracked || !next[card.untracked])
          .map((card) => card.id),
      },
    });
  };
  const move = (from, to) => {
    if (to < 0 || to >= items.length || from === to) return;
    if (items[from] === DIVIDER) return;
    const list = [...items];
    const [card] = list.splice(from, 1);
    list.splice(to, 0, card);
    save(list);
  };
  const setTracked = (card, track) => {
    const list = items.filter((item) => item !== card);
    const at = list.indexOf(DIVIDER);
    // Tracked again: the bottom of Shown. Untracked: the top of Not shown.
    list.splice(track ? at : at + 1, 0, card);
    save(list, { [card.untracked]: !track });
  };
  const indexAt = (x, y) => {
    const row = document
      .elementFromPoint(x, y)
      ?.closest?.("[data-home-card-index]");
    return row ? Number(row.getAttribute("data-home-card-index")) : null;
  };
  const arrow = {
    border: 0,
    background: "none",
    color: "#888",
    fontSize: "15px",
    padding: "0.2rem 0.35rem",
    cursor: "pointer",
  };
  const heading = (text, trackLabel) => (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "flex-end",
        margin: "0.9rem 0.25rem 0.1rem",
      }}
    >
      <span style={{ fontSize: "14px", fontWeight: 700, color: "#444" }}>
        {text}
      </span>
      {trackLabel && (
        <span
          style={{
            fontSize: "11px",
            fontWeight: 700,
            color: "#888",
            width: "34px",
            textAlign: "center",
            marginRight: "74px",
          }}
        >
          Track
        </span>
      )}
    </div>
  );
  const dropHint = (index, text) => (
    <div
      data-home-card-index={index}
      style={{
        border: `2px dashed ${over === index && dragging !== null ? color : "#ccc"}`,
        borderRadius: "9px",
        padding: "0.7rem",
        marginTop: "0.4rem",
        fontSize: "13px",
        color: "#888",
        textAlign: "center",
      }}
    >
      {text}
    </div>
  );
  const row = (card, index) => {
    const onHome = index < dividerAt;
    const crossesDown = index === dividerAt - 1;
    const crossesUp = index === dividerAt + 1;
    const blockedUp = crossesUp && !card.tracked && !canTrack;
    const name = cardName(card);
    return (
      <li
        key={card.id}
        data-home-card-index={index}
        data-testid={`home-card-${card.id}`}
        data-section={onHome ? "shown" : "hidden"}
        style={{
          display: "flex",
          alignItems: "center",
          gap: "0.5rem",
          background: "#fff",
          border: `1.5px solid ${over === index && dragging !== null ? color : "#e3e3e3"}`,
          borderRadius: "9px",
          padding: "0.35rem 0.5rem",
          marginTop: "0.4rem",
          opacity: dragging === index ? 0.5 : 1,
        }}
      >
        <span
          aria-hidden="true"
          title="Drag to move"
          onPointerDown={(event) => {
            event.preventDefault();
            event.currentTarget.setPointerCapture?.(event.pointerId);
            setDragging(index);
            setOver(index);
          }}
          onPointerMove={(event) => {
            if (dragging === null) return;
            const at = indexAt(event.clientX, event.clientY);
            if (at !== null) setOver(at);
          }}
          onPointerUp={() => {
            if (dragging !== null && over !== null)
              move(dragging, Math.min(over, items.length - 1));
            setDragging(null);
            setOver(null);
          }}
          onPointerCancel={() => {
            setDragging(null);
            setOver(null);
          }}
          style={{
            color: "#aaa",
            fontSize: "18px",
            cursor: "grab",
            touchAction: "none",
            userSelect: "none",
            padding: "0 0.15rem",
          }}
        >
          ⠿
        </span>
        <span
          style={{
            flex: 1,
            fontSize: "15px",
            minWidth: 0,
            color: onHome ? "#222" : "#777",
          }}
        >
          {card.label}
          {!card.tracked && (
            <span
              style={{
                display: "block",
                fontSize: "12px",
                color: "#999",
                lineHeight: 1.1,
              }}
            >
              not tracked
            </span>
          )}
        </span>
        <span
          style={{ width: "34px", display: "flex", justifyContent: "center" }}
        >
          {card.untracked && (
            <input
              type="checkbox"
              aria-label={`Track ${name}`}
              checked={card.tracked}
              disabled={!canTrack}
              onChange={(event) => setTracked(card, event.target.checked)}
              style={{ accentColor: color, width: 18, height: 18 }}
            />
          )}
        </span>
        <button
          type="button"
          aria-label={crossesUp ? `Show ${name} on Home` : `Move ${name} up`}
          disabled={index === 0 || blockedUp}
          onClick={() => move(index, index - 1)}
          style={{
            ...arrow,
            color: crossesUp && !blockedUp ? color : arrow.color,
            opacity: index === 0 || blockedUp ? 0.3 : 1,
          }}
        >
          ▲
        </button>
        <button
          type="button"
          aria-label={
            crossesDown ? `Hide ${name} from Home` : `Move ${name} down`
          }
          disabled={index === items.length - 1}
          onClick={() => move(index, index + 1)}
          style={{
            ...arrow,
            color: crossesDown ? color : arrow.color,
            opacity: index === items.length - 1 ? 0.3 : 1,
          }}
        >
          ▼
        </button>
      </li>
    );
  };
  const list = { listStyle: "none", margin: 0, padding: 0 };
  return (
    <div>
      {heading(`Shown on ${whose === "your" ? "Home" : `${whose} Home`}`, true)}
      {shown.length === 0 ? (
        dropHint(0, "Drag a card here to show it on Home")
      ) : (
        <ul aria-label="Shown on Home" style={list}>
          {shown.map((card, index) => row(card, index))}
        </ul>
      )}
      <div data-home-card-index={dividerAt}>{heading("Not shown")}</div>
      {hidden.length === 0 ? (
        dropHint(dividerAt + 1, "Drag a card here to hide it from Home")
      ) : (
        <ul aria-label="Not shown" style={list}>
          {hidden.map((card, index) => row(card, dividerAt + 1 + index))}
        </ul>
      )}
      {!canTrack && (
        <div style={{ fontSize: "12px", color: "#888", marginTop: "0.5rem" }}>
          What&apos;s tracked can only be changed in their own Settings, for
          now.
        </div>
      )}
      {settings.homeCards && (
        <button
          type="button"
          onClick={() => {
            const { homeCards: _reset, ...rest } = settings;
            commit(rest);
          }}
          style={{
            border: 0,
            background: "none",
            padding: 0,
            marginTop: "0.7rem",
            color,
            fontSize: "14px",
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          ↺ Revert to default
        </button>
      )}
    </div>
  );
}

/** "today, 8:05 AM", "yesterday, 7:00 AM" or "Mon Dec 22, 7:00 AM". */
function whenLabel(date, time, today, yesterday, formatTime12h) {
  const day =
    date === today
      ? "today"
      : date === yesterday
        ? "yesterday"
        : new Date(`${date}T12:00:00`).toLocaleDateString(undefined, {
            weekday: "short",
            month: "short",
            day: "numeric",
          });
  return time ? `${day}, ${formatTime12h(time)}` : day;
}

/** The newest entry of a category, across every day. */
function latestEntry(entries, category) {
  const dates = Object.keys(entries || {})
    .sort()
    .reverse();
  for (const date of dates) {
    const list = entries[date]?.[category];
    if (Array.isArray(list) && list.length) {
      const entry = [...list].sort((a, b) =>
        String(b.time || "").localeCompare(String(a.time || "")),
      )[0];
      return { date, entry };
    }
  }
  return null;
}

const READING = {
  vitals: {
    title: "🩺 Blood Pressure",
    name: "Blood Pressure",
    text: (entry) =>
      `${entry.systolic}/${entry.diastolic}${entry.pulse ? `, pulse ${entry.pulse}` : ""}`,
  },
  sleep: {
    title: "😴 Sleep",
    name: "Sleep",
    text: (entry) => {
      const { hours, minutes } = decimalToHoursMinutes(
        Number(entry.totalHours),
      );
      return minutes ? `${hours}h ${minutes}m` : `${hours}h`;
    },
  },
};

/**
 * Home's Blood Pressure or Sleep card: the last reading, and + to log a new
 * one right here.
 */
export function LastReadingCard({ model, category, place }) {
  const {
    styles,
    entries,
    getTodayDateKey,
    formatTime12h,
    addEntryPlace,
    setAddEntryPlace,
    setAddEntryType,
    canEdit,
  } = model;
  const [notice, setNotice] = useState("");
  const info = READING[category];
  const today = getTodayDateKey();
  const before = new Date(`${today}T12:00:00`);
  before.setDate(before.getDate() - 1);
  const yesterday = `${before.getFullYear()}-${String(before.getMonth() + 1).padStart(2, "0")}-${String(before.getDate()).padStart(2, "0")}`;
  const latest = latestEntry(entries, category);
  const adding = addEntryPlace === category;
  return (
    <div id={`${category}-home-card`} style={{ ...styles.card, order: place }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: "0.5rem",
        }}
      >
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: "19px", fontWeight: 700 }}>{info.title}</div>
          <div
            data-testid={`${category}-last-reading`}
            style={{ fontSize: "15px", color: "#555", marginTop: "0.2rem" }}
          >
            {latest
              ? `${info.text(latest.entry)} · ${whenLabel(latest.date, latest.entry.time, today, yesterday, formatTime12h)}`
              : "Nothing logged yet"}
          </div>
        </div>
        {canEdit && !adding && (
          <button
            type="button"
            aria-label={`Add a ${info.name} reading`}
            onClick={() => {
              setNotice("");
              setAddEntryType(category);
              setAddEntryPlace(category);
            }}
            style={{
              flexShrink: 0,
              width: 40,
              height: 40,
              borderRadius: "50%",
              border: "2px solid #e0e0e0",
              background: "#fff",
              fontSize: "22px",
              fontWeight: 700,
              lineHeight: 1,
              color: "#555",
              cursor: "pointer",
            }}
          >
            +
          </button>
        )}
      </div>
      {notice && !adding && (
        <div
          role="status"
          style={{ marginTop: "0.4rem", fontSize: "15px", color: "#1e7e4f" }}
        >
          ✓ {notice}
        </div>
      )}
      {adding &&
        model.renderAddEntryCard({
          onClose: (message) => {
            setAddEntryPlace(null);
            if (message) setNotice(message);
          },
        })}
    </div>
  );
}
