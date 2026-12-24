import { IMPORT_FILE_BYTES } from "../shared/limits";
import { useState } from "react";
import { InstallHelp } from "./InstallHelp";
import { DeleteAccount } from "./DeleteAccount";
import { api } from "./api";
import { useTracker } from "./TrackerProvider";
import { styles as rawStyles } from "./tracker/styles";
import type { ImportPreview } from "../shared/import";
import type { CSSProperties } from "react";

// tracker/styles.js is a plain JS module (used untyped by the tracker's own
// .jsx components), so its object literals widen to `string` instead of the
// CSS union types .tsx's stricter JSX checking expects.
const styles = rawStyles as unknown as Record<string, CSSProperties>;

export function AccountTools({
  email,
  onLogout,
  onDeleted,
}: {
  email: string;
  onLogout: () => Promise<void>;
  onDeleted: () => Promise<void>;
}) {
  const { state, setAppSettings, save } = useTracker();
  const [expanded, setExpanded] = useState(false);
  const [message, setMessage] = useState("");
  const [timezone, setTimezone] = useState(String(state.appSettings.timezone));
  const [file, setFile] = useState<unknown>(null),
    [preview, setPreview] = useState<Omit<ImportPreview, "rows"> | null>(null),
    [busy, setBusy] = useState(false);
  async function loadFile(value: File | undefined) {
    setPreview(null);
    setFile(null);
    setMessage("");
    if (!value) return;
    if (value.size > IMPORT_FILE_BYTES) {
      setMessage("Choose an export smaller than 16 MiB.");
      return;
    }
    setBusy(true);
    try {
      const parsed: unknown = JSON.parse(await value.text());
      const result = await api<Omit<ImportPreview, "rows">>("/import/preview", {
        file: parsed,
        timezone,
      });
      setFile(parsed);
      setPreview(result);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Invalid export");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div style={styles.card}>
        <div
          style={{ ...styles.cardTitle, cursor: "pointer" }}
          onClick={() => setExpanded((v) => !v)}
        >
          <span>👤 Account</span>
          <span style={{ fontSize: "14px", color: "#666" }}>
            {expanded ? "▲" : "▼"}
          </span>
        </div>
        {!expanded && (
          // Folded, it shows who's logged in (no longer in the top bar).
          <div
            onClick={() => setExpanded(true)}
            style={{
              fontSize: "16px",
              color: "#333",
              cursor: "pointer",
              overflowWrap: "anywhere",
            }}
          >
            {email}
          </div>
        )}
        {expanded && (
          <>
            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                marginBottom: "0.75rem",
              }}
            >
              <button
                style={styles.cancelButton}
                onClick={() => void onLogout()}
              >
                Sign out
              </button>
            </div>
            <div
              style={{
                fontSize: "14px",
                color: "#666",
                marginBottom: "1.5rem",
                overflowWrap: "anywhere",
              }}
            >
              {email}
            </div>
            <div style={styles.formGroup}>
              <label style={styles.label} htmlFor="account-timezone">
                Tracker timezone
              </label>
              <input
                id="account-timezone"
                value={timezone}
                onChange={(e) => {
                  setTimezone(e.target.value);
                  setPreview(null);
                }}
                style={styles.input}
              />
            </div>
            <button
              style={styles.button}
              disabled={busy}
              onClick={async () => {
                if (await setAppSettings({ ...state.appSettings, timezone }))
                  setMessage("Timezone saved. Existing dates are preserved.");
              }}
            >
              Save timezone
            </button>
            <p style={{ marginTop: "1.5rem" }}>
              <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a>
            </p>
            <DeleteAccount onDeleted={onDeleted} />
            <InstallHelp />
          </>
        )}
      </div>
      {expanded && message && (
        <p
          role="status"
          style={{
            color: "#27ae60",
            fontWeight: "600",
            textAlign: "center",
            marginTop: "-1.25rem",
            marginBottom: "2rem",
          }}
        >
          {message}
        </p>
      )}
      {expanded && (
        <div style={styles.card}>
          <div style={styles.cardTitle}>📤 Data Transfer</div>
          <a href="/api/v1/export" download>
            Download account export
          </a>
          <p className="muted">
            Import into an empty tracker before logging data or saving settings.
            Export each old browser on its original site. Keep the original file
            as a backup.
          </p>
          <div style={styles.formGroup}>
            <label style={styles.label} htmlFor="account-import-file">
              Choose export JSON
            </label>
            <input
              id="account-import-file"
              type="file"
              accept=".json,application/json"
              disabled={busy}
              onChange={(e) => void loadFile(e.target.files?.[0])}
            />
          </div>
          {preview && (
            <div>
              <p>Import timezone: {timezone}</p>
              <ul>
                {Object.entries(preview.counts).map(([kind, count]) => (
                  <li key={kind}>
                    {kind}: {count}
                  </li>
                ))}
              </ul>
              {preview.warnings.map((warning, i) => (
                <p key={i}>{warning}</p>
              ))}
              {preview.issues.map((issue, i) => (
                <p role="alert" key={i}>
                  {issue}
                </p>
              ))}
              <button
                style={styles.button}
                disabled={busy || preview.issues.length > 0}
                onClick={async () => {
                  if (await save("/import", { file, timezone })) {
                    setPreview(null);
                    setFile(null);
                    setMessage(
                      "Import complete. Your original file is unchanged.",
                    );
                  }
                }}
              >
                Confirm import into this account
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
}
