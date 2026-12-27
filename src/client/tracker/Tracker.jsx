import useTrackerModel from "./useTrackerModel";
import { styles } from "./styles";
import AddEntryCard from "./AddEntryCard";
import Dashboard from "./Dashboard";
import Plan from "./Plan";
import Settings from "./Settings";
import History from "./History";
import Family, { firstName } from "./Family";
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

const OWN_BAR_COLOR = "#6b46c1";
const SHARED_BAR_COLOR = "#0f7c80";

/** "DEC" for a YYYY-MM-DD day, for the little calendar. */
function monthShort(dateKey) {
  const [year, month] = dateKey.split("-").map(Number);
  if (!year || !month) return "";
  return new Intl.DateTimeFormat(undefined, { month: "short" })
    .format(new Date(year, month - 1, 1))
    .toUpperCase();
}

export default function Tracker({ email, name, onLogout, onDeleted }) {
  const model = useTrackerModel();
  model.renderAddEntryCard = (props) => (
    <AddEntryCard model={model} {...props} />
  );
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
    padding: "0.3rem 0.45rem",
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
      {/* One slim bar: 💪 (back to Home), whose Timeline this is, and a
          calendar with the day being looked at. While viewing someone
          else's shared Timeline it turns teal and shows their name; their
          Timeline has its own date controls, so there's no calendar. */}
      <div
        data-testid="top-bar"
        style={{
          ...styles.topBar,
          backgroundColor: viewing ? SHARED_BAR_COLOR : OWN_BAR_COLOR,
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
          <div
            style={{
              fontSize: "21px",
              fontWeight: 700,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {viewing
              ? firstName(viewing.name, String(viewing.email).split("@")[0])
              : firstName(name, String(email).split("@")[0])}
          </div>
          {!viewing && !isToday && (
            <div style={{ fontSize: "13px", color: "#e9e1fa", marginTop: 3 }}>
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
        {viewing ? (
          <span style={{ minWidth: "2.2rem" }} />
        ) : (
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
