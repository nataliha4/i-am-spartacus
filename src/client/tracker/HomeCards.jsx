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

/** Where each card goes on Home (a CSS order), or null when it's not shown. */
export function homeCardPlaces(settings) {
  const places = {};
  homeCardLayout(settings).forEach((card, index) => {
    places[card.id] = card.ticked && card.tracked ? index : null;
  });
  return places;
}

export function homeCardsSummary(settings) {
  if (!settings.homeCards) return "All cards, in the usual order";
  const shown = homeCardLayout(settings)
    .filter((card) => card.ticked && card.tracked)
    .map((card) => card.label.replace(/^\S+\s/, ""));
  if (shown.length === 0) return "No cards";
  const more = shown.length > 3 ? `, +${shown.length - 3} more` : "";
  return `${shown.slice(0, 3).join(", ")}${more}`;
}

/**
 * Tick which cards Home shows, and put them in order by dragging ⠿ (or
 * with ▲ ▼). Every change is saved at once.
 */
export function HomeCardsEditor({ settings: saved, onSave, color, whose }) {
  // A change shows at once, while it saves; the saved settings take over
  // once they've caught up (or straight away if the save fails).
  const [draft, setDraft] = useState(null);
  const savedCards = JSON.stringify(saved.homeCards ?? null);
  useEffect(() => setDraft(null), [savedCards]);
  const settings = draft ?? saved;
  const layout = homeCardLayout(settings);
  const [dragging, setDragging] = useState(null);
  const [over, setOver] = useState(null);
  const commit = (next) => {
    setDraft(next);
    Promise.resolve(onSave(next)).then(
      (ok) => ok === false && setDraft(null),
      () => setDraft(null),
    );
  };
  const save = (cards) =>
    commit({
      ...settings,
      homeCards: {
        order: cards.map((card) => card.id),
        hidden: cards.filter((card) => !card.ticked).map((card) => card.id),
      },
    });
  const move = (from, to) => {
    if (to < 0 || to >= layout.length || from === to) return;
    const cards = [...layout];
    const [card] = cards.splice(from, 1);
    cards.splice(to, 0, card);
    void save(cards);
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
  return (
    <div>
      <div style={{ fontSize: "14px", color: "#666", marginBottom: "0.4rem" }}>
        Shown on {whose} Home, top to bottom.
      </div>
      <ul
        aria-label="Home cards"
        style={{ listStyle: "none", margin: 0, padding: 0 }}
      >
        {layout.map((card, index) => (
          <li
            key={card.id}
            data-home-card-index={index}
            data-testid={`home-card-${card.id}`}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.5rem",
              background: "#fff",
              border: `1.5px solid ${over === index && dragging !== null ? color : "#e3e3e3"}`,
              borderRadius: "9px",
              padding: "0.35rem 0.5rem",
              marginTop: "0.4rem",
              opacity: dragging === index ? 0.5 : card.tracked ? 1 : 0.6,
            }}
          >
            <span
              aria-hidden="true"
              title="Drag to reorder"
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
                if (dragging !== null && over !== null) move(dragging, over);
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
            <input
              type="checkbox"
              id={`home-card-${card.id}-shown`}
              checked={card.ticked}
              onChange={(event) =>
                void save(
                  layout.map((other) =>
                    other.id === card.id
                      ? { ...other, ticked: event.target.checked }
                      : other,
                  ),
                )
              }
              style={{ accentColor: color, width: 18, height: 18 }}
            />
            <label
              htmlFor={`home-card-${card.id}-shown`}
              style={{ flex: 1, fontSize: "15px", minWidth: 0 }}
            >
              {card.label}
              {!card.tracked && (
                <span style={{ fontSize: "12px", color: "#888" }}>
                  {" "}
                  · not tracked
                </span>
              )}
            </label>
            <button
              type="button"
              aria-label={`Move ${card.label.replace(/^\S+\s/, "")} up`}
              disabled={index === 0}
              onClick={() => move(index, index - 1)}
              style={{ ...arrow, opacity: index === 0 ? 0.3 : 1 }}
            >
              ▲
            </button>
            <button
              type="button"
              aria-label={`Move ${card.label.replace(/^\S+\s/, "")} down`}
              disabled={index === layout.length - 1}
              onClick={() => move(index, index + 1)}
              style={{
                ...arrow,
                opacity: index === layout.length - 1 ? 0.3 : 1,
              }}
            >
              ▼
            </button>
          </li>
        ))}
      </ul>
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
