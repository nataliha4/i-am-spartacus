import useTrackerModel from "./useTrackerModel";
import { styles } from "./styles";
import AddEntryCard from "./AddEntryCard";
import Dashboard from "./Dashboard";
import Plan from "./Plan";
import Settings from "./Settings";
import History from "./History";
import Family from "./Family";
import { localDate } from "../../shared/model";
const TABS = [
  { key: "dashboard", icon: "💪", label: "Home", name: "Dashboard" },
  { key: "history", icon: "📊", label: "Stats", name: "Stats and History" },
  { key: "plan", icon: "🎯", label: "Plan", name: "Plan for Today" },
  { key: "family", icon: "👪", label: "Family", name: "Family Sharing" },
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

export default function Tracker({ email, onLogout, onDeleted }) {
  const model = useTrackerModel();
  model.renderAddEntryCard = () => <AddEntryCard model={model} />;
  const {
    setActiveTab,
    parseLocalDate,
    currentDate,
    setCurrentDate,
    formatDateLocal,
    appSettings,
    activeTab,
    viewing,
  } = model;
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
    color: "#e9e1fa",
    fontSize: "24px",
    fontWeight: 700,
    lineHeight: 1,
    padding: "0.3rem 0.6rem",
    cursor: "pointer",
    userSelect: "none",
    WebkitTapHighlightColor: "transparent",
  };
  return (
    <div
      style={{
        ...styles.container,
        paddingTop: "0.75rem",
        // Room for the tab bar fixed at the bottom of the screen.
        paddingBottom: viewing ? "2rem" : "6rem",
      }}
    >
      {/* One slim bar: 💪 (back to Home) and the day being looked at. While
          viewing someone else's shared Timeline, this account's own date
          and tabs don't apply to it, so only the 💪 shows, leaving that
          Timeline's own controls and its "Back to my Spartacus" button. */}
      <div style={styles.topBar}>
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
        {!viewing && (
          <>
            <div
              style={{
                flex: 1,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                minWidth: 0,
              }}
            >
              <button
                onClick={() => shiftDay(-1)}
                style={arrowStyle}
                aria-label="Previous day"
                type="button"
              >
                ‹
              </button>
              <span
                style={{
                  position: "relative",
                  fontWeight: 600,
                  fontSize: "17px",
                  whiteSpace: "nowrap",
                  borderBottom: "1px dashed rgba(255,255,255,0.6)",
                }}
              >
                {dayLabel(currentDate, today)}
                {/* The real date picker, invisible over the label: tapping
                    the date opens the calendar. */}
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
            <div
              style={{
                minWidth: "2.2rem",
                display: "flex",
                justifyContent: "flex-end",
              }}
            >
              {!isToday && (
                <button
                  onClick={() => setCurrentDate(today)}
                  style={{
                    border: 0,
                    borderRadius: "14px",
                    background: "#fff",
                    color: "#6b46c1",
                    fontWeight: 700,
                    fontSize: "13px",
                    padding: "0.3rem 0.7rem",
                    cursor: "pointer",
                  }}
                  type="button"
                >
                  Today
                </button>
              )}
            </div>
          </>
        )}
      </div>

      {/* Tabs, fixed at the bottom of the screen */}
      {!viewing && (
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
                      color: active ? "#6b46c1" : "#666",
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
      )}

      {/* Dashboard Tab */}
      {activeTab === "dashboard" && <Dashboard model={model} />}

      {/* Plan for Today Tab */}
      {activeTab === "plan" && <Plan model={model} />}

      {/* Settings Tab */}
      {activeTab === "settings" && (
        <Settings
          model={model}
          email={email}
          onLogout={onLogout}
          onDeleted={onDeleted}
        />
      )}

      {/* History Tab */}
      {activeTab === "history" && <History model={model} />}

      {/* Family Sharing Tab */}
      {activeTab === "family" && <Family model={model} />}
    </div>
  );
}
