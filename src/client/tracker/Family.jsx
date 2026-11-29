import { useEffect, useState } from "react";
import { api, ApiError } from "../api";
import { project } from "../../shared/legacy";
import { localDate } from "../../shared/model";
import { historyItems } from "../../shared/selectors";
import NoteLine from "./NoteLine";

export default function Family({ model }) {
  const { styles, parseLocalDate, formatDateLocal } = model;
  const [shares, setShares] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [email, setEmail] = useState("");
  const [addError, setAddError] = useState("");
  const [busy, setBusy] = useState(false);
  const [viewing, setViewing] = useState(null); // { userId, email } | null

  const loadShares = () =>
    api("/shares")
      .then(setShares)
      .catch((error) =>
        setLoadError(
          error instanceof ApiError ? error.message : "Unable to load",
        ),
      );
  useEffect(() => {
    loadShares();
  }, []);

  if (viewing)
    return (
      <SharedTimeline
        owner={viewing}
        styles={styles}
        parseLocalDate={parseLocalDate}
        formatDateLocal={formatDateLocal}
        onBack={() => setViewing(null)}
      />
    );

  return (
    <div style={styles.content}>
      <div style={styles.card}>
        <div style={styles.cardTitle}>👪 Share my Timeline</div>
        <div
          style={{ fontSize: "13px", color: "#666", marginBottom: "1.5rem" }}
        >
          Anyone you add can see your Day Timeline (meds, meals, symptoms,
          fasting) in read-only form — they can't edit anything or see your
          Settings.
        </div>
        {shares?.sharedByMe.length > 0 && (
          <div style={{ marginBottom: "1.5rem" }}>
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
                }}
              >
                <span style={{ overflowWrap: "anywhere" }}>{viewer.email}</span>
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
            ))}
          </div>
        )}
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
              setShares(await api("/shares", { email }));
              setEmail("");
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
      </div>

      <div style={styles.card}>
        <div style={styles.cardTitle}>👀 Shared with you</div>
        {loadError && <p role="alert">{loadError}</p>}
        {shares && shares.sharedWithMe.length === 0 && (
          <div style={styles.emptyState}>
            No one has shared their Timeline with you yet.
          </div>
        )}
        {shares?.sharedWithMe.map((owner) => (
          <div
            key={owner.userId}
            onClick={() => setViewing(owner)}
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              padding: "0.75rem 1rem",
              backgroundColor: "#fff",
              border: "2px solid #e0e0e0",
              borderRadius: "8px",
              marginBottom: "0.5rem",
              cursor: "pointer",
            }}
          >
            <span style={{ overflowWrap: "anywhere" }}>{owner.email}</span>
            <span style={{ color: "#666" }}>View Timeline ›</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function SharedTimeline({
  owner,
  styles,
  parseLocalDate,
  formatDateLocal,
  onBack,
}) {
  const [state, setState] = useState(null);
  const [error, setError] = useState("");
  const [date, setDate] = useState(null);

  useEffect(() => {
    api(`/shared/${owner.userId}/state`)
      .then(({ rows }) => {
        const projected = project(rows, "UTC");
        setState(projected);
        setDate(localDate(Date.now(), projected.appSettings.timezone));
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
    state && date ? historyItems(state.entries[date] || {}, []) : [];

  return (
    <div style={styles.content}>
      <button
        style={{ ...styles.cancelButton, marginBottom: "1rem" }}
        onClick={onBack}
      >
        ‹ Back to Family
      </button>
      {error && <p role="alert">{error}</p>}
      {state && (
        <>
          <div style={styles.cardTitle}>{owner.email}</div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "0.5rem",
              marginBottom: "1.5rem",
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
          <div style={styles.card}>
            {items.length === 0 && (
              <div style={styles.emptyState}>Nothing logged this day.</div>
            )}
            {items.map((item, i) => (
              <div key={i} style={styles.entry}>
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
                  <span style={styles.entryMeta}>{item.time || ""}</span>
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
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
