import useTrackerModel from "./useTrackerModel";
import { styles } from "./styles";
import AddEntryCard from "./AddEntryCard";
import Dashboard from "./Dashboard";
import Plan from "./Plan";
import Settings from "./Settings";
import History from "./History";
import { SharedSettings } from "./Settings";
import { SharedTimeline, firstName } from "./Family";
import { TrackerProvider, useTracker } from "../TrackerProvider";
import { api } from "../api";
import { localDate } from "../../shared/model";
import { useEffect, useRef, useState } from "react";
const TABS = [
  { key: "dashboard", icon: "💪", label: "Home", name: "Dashboard" },
  { key: "history", icon: "📊", label: "Stats", name: "Stats and History" },
  { key: "plan", icon: "🎯", label: "Plan", name: "Plan for Today" },
  { key: "settings", icon: "🛠️", label: "Settings", name: "Settings" },
];

/** "Today, Thu Dec 24", "Mon Dec 22", or "Mon Dec 22, 2025" in another year. */
export function dayLabel(dateKey, today) {
  const [year, month, day] = dateKey.split("-").map(Number);
  if (!year || !month || !day) return dateKey;
  const date = new Date(year, month - 1, day);
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric",
    })
      .formatToParts(date)
      .map((part) => [part.type, part.value]),
  );
  const label = `${parts.weekday} ${parts.month} ${parts.day}`;
  if (dateKey === today) return `Today, ${label}`;
  return year === Number(today.slice(0, 4)) ? label : `${label}, ${year}`;
}

// Each person has a colour: purple for me, and one each for the people who
// share with me, so it's always clear whose Spartacus is on screen.
const OWN_COLOR = "#6b46c1";
const PERSON_COLORS = ["#0f7c80", "#b45309", "#be185d", "#1d4ed8"];

/** "DEC" for a YYYY-MM-DD day, for the little calendar. */
function monthShort(dateKey) {
  const [year, month] = dateKey.split("-").map(Number);
  if (!year || !month) return "";
  return new Intl.DateTimeFormat(undefined, { month: "short" })
    .format(new Date(year, month - 1, 1))
    .toUpperCase();
}

export default function Tracker({
  userId,
  email,
  onLogout,
  onDeleted,
  onExpired,
}) {
  const model = useTrackerModel();
  const {
    setActiveTab,
    parseLocalDate,
    currentDate,
    setCurrentDate,
    formatDateLocal,
    appSettings,
    activeTab,
    // The person whose Spartacus is shown (someone who shares with me), or
    // null for my own. Spartacus always opens on my own.
    viewing,
    setViewing,
  } = model;
  // Who shares with me (for the name chip), and who I share with.
  const [shares, setShares] = useState(null);
  useEffect(() => {
    api("/shares")
      .then(setShares)
      .catch(() => setShares({ sharedWithMe: [], sharedByMe: [] }));
  }, []);
  const people = shares?.sharedWithMe || [];
  const colorOf = (person) =>
    person
      ? PERSON_COLORS[
          Math.max(
            0,
            people.findIndex((other) => other.userId === person.userId),
          ) % PERSON_COLORS.length
        ]
      : OWN_COLOR;
  const color = colorOf(viewing);
  model.accent = OWN_COLOR;
  model.shares = shares;
  model.setShares = setShares;
  model.renderAddEntryCard = (props) => (
    <AddEntryCard model={model} {...props} />
  );
  const [menuOpen, setMenuOpen] = useState(false);
  const today = localDate(Date.now(), appSettings.timezone);
  const isToday = currentDate === today;
  const shiftDay = (days) => {
    const d = parseLocalDate(currentDate);
    d.setDate(d.getDate() + days);
    setCurrentDate(formatDateLocal(d));
  };
  const arrowStyle = {
    border: 0,
    background: "transparent",
    color: "#ffffffcc",
    fontSize: "24px",
    fontWeight: 700,
    lineHeight: 1,
    padding: "0.3rem 0.45rem",
    cursor: "pointer",
    userSelect: "none",
    WebkitTapHighlightColor: "transparent",
  };
  const chipLabel = (person) =>
    person
      ? `🧑 ${firstName(person.name, String(person.email).split("@")[0])}`
      : "👩 Me";
  const shell = { activeTab, setActiveTab, currentDate, setCurrentDate };
  return (
    <div
      style={{
        ...styles.container,
        paddingTop: "0.75rem",
        // Room for the tab bar fixed at the bottom of the screen.
        paddingBottom: "6rem",
      }}
    >
      {/* One slim bar in the person's colour: 💪 (back to Home), the name
          chip that switches whose Spartacus this is, and a calendar with
          the day being looked at. */}
      <div
        data-testid="top-bar"
        style={{
          ...styles.topBar,
          backgroundColor: color,
          position: "relative",
        }}
      >
        <h1
          onClick={() => setActiveTab("dashboard")}
          style={{
            margin: 0,
            fontSize: "24px",
            lineHeight: 1,
            cursor: "pointer",
            minWidth: "2.2rem",
          }}
        >
          💪<span className="visually-hidden"> I AM SPARTACUS</span>
        </h1>
        <div
          style={{
            flex: 1,
            minWidth: 0,
            textAlign: "center",
            lineHeight: 1.15,
            padding: "0.35rem 0.25rem",
          }}
        >
          <button
            type="button"
            data-testid="person-chip"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-label={`Whose Spartacus: ${viewing ? firstName(viewing.name, viewing.email) : "Me"}`}
            onClick={() => setMenuOpen((open) => !open)}
            style={{
              maxWidth: "100%",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              background: "rgba(255,255,255,0.18)",
              border: "1.5px solid rgba(255,255,255,0.55)",
              borderRadius: "999px",
              padding: "0.3rem 0.8rem",
              color: "#fff",
              fontFamily: "inherit",
              fontSize: "19px",
              fontWeight: 800,
              cursor: "pointer",
            }}
          >
            {chipLabel(viewing)} {menuOpen ? "▴" : "▾"}
          </button>
          {!isToday && (
            <div style={{ fontSize: "13px", color: "#ffffffdd", marginTop: 3 }}>
              {dayLabel(currentDate, today)} ·{" "}
              <button
                type="button"
                onClick={() => setCurrentDate(today)}
                style={{
                  border: 0,
                  padding: 0,
                  background: "transparent",
                  color: "#fff",
                  fontSize: "13px",
                  fontWeight: 700,
                  textDecoration: "underline",
                  cursor: "pointer",
                }}
              >
                Back to today
              </button>
            </div>
          )}
        </div>
        <div style={{ display: "flex", alignItems: "center" }}>
          <button
            onClick={() => shiftDay(-1)}
            style={arrowStyle}
            aria-label="Previous day"
            type="button"
          >
            ‹
          </button>
          <span
            data-testid="day-calendar"
            style={{
              position: "relative",
              width: 38,
              borderRadius: 7,
              overflow: "hidden",
              background: "#fff",
              textAlign: "center",
              lineHeight: 1,
              boxShadow: isToday
                ? "0 1px 2px rgba(0,0,0,0.25)"
                : "0 0 0 3px #f39c12",
            }}
          >
            <span
              style={{
                display: "block",
                background: isToday ? "#e74c3c" : "#f39c12",
                color: "#fff",
                fontSize: "9px",
                fontWeight: 700,
                letterSpacing: "0.5px",
                padding: "3px 0 2px",
              }}
            >
              {monthShort(currentDate)}
            </span>
            <span
              style={{
                display: "block",
                color: "#333",
                fontSize: "18px",
                fontWeight: 800,
                padding: "3px 0 4px",
              }}
            >
              {Number(currentDate.slice(8, 10)) || ""}
            </span>
            {/* The real date picker, invisible over the calendar: tapping
                  it opens the calendar. */}
            <input
              type="date"
              aria-label="Tracker date"
              value={currentDate}
              onChange={(e) => setCurrentDate(e.target.value)}
              onClick={(e) => {
                try {
                  e.currentTarget.showPicker?.();
                } catch {
                  // Not allowed here; the browser's own tap handling opens it.
                }
              }}
              style={{
                position: "absolute",
                inset: 0,
                width: "100%",
                height: "100%",
                opacity: 0,
                border: 0,
                padding: 0,
                fontSize: "16px",
                cursor: "pointer",
              }}
            />
          </span>
          <button
            onClick={() => shiftDay(1)}
            style={arrowStyle}
            aria-label="Next day"
            type="button"
          >
            ›
          </button>
        </div>
        {menuOpen && (
          <>
            <div
              aria-hidden="true"
              onClick={() => setMenuOpen(false)}
              style={{
                position: "fixed",
                inset: 0,
                background: "rgba(0,0,0,0.25)",
                zIndex: 20,
              }}
            />
            <div
              role="menu"
              aria-label="Whose Spartacus"
              style={{
                position: "absolute",
                top: "calc(100% + 6px)",
                left: "50%",
                transform: "translateX(-50%)",
                minWidth: "15rem",
                background: "#fff",
                color: "#333",
                borderRadius: "12px",
                boxShadow: "0 10px 30px rgba(0,0,0,0.25)",
                padding: "0.35rem",
                zIndex: 21,
              }}
            >
              {[null, ...people].map((person) => {
                const selected =
                  (viewing?.userId ?? null) === (person?.userId ?? null);
                return (
                  <button
                    key={person?.userId ?? "me"}
                    type="button"
                    role="menuitemradio"
                    aria-checked={selected}
                    onClick={() => {
                      setMenuOpen(false);
                      if (selected) return;
                      model.setAddEntryPlace(null);
                      model.setAddEntryType(null);
                      setViewing(person);
                    }}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "0.6rem",
                      width: "100%",
                      border: 0,
                      borderRadius: "8px",
                      background: selected ? "#f2edfb" : "transparent",
                      padding: "0.7rem 0.75rem",
                      fontFamily: "inherit",
                      fontSize: "16px",
                      color: "#333",
                      textAlign: "left",
                      cursor: "pointer",
                    }}
                  >
                    <span
                      aria-hidden="true"
                      style={{
                        width: 12,
                        height: 12,
                        borderRadius: "50%",
                        flexShrink: 0,
                        background: colorOf(person),
                      }}
                    />
                    <span style={{ flex: 1 }}>{chipLabel(person)}</span>
                    <span style={{ fontSize: "12px", color: "#777" }}>
                      {selected
                        ? "✓"
                        : person
                          ? person.role === "editor"
                            ? "can edit"
                            : "can view"
                          : ""}
                    </span>
                  </button>
                );
              })}
              {people.length === 0 && (
                <div
                  style={{
                    fontSize: "13px",
                    color: "#777",
                    padding: "0.5rem 0.75rem",
                  }}
                >
                  When someone shares their Spartacus with you, they show up
                  here.
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Tabs, fixed at the bottom of the screen */}
      <nav style={styles.bottomBar} aria-label="Tabs">
        <div style={styles.bottomBarInner}>
          {TABS.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                style={{
                  ...styles.bottomTab,
                  ...(active ? styles.bottomTabActive : {}),
                }}
                title={tab.name}
                aria-label={tab.name}
                aria-current={active ? "page" : undefined}
                type="button"
              >
                <span style={{ fontSize: "22px", lineHeight: 1.1 }}>
                  {tab.icon}
                </span>
                <span
                  style={{
                    fontSize: "11px",
                    color: active ? color : "#666",
                    fontWeight: active ? 700 : 500,
                  }}
                >
                  {tab.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {viewing ? (
        <TrackerProvider
          key={viewing.userId}
          userId={userId}
          owner={viewing}
          onExpired={onExpired}
          onLogout={onLogout}
        >
          <PersonScreens
            owner={viewing}
            shell={shell}
            color={color}
            parent={model}
          />
        </TrackerProvider>
      ) : (
        <>
          {activeTab === "dashboard" && <Dashboard model={model} />}
          {activeTab === "plan" && <Plan model={model} />}
          {activeTab === "settings" && (
            <Settings
              model={model}
              email={email}
              onLogout={onLogout}
              onDeleted={onDeleted}
            />
          )}
          {activeTab === "history" && <History model={model} />}
        </>
      )}
    </div>
  );
}

/**
 * The tabs of someone who shares with me, on their data: Home and Settings
 * use my own screens; Stats and Plan are their shared views, for now.
 */
function PersonScreens({ owner, shell, color, parent }) {
  const model = useTrackerModel(shell);
  // Their Stats and Plan save on their own, so Home re-reads on return.
  const { refresh } = useTracker();
  const lastTab = useRef(shell.activeTab);
  useEffect(() => {
    const from = lastTab.current;
    lastTab.current = shell.activeTab;
    if (
      shell.activeTab === "dashboard" &&
      (from === "plan" || from === "history")
    )
      void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shell.activeTab]);
  model.accent = color;
  model.viewing = owner;
  model.setViewing = parent.setViewing;
  model.shares = parent.shares;
  model.renderAddEntryCard = (props) => (
    <AddEntryCard model={model} {...props} />
  );
  const whose = `${firstName(owner.name, String(owner.email).split("@")[0])}'s`;
  if (shell.activeTab === "dashboard") return <Dashboard model={model} />;
  if (shell.activeTab === "settings")
    return <SharedSettings model={model} whose={whose} />;
  return (
    <SharedTimeline
      key={shell.activeTab}
      owner={owner}
      section={shell.activeTab === "plan" ? "plan" : "stats"}
      initialDate={shell.currentDate}
      onDateChange={shell.setCurrentDate}
      styles={model.styles}
      parseLocalDate={model.parseLocalDate}
      formatDateLocal={model.formatDateLocal}
      formatTime12h={model.formatTime12h}
      color={color}
    />
  );
}
