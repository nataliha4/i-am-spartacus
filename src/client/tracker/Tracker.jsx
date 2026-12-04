import useTrackerModel from "./useTrackerModel";
import { styles } from "./styles";
import AddEntryCard from "./AddEntryCard";
import Dashboard from "./Dashboard";
import Plan from "./Plan";
import Settings from "./Settings";
import History from "./History";
import Family from "./Family";
import { localDate } from "../../shared/model";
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
  return (
    <div style={styles.container}>
      {/* While viewing someone else's shared Timeline, these controls are
          this account's own date/tab navigation, which doesn't apply to the
          Timeline being shown — collapse the header to just a wayfinding
          icon and hide them, leaving only that Timeline's own controls and
          its "Back to my Spartacus" button visible. */}
      <div
        style={
          viewing
            ? { ...styles.header, padding: "0.6rem", marginBottom: "1rem" }
            : {
                ...styles.header,
                paddingTop: "1.1rem",
                paddingBottom: "1.1rem",
                marginBottom: "1.5rem",
              }
        }
      >
        {viewing ? (
          <h1 style={{ ...styles.title, margin: 0 }}>💪</h1>
        ) : (
          <div
            onClick={() => setActiveTab("dashboard")}
            style={{
              cursor: "pointer",
            }}
          >
            <h1 style={{ ...styles.title, fontSize: "22px" }}>
              💪 I AM SPARTACUS 💪
            </h1>
            <p style={styles.subtitle}>Logged in as: {email}</p>
          </div>
        )}
      </div>

      {/* Date Navigation */}
      {!viewing && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "0.5rem",
            marginBottom: "1.5rem",
            flexWrap: "wrap",
          }}
        >
          <button
            onClick={() => {
              const d = parseLocalDate(currentDate);
              d.setDate(d.getDate() - 1);
              setCurrentDate(formatDateLocal(d));
            }}
            style={{
              border: 0,
              padding: 0,
              background: "transparent",
              textAlign: "inherit",
              ...{
                fontSize: "20px",
                fontWeight: "700",
                color: "#666",
                cursor: "pointer",
                padding: "0.4rem 0.6rem",
                userSelect: "none",
              },
            }}
            aria-label="Previous day"
            type="button"
          >
            ‹
          </button>
          <input
            type="date"
            aria-label="Tracker date"
            value={currentDate}
            onChange={(e) => setCurrentDate(e.target.value)}
            style={{
              padding: "0.6rem 1rem",
              fontSize: "16px",
              border: "2px solid #e0e0e0",
              borderRadius: "8px",
              cursor: "pointer",
              textAlign: "center",
              fontWeight: "600",
              color: "#333",
            }}
          />
          <button
            onClick={() => {
              const d = parseLocalDate(currentDate);
              d.setDate(d.getDate() + 1);
              setCurrentDate(formatDateLocal(d));
            }}
            style={{
              border: 0,
              padding: 0,
              background: "transparent",
              textAlign: "inherit",
              ...{
                fontSize: "20px",
                fontWeight: "700",
                color: "#666",
                cursor: "pointer",
                padding: "0.4rem 0.6rem",
                userSelect: "none",
              },
            }}
            aria-label="Next day"
            type="button"
          >
            ›
          </button>
          {currentDate !== localDate(Date.now(), appSettings.timezone) && (
            <button
              onClick={() =>
                setCurrentDate(localDate(Date.now(), appSettings.timezone))
              }
              style={{
                border: 0,
                padding: 0,
                background: "transparent",
                textAlign: "inherit",
                ...{
                  fontSize: "14px",
                  fontWeight: "600",
                  color: "#333",
                  cursor: "pointer",
                  textDecoration: "underline",
                  padding: "0.4rem 0.2rem",
                },
              }}
              type="button"
            >
              Today
            </button>
          )}
        </div>
      )}

      {/* Tabs */}
      {!viewing && (
        <div style={styles.tabs}>
          {[
            {
              key: "dashboard",
              icon: "💪",
              name: "Dashboard",
            },
            {
              key: "history",
              icon: "📊",
              name: "Stats and History",
            },
            {
              key: "plan",
              icon: "🎯",
              name: "Plan for Today",
            },
            {
              key: "family",
              icon: "👪",
              name: "Family Sharing",
            },
            {
              key: "settings",
              icon: "🛠️",
              name: "Settings",
            },
          ].map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              style={{
                border: 0,
                padding: 0,
                background: "transparent",
                textAlign: "inherit",
                ...{
                  ...styles.tab,
                  ...(activeTab === tab.key ? styles.tabActive : {}),
                  WebkitTapHighlightColor: "transparent",
                  userSelect: "none",
                },
              }}
              title={tab.name}
              aria-label={tab.name}
              type="button"
            >
              {tab.icon}
            </button>
          ))}
        </div>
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
