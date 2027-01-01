import { useEffect, useState } from "react";
import { AccountTools } from "../AccountTools";
import {
  TypicalSymptomsEditor,
  typicalSymptomsSummary,
} from "./TypicalSymptoms";
import { toKg, weightInputValue, formatWeight } from "../../shared/units";
import { PhotoNotesEditor, photoNotesSummary } from "./PhotoNotes";
import {
  HeightInputs,
  UnitInput,
  formatHeight,
  heightFields,
  heightFromFields,
} from "./Height";
import { usePhotoImport } from "./AddPhotoToMeal";
import { HomeCardsEditor, homeCardsSummary } from "./HomeCards";
import { FamilySharing, familySummary } from "./Family";

/**
 * A Settings card folded to its title and a one-line summary; tapping it
 * opens the card. Every card starts folded when Settings opens.
 */
export function FoldCard({ id, styles, title, summary, children }) {
  const [open, setOpen] = useState(false);
  return (
    <div id={id} style={styles.card}>
      <div
        style={{ ...styles.cardTitle, cursor: "pointer" }}
        onClick={() => setOpen((v) => !v)}
      >
        <span>{title}</span>
        <span style={{ fontSize: "14px", color: "#666" }}>
          {open ? "▲" : "▼"}
        </span>
      </div>
      {open ? (
        children
      ) : (
        <div
          onClick={() => setOpen(true)}
          style={{ fontSize: "16px", color: "#333", cursor: "pointer" }}
        >
          {summary}
        </div>
      )}
    </div>
  );
}

export default function Settings({ model, email, onLogout, onDeleted }) {
  const {
    styles,
    appSettings: savedSettings,
    setAppSettings: persistSettings,
    formatTime12h,
  } = model;
  const [appSettings, setDraftSettings] = useState(savedSettings);
  const [dirty, setDirty] = useState(false);
  const [targetWeightExpanded, setTargetWeightExpanded] = useState(false);
  const [fastingGoalExpanded, setFastingGoalExpanded] = useState(false);
  const weightUnit = appSettings.weightUnit || "kg";
  // Shown/typed in the current unit; converted to kg only when saved, so
  // the stored value never depends on which unit happened to be selected
  // while editing.
  const [targetWeightInput, setTargetWeightInput] = useState(() =>
    savedSettings.targetWeight
      ? String(
          weightInputValue(
            parseFloat(savedSettings.targetWeight),
            savedSettings.weightUnit || "kg",
          ),
        )
      : "",
  );
  const [heightInput, setHeightInput] = useState(() =>
    heightFields(savedSettings.heightCm, savedSettings.weightUnit || "kg"),
  );
  const heightCm = heightFromFields(heightInput, weightUnit);
  const heightOk = !Number.isNaN(heightCm);
  useEffect(() => {
    if (!dirty) {
      setDraftSettings(savedSettings);
      setHeightInput(
        heightFields(savedSettings.heightCm, savedSettings.weightUnit || "kg"),
      );
      setTargetWeightInput(
        savedSettings.targetWeight
          ? String(
              weightInputValue(
                parseFloat(savedSettings.targetWeight),
                savedSettings.weightUnit || "kg",
              ),
            )
          : "",
      );
    }
  }, [savedSettings, dirty]);
  const [settingsSavedFlash, setSettingsSavedFlash] = useState(null);
  // What Target Weight's and Fasting Goal's Save write: just the fields
  // edited there, on top of the latest saved settings, so a change made
  // meanwhile elsewhere (like Home cards) isn't undone.
  const editsToSave = () => ({
    ...savedSettings,
    weightUnit: appSettings.weightUnit,
    fastingGoalHours: appSettings.fastingGoalHours,
    fastingStartTime: appSettings.fastingStartTime,
    targetWeight: targetWeightInput
      ? toKg(parseFloat(targetWeightInput), weightUnit)
      : "",
    // Untouched height fields keep the saved height exactly (5′ 5″ would
    // otherwise turn 165 cm into 165.1).
    heightCm:
      !heightOk ||
      JSON.stringify(heightInput) ===
        JSON.stringify(heightFields(savedSettings.heightCm, weightUnit))
        ? savedSettings.heightCm
        : (heightCm ?? undefined),
  });
  // The units switch: both fields show the same amounts in the new units.
  const switchUnits = async (newUnit) => {
    if (newUnit === weightUnit) return;
    const currentKg = targetWeightInput
      ? toKg(parseFloat(targetWeightInput), weightUnit)
      : null;
    if (!(await setAppSettings({ ...appSettings, weightUnit: newUnit })))
      return;
    setTargetWeightInput(
      currentKg !== null ? String(weightInputValue(currentKg, newUnit)) : "",
    );
    setHeightInput(
      heightFields(heightOk ? heightCm : savedSettings.heightCm, newUnit),
    );
  };
  const smallLabel = {
    ...styles.label,
    fontSize: "16px",
    marginBottom: "0.5rem",
    whiteSpace: "nowrap",
  };
  const weightHeightSummary = [
    savedSettings.targetWeight &&
      `Target: ${formatWeight(parseFloat(savedSettings.targetWeight), savedSettings.weightUnit || "kg")}`,
    savedSettings.heightCm &&
      `Height: ${formatHeight(savedSettings.heightCm, savedSettings.weightUnit || "kg")}`,
  ]
    .filter(Boolean)
    .join(" · ");
  const setAppSettings = async (value) => {
    setDraftSettings(value);
    setDirty(true);
    setSettingsSavedFlash(null);
    return true;
  };
  // Photo reading notes only matter where the server can read photos.
  const photoImport = usePhotoImport();
  return (
    <div style={styles.content}>
      <FoldCard
        id="home-cards-card"
        styles={styles}
        title="🏠 Home cards"
        summary={homeCardsSummary(savedSettings)}
      >
        <HomeCardsEditor
          settings={savedSettings}
          onSave={persistSettings}
          color={model.accent}
          whose="your"
        />
      </FoldCard>
      <div id="weight-height-card" style={styles.card}>
        <div
          style={{ ...styles.cardTitle, cursor: "pointer" }}
          onClick={() => setTargetWeightExpanded((v) => !v)}
        >
          <span>⚖️ Weight &amp; Height</span>
          <span style={{ fontSize: "14px", color: "#666" }}>
            {targetWeightExpanded ? "▲" : "▼"}
          </span>
        </div>
        {settingsSavedFlash === "targetWeight" && (
          <div
            style={{
              fontSize: "13px",
              color: "#27ae60",
              fontWeight: "600",
              marginBottom: "0.4rem",
            }}
          >
            ✓ Saved
          </div>
        )}
        {!targetWeightExpanded && (
          <div
            onClick={() => setTargetWeightExpanded(true)}
            style={{ fontSize: "16px", color: "#333", cursor: "pointer" }}
          >
            {weightHeightSummary || "Not set"}
          </div>
        )}
        {targetWeightExpanded && (
          <>
            <div
              role="group"
              aria-label="Units"
              style={{
                display: "flex",
                border: `2px solid ${model.accent}`,
                borderRadius: "10px",
                overflow: "hidden",
                marginBottom: "1rem",
              }}
            >
              {[
                ["kg", "kg · cm"],
                ["lbs", "lbs · ft/in"],
              ].map(([unit, label]) => (
                <button
                  key={unit}
                  type="button"
                  aria-pressed={weightUnit === unit}
                  onClick={() => void switchUnits(unit)}
                  style={{
                    flex: 1,
                    border: 0,
                    padding: "0.55rem 0",
                    fontSize: "15px",
                    fontWeight: 700,
                    cursor: "pointer",
                    background: weightUnit === unit ? model.accent : "#fff",
                    color: weightUnit === unit ? "#fff" : model.accent,
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
            <div style={{ ...styles.twoColumnForm, gap: "0.9rem" }}>
              <div>
                <label style={smallLabel} htmlFor="settings-target-weight">
                  Target weight
                </label>
                <UnitInput
                  id="settings-target-weight"
                  unit={weightUnit}
                  styles={styles}
                  step="0.1"
                  placeholder="e.g., 70"
                  value={targetWeightInput}
                  onChange={(e) => {
                    setTargetWeightInput(e.target.value);
                    setDirty(true);
                    setSettingsSavedFlash(null);
                  }}
                />
              </div>
              <div>
                <span style={smallLabel}>Height</span>
                <HeightInputs
                  fields={heightInput}
                  weightUnit={weightUnit}
                  styles={styles}
                  onChange={(fields) => {
                    setHeightInput(fields);
                    setDirty(true);
                    setSettingsSavedFlash(null);
                  }}
                />
              </div>
            </div>
            {!heightOk && (
              <div
                role="alert"
                style={{
                  color: "#c0392b",
                  fontSize: "14px",
                  marginTop: "0.5rem",
                }}
              >
                That height doesn&apos;t look right.
              </div>
            )}
            <button
              style={{ ...styles.saveButton, marginTop: "1rem" }}
              disabled={!heightOk}
              onClick={async () => {
                const toSave = editsToSave();
                if (await persistSettings(toSave)) {
                  setDraftSettings(toSave);
                  setDirty(false);
                  setSettingsSavedFlash("targetWeight");
                  setTargetWeightExpanded(false);
                }
              }}
            >
              Save
            </button>
          </>
        )}
      </div>

      <div id="fasting-goal-card" style={styles.card}>
        <div
          style={{ ...styles.cardTitle, cursor: "pointer" }}
          onClick={() => setFastingGoalExpanded((v) => !v)}
        >
          <span>⏳ Fasting Goal</span>
          <span style={{ fontSize: "14px", color: "#666" }}>
            {fastingGoalExpanded ? "▲" : "▼"}
          </span>
        </div>
        {settingsSavedFlash === "fastingGoal" && (
          <div
            style={{
              fontSize: "13px",
              color: "#27ae60",
              fontWeight: "600",
              marginBottom: "0.4rem",
            }}
          >
            ✓ Saved
          </div>
        )}
        {!fastingGoalExpanded && (
          <div
            onClick={() => setFastingGoalExpanded(true)}
            style={{ fontSize: "16px", color: "#333", cursor: "pointer" }}
          >
            {`Goal: ${savedSettings.fastingGoalHours}h, starts at ${formatTime12h(savedSettings.fastingStartTime)}`}
          </div>
        )}
        {fastingGoalExpanded && (
          <>
            <div style={styles.twoColumnForm}>
              <div style={styles.formGroup}>
                <label style={styles.label}>Goal hours</label>
                <input
                  type="number"
                  step="0.5"
                  value={appSettings.fastingGoalHours}
                  onChange={async (e) => {
                    if (
                      !(await setAppSettings({
                        ...appSettings,
                        fastingGoalHours: parseFloat(e.target.value) || 0,
                      }))
                    )
                      return false;
                  }}
                  style={styles.input}
                />
              </div>
              <div style={styles.formGroup}>
                <label style={styles.label}>Daily start time</label>
                <input
                  type="time"
                  value={appSettings.fastingStartTime}
                  onChange={async (e) => {
                    if (
                      !(await setAppSettings({
                        ...appSettings,
                        fastingStartTime: e.target.value,
                      }))
                    )
                      return false;
                  }}
                  style={styles.input}
                />
              </div>
            </div>
            <button
              style={styles.saveButton}
              onClick={async () => {
                const toSave = editsToSave();
                if (await persistSettings(toSave)) {
                  setDraftSettings(toSave);
                  setDirty(false);
                  setSettingsSavedFlash("fastingGoal");
                  setFastingGoalExpanded(false);
                }
              }}
            >
              Save
            </button>
          </>
        )}
      </div>
      <FoldCard
        id="typical-symptoms-card"
        styles={styles}
        title="🤒 Typical Symptoms"
        summary={typicalSymptomsSummary(savedSettings.typicalSymptoms)}
      >
        <TypicalSymptomsEditor
          symptoms={savedSettings.typicalSymptoms || []}
          styles={styles}
          onSave={(typicalSymptoms) =>
            persistSettings({ ...savedSettings, typicalSymptoms })
          }
          symptomLinks={savedSettings.symptomLinks}
          onSaveLinks={(symptomLinks) =>
            persistSettings({ ...savedSettings, symptomLinks })
          }
        />
      </FoldCard>
      {photoImport && (
        <FoldCard
          id="photo-notes-card"
          styles={styles}
          title="📷 Photo reading notes"
          summary={photoNotesSummary(savedSettings.photoNotes)}
        >
          <PhotoNotesEditor
            notes={savedSettings.photoNotes || ""}
            styles={styles}
            onSave={(photoNotes) =>
              persistSettings({
                ...savedSettings,
                photoNotes: photoNotes || undefined,
              })
            }
          />
        </FoldCard>
      )}

      <FoldCard
        id="family-sharing-card"
        styles={styles}
        title="👪 Family sharing"
        summary={familySummary(model.shares)}
      >
        <FamilySharing model={model} />
      </FoldCard>

      <AccountTools email={email} onLogout={onLogout} onDeleted={onDeleted} />
    </div>
  );
}

/**
 * Settings while on someone who shares: for now just their Home cards
 * (their other settings stay with them).
 */
export function SharedSettings({ model, whose }) {
  const { styles, appSettings, setAppSettings, canEdit } = model;
  return (
    <div style={styles.content}>
      <FoldCard
        id="home-cards-card"
        styles={styles}
        title="🏠 Home cards"
        summary={homeCardsSummary(appSettings)}
      >
        {canEdit ? (
          <HomeCardsEditor
            settings={appSettings}
            onSave={setAppSettings}
            color={model.accent}
            whose={whose}
            canTrack={false}
          />
        ) : (
          <div style={{ fontSize: "14px", color: "#666" }}>
            Only someone with edit access can change these.
          </div>
        )}
      </FoldCard>
    </div>
  );
}
