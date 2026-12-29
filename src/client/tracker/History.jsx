import { useState } from "react";
import { localDate, scheduledOn } from "../../shared/model";
import HistoryRow, { DensitySwitch, useHistoryDensity } from "./HistoryRow";
import EntryEditPanel from "./EntryEditPanel";
import WeighInSwitch from "./WeighInSwitch";
import { weighInEmptyMessage } from "./weightChart";
import { matchesHistorySearch, timeRangeLabel } from "../../shared/selectors";
import WeightCard, { isWeightDone } from "./WeightCard";

export default function History({ model }) {
  const {
    styles,
    setHistoryView,
    historyView,
    historyTypeFilters,
    setHistoryTypeFilters,
    historyDateFrom,
    setHistoryDateFrom,
    historyDateTo,
    setHistoryDateTo,
    appSettings,
    formatDateLocal,
    entries,
    buildDayItemsForHistory,
    parseLocalDate,
    startEdit,
    setEditDate,
    formatTime12h,
    weightChartRef,
    weighInView,
    setWeighInView,
    bpChartRef,
    sleepChartRef,
    fastingChartRef,
    planCompletionChartRef,
    recurringSupps,
    recurringGym,
    recurringMeals,
    correlationWindowHours,
    setCorrelationWindowHours,
    minSeverityFilter,
    setMinSeverityFilter,
    getSymptomFoodContext,
  } = model;
  const [search, setSearch] = useState("");
  const [editingKey, setEditingKey] = useState(null);
  const [openKey, setOpenKey] = useState(null);
  const [density, setDensity] = useHistoryDensity();
  // The filters chip starts folded each time Stats opens; its label says
  // which dates (and, on the List, which types) are being shown.
  const [filtersOpen, setFiltersOpen] = useState(false);
  const shortDate = (date) =>
    parseLocalDate(date).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    });
  // "Dec 22 – 29" within one month, "Nov 28 – Dec 5" across months.
  const rangeLabel = (from, to) =>
    from.slice(0, 7) === to.slice(0, 7)
      ? `${shortDate(from)} – ${Number(to.slice(8, 10))}`
      : `${shortDate(from)} – ${shortDate(to)}`;
  const typeLabels = {
    symptoms: "Symptom",
    food: "Food",
    supplements: "Pills",
    gym: "Activity",
    medical: "Visits",
    weight: "Weight",
    vitals: "BP",
    sleep: "Sleep",
    journal: "Journal",
    fasting: "Fasting",
  };
  const filterSummary = [
    historyDateFrom && historyDateTo
      ? rangeLabel(historyDateFrom, historyDateTo)
      : historyDateFrom
        ? `From ${shortDate(historyDateFrom)}`
        : historyDateTo
          ? `Until ${shortDate(historyDateTo)}`
          : "All dates",
    historyView === "list" && historyTypeFilters.length > 0
      ? historyTypeFilters.map((type) => typeLabels[type] ?? type).join(", ")
      : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const today = localDate(Date.now(), appSettings.timezone);
  const sevenDaysAgoDate = new Date();
  sevenDaysAgoDate.setDate(sevenDaysAgoDate.getDate() - 7);
  const sevenDaysAgo = formatDateLocal(sevenDaysAgoDate);
  const isDefaultFilters =
    historyTypeFilters.length === 0 &&
    !search &&
    historyDateFrom === sevenDaysAgo &&
    historyDateTo === today;
  const switchButton = (view, label) => {
    const active = historyView === view;
    return (
      <button
        type="button"
        aria-pressed={active}
        onClick={() => setHistoryView(view)}
        style={{
          border: 0,
          borderRadius: "6px",
          padding: "0.4rem 0.7rem",
          fontSize: "14px",
          fontWeight: "700",
          cursor: "pointer",
          whiteSpace: "nowrap",
          backgroundColor: active ? "#333" : "transparent",
          color: active ? "#fff" : "#333",
        }}
      >
        {label}
      </button>
    );
  };

  return (
    <div style={styles.content}>
      <div id="history-filters" style={{ marginBottom: "1.25rem" }}>
        {/* One compact row: List / Charts on the left, the filters chip on
            the right. The chip says what's shown; tapping it opens the
            filter options underneath. */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "0.5rem",
          }}
        >
          <div
            style={{
              display: "flex",
              flex: "none",
              padding: "3px",
              gap: "2px",
              borderRadius: "8px",
              backgroundColor: "#fff",
              border: "1px solid #e0e0e0",
            }}
          >
            {switchButton("list", "📃 List")}
            {switchButton("charts", "📊 Charts")}
          </div>
          <button
            type="button"
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen((open) => !open)}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "0.35rem",
              minWidth: 0,
              padding: "0.45rem 0.75rem",
              borderRadius: "999px",
              border: `1px solid ${filtersOpen ? "#333" : "#d0d0d0"}`,
              backgroundColor: "#fff",
              color: "#333",
              fontSize: "14px",
              fontWeight: "600",
              cursor: "pointer",
            }}
          >
            <span>🔍</span>
            <span
              style={{
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {filterSummary}
            </span>
            <span
              aria-hidden="true"
              style={{ fontSize: "11px", color: "#666" }}
            >
              {filtersOpen ? "▴" : "▾"}
            </span>
          </button>
        </div>
        {filtersOpen && (
          <div
            style={{ ...styles.card, marginTop: "0.75rem", marginBottom: 0 }}
          >
            {historyView === "list" && (
              <div style={styles.formGroup}>
                <label style={styles.label}>Type</label>
                <div
                  style={{
                    display: "flex",
                    gap: "0.6rem",
                    flexWrap: "wrap",
                  }}
                >
                  {[
                    {
                      type: "symptoms",
                      icon: "🤒",
                      label: "Symptom",
                    },
                    {
                      type: "food",
                      icon: "🍎",
                      label: "Food",
                    },
                    {
                      type: "supplements",
                      icon: "💊",
                      label: "Pills",
                    },
                    {
                      type: "gym",
                      icon: "🤸",
                      label: "Activity",
                    },
                    {
                      type: "medical",
                      icon: "⛑️",
                      label: "Visits",
                    },
                    {
                      type: "journal",
                      icon: "📔",
                      label: "Journal",
                    },
                    !appSettings.hideWeightCard && {
                      type: "weight",
                      icon: "⚖️",
                      label: "Weight",
                    },
                    !appSettings.hideVitalsCard && {
                      type: "vitals",
                      icon: "🩺",
                      label: "BP",
                    },
                    !appSettings.hideSleepCard && {
                      type: "sleep",
                      icon: "😴",
                      label: "Sleep",
                    },
                    !appSettings.hideFastingCard && {
                      type: "fasting",
                      icon: "⏳",
                      label: "Fasting",
                    },
                  ]
                    .filter(Boolean)
                    .map((opt) => {
                      const selected = historyTypeFilters.includes(opt.type);
                      return (
                        <button
                          key={opt.type}
                          onClick={() => {
                            setHistoryTypeFilters((prev) =>
                              selected
                                ? prev.filter((t) => t !== opt.type)
                                : [...prev, opt.type],
                            );
                          }}
                          style={{
                            border: 0,
                            padding: 0,
                            background: "transparent",
                            textAlign: "inherit",
                            ...{
                              display: "flex",
                              flexDirection: "column",
                              alignItems: "center",
                              gap: "0.3rem",
                              padding: "0.75rem 0.4rem",
                              border: selected
                                ? "2px solid #333"
                                : "2px solid #e0e0e0",
                              backgroundColor: selected ? "#333" : "#fff",
                              borderRadius: "8px",
                              cursor: "pointer",
                              minWidth: "68px",
                              flex: "1 1 68px",
                            },
                          }}
                          type="button"
                        >
                          <div
                            style={{
                              fontSize: "22px",
                            }}
                          >
                            {opt.icon}
                          </div>
                          <div
                            style={{
                              fontSize: "11px",
                              fontWeight: "600",
                              color: selected ? "#fff" : "#333",
                            }}
                          >
                            {opt.label}
                          </div>
                        </button>
                      );
                    })}
                </div>
              </div>
            )}
            <div style={styles.twoColumnForm}>
              <div style={styles.formGroup}>
                <label style={styles.label}>From</label>
                <input
                  type="date"
                  value={historyDateFrom}
                  onChange={(e) => setHistoryDateFrom(e.target.value)}
                  style={{
                    ...styles.input,
                    fontSize: "15px",
                    padding: "0.75rem 0.5rem",
                  }}
                />
              </div>
              <div style={styles.formGroup}>
                <label style={styles.label}>To</label>
                <input
                  type="date"
                  value={historyDateTo}
                  onChange={(e) => setHistoryDateTo(e.target.value)}
                  style={{
                    ...styles.input,
                    fontSize: "15px",
                    padding: "0.75rem 0.5rem",
                  }}
                />
              </div>
            </div>
          </div>
        )}
        {historyView === "list" && (
          // Search stays out of the fold: it's how entries get found.
          <div style={{ marginTop: "0.75rem" }}>
            <label style={styles.label} htmlFor="history-search">
              Search
            </label>
            <input
              id="history-search"
              type="search"
              placeholder="e.g., Levadopa, headache…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={styles.input}
            />
          </div>
        )}
        {!isDefaultFilters && (
          <div
            onClick={() => {
              setSearch("");
              setHistoryTypeFilters([]);
              setHistoryDateFrom(sevenDaysAgo);
              setHistoryDateTo(today);
            }}
            style={{
              marginTop: "0.6rem",
              textAlign: "center",
              color: "#666",
              fontWeight: "600",
              fontSize: "14px",
              cursor: "pointer",
            }}
          >
            Reset filters
          </div>
        )}
      </div>

      {historyView === "list" &&
        (() => {
          const dates = Object.keys(entries)
            .filter(
              (d) =>
                (!historyDateFrom || d >= historyDateFrom) &&
                (!historyDateTo || d <= historyDateTo),
            )
            .sort()
            .reverse();
          const dayGroups = dates
            .map((d) => ({
              date: d,
              items: buildDayItemsForHistory(
                entries[d] || {},
                historyTypeFilters,
                appSettings.weightUnit || "kg",
              ).filter((item) => matchesHistorySearch(item, search)),
            }))
            .filter((g) => g.items.length > 0);
          if (dayGroups.length === 0) {
            return (
              <div style={styles.card}>
                <div style={styles.emptyState}>
                  No entries match these filters.
                </div>
              </div>
            );
          }
          return (
            <div style={styles.card}>
              <div style={{ display: "flex", justifyContent: "flex-end" }}>
                <DensitySwitch value={density} onChange={setDensity} />
              </div>
              {dayGroups.map((group) => (
                <div key={group.date}>
                  <div
                    style={{
                      fontWeight: "700",
                      fontSize: "15px",
                      color: "#333",
                      marginTop: "1.25rem",
                      marginBottom: "0.25rem",
                    }}
                  >
                    {parseLocalDate(group.date).toLocaleDateString("en-US", {
                      weekday: "long",
                      month: "short",
                      day: "numeric",
                    })}
                  </div>
                  {group.items.map((item) => {
                    const key = `${group.date}:${item.category}:${item.id}`;
                    // The list's row data is display-shaped (e.g. fasting's
                    // time is its end); edit the stored entry itself.
                    const original = (
                      entries[group.date]?.[item.category] ?? []
                    ).find((entry) => entry.id === item.id);
                    if (editingKey === key && original)
                      return (
                        <div key={key} style={{ marginTop: "0.5rem" }}>
                          <EntryEditPanel
                            model={model}
                            item={{
                              id: item.id,
                              category: item.category,
                              entry: original,
                            }}
                            onClose={() => setEditingKey(null)}
                            saveOptions={{ stay: true }}
                          />
                        </div>
                      );
                    return (
                      <HistoryRow
                        key={key}
                        item={item}
                        time={timeRangeLabel(
                          item.time,
                          item.until,
                          formatTime12h,
                        )}
                        full={density === "full"}
                        open={openKey === key}
                        onToggle={() =>
                          setOpenKey((open) => (open === key ? null : key))
                        }
                        onEdit={
                          original
                            ? () => {
                                startEdit(item.category, original, group.date);
                                // startEdit defaults the Date field to the
                                // viewed day; keep the entry on its own day
                                // unless changed.
                                setEditDate(group.date);
                                setOpenKey(null);
                                setEditingKey(key);
                              }
                            : undefined
                        }
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          );
        })()}

      {historyView === "charts" && isWeightDone(model) && (
        // Today's weigh-in is done: its card lives here, not on the Dashboard.
        <WeightCard model={model} />
      )}
      {historyView === "charts" && !appSettings.hideWeightCard && (
        <div style={styles.card}>
          <div style={{ ...styles.cardTitle, flexWrap: "wrap", gap: "0.5rem" }}>
            <span>⚖️ Weight Trend</span>
            <WeighInSwitch value={weighInView} onChange={setWeighInView} />
          </div>
          {(() => {
            const emptyMessage = weighInEmptyMessage(
              entries,
              Object.keys(entries).filter(
                (d) =>
                  (!historyDateFrom || d >= historyDateFrom) &&
                  (!historyDateTo || d <= historyDateTo),
              ),
              weighInView,
            );
            if (emptyMessage) {
              return <div style={styles.emptyState}>{emptyMessage}</div>;
            }
            return (
              <div
                style={{
                  position: "relative",
                  height: "280px",
                }}
              >
                <canvas ref={weightChartRef}></canvas>
              </div>
            );
          })()}
        </div>
      )}

      {historyView === "charts" && !appSettings.hideVitalsCard && (
        <div style={styles.card}>
          <div style={styles.cardTitle}>🩺 Blood Pressure Trend</div>
          {(() => {
            const hasData = Object.keys(entries).some((d) => {
              if (historyDateFrom && d < historyDateFrom) return false;
              if (historyDateTo && d > historyDateTo) return false;
              const v = entries[d] && entries[d].vitals;
              return v && v.length > 0;
            });
            if (!hasData) {
              return (
                <div style={styles.emptyState}>
                  No blood pressure entries in this date range yet.
                </div>
              );
            }
            return (
              <div
                style={{
                  position: "relative",
                  height: "280px",
                }}
              >
                <canvas ref={bpChartRef}></canvas>
              </div>
            );
          })()}
        </div>
      )}

      {historyView === "charts" && !appSettings.hideSleepCard && (
        <div style={styles.card}>
          <div style={styles.cardTitle}>😴 Sleep Duration</div>
          {(() => {
            const hasData = Object.keys(entries).some((d) => {
              if (historyDateFrom && d < historyDateFrom) return false;
              if (historyDateTo && d > historyDateTo) return false;
              const s = entries[d] && entries[d].sleep;
              return s && s.length > 0;
            });
            if (!hasData) {
              return (
                <div style={styles.emptyState}>
                  No sleep entries in this date range yet.
                </div>
              );
            }
            return (
              <div
                style={{
                  position: "relative",
                  height: "280px",
                }}
              >
                <canvas ref={sleepChartRef}></canvas>
              </div>
            );
          })()}
        </div>
      )}

      {historyView === "charts" && !appSettings.hideFastingCard && (
        <div style={styles.card}>
          <div style={styles.cardTitle}>⏳ Fasting Duration</div>
          {(() => {
            const hasData = Object.keys(entries).some((d) => {
              if (historyDateFrom && d < historyDateFrom) return false;
              if (historyDateTo && d > historyDateTo) return false;
              const f = entries[d] && entries[d].fasting;
              return f && f.length > 0;
            });
            if (!hasData) {
              return (
                <div style={styles.emptyState}>
                  No fasting entries in this date range yet.
                </div>
              );
            }
            return (
              <div
                style={{
                  position: "relative",
                  height: "280px",
                }}
              >
                <canvas ref={fastingChartRef}></canvas>
              </div>
            );
          })()}
        </div>
      )}

      {historyView === "charts" && (
        <div style={styles.card}>
          <div style={styles.cardTitle}>🎯 Plan Completion</div>
          {(() => {
            const hasData = Object.keys(entries).some((d) => {
              if (historyDateFrom && d < historyDateFrom) return false;
              if (historyDateTo && d > historyDateTo) return false;
              const planned =
                Object.values(recurringSupps).some((s) => scheduledOn(s, d)) ||
                Object.values(recurringGym).some((g) => scheduledOn(g, d)) ||
                Object.values(recurringMeals).some((m) => scheduledOn(m, d));
              return planned;
            });
            if (!hasData) {
              return (
                <div style={styles.emptyState}>
                  No planned supplements or gym items in this date range yet.
                </div>
              );
            }
            return (
              <div
                style={{
                  position: "relative",
                  height: "280px",
                }}
              >
                <canvas ref={planCompletionChartRef}></canvas>
              </div>
            );
          })()}
        </div>
      )}

      {historyView === "charts" && (
        <div style={styles.card}>
          <div style={styles.cardTitle}>🔗 Food–Symptom Patterns</div>
          <div style={styles.formGroup}>
            <label style={styles.label}>Look back window</label>
            <select
              value={correlationWindowHours}
              onChange={(e) =>
                setCorrelationWindowHours(parseFloat(e.target.value))
              }
              style={styles.select}
            >
              <option value={2}>Within 2 hours</option>
              <option value={4}>Within 4 hours</option>
              <option value={6}>Within 6 hours</option>
              <option value={12}>Within 12 hours</option>
              <option value={24}>Any time that day</option>
            </select>
          </div>
          <div style={styles.formGroup}>
            <label style={styles.label}>Minimum severity</label>
            <input
              type="range"
              min="1"
              max="5"
              value={minSeverityFilter}
              onChange={(e) => setMinSeverityFilter(parseInt(e.target.value))}
              style={{
                width: "100%",
              }}
            />
            <div
              style={{
                textAlign: "center",
                fontSize: "13px",
                color: "#666",
                marginTop: "0.3rem",
              }}
            >
              Level: {minSeverityFilter}+ / 5
            </div>
          </div>
          {(() => {
            const dayGroups = getSymptomFoodContext(
              historyDateFrom,
              historyDateTo,
              correlationWindowHours,
              minSeverityFilter,
            );
            if (dayGroups.length === 0) {
              return (
                <div style={styles.emptyState}>
                  No symptoms with a time logged in this range yet.
                </div>
              );
            }
            const formatDuration = (diffMin) => {
              const h = Math.floor(diffMin / 60);
              const m = diffMin % 60;
              if (h === 0) return `${m}m before`;
              if (m === 0) return `${h}h before`;
              return `${h}h ${m}m before`;
            };
            return (
              <div>
                {dayGroups.map((group) => (
                  <div key={group.date}>
                    <div
                      style={{
                        fontWeight: "700",
                        fontSize: "15px",
                        color: "#333",
                        marginTop: "1.25rem",
                        marginBottom: "0.25rem",
                      }}
                    >
                      {parseLocalDate(group.date).toLocaleDateString("en-US", {
                        weekday: "long",
                        month: "short",
                        day: "numeric",
                      })}
                    </div>
                    {group.symptomRows.map(({ symptom, precedingFoods }) => (
                      <div
                        key={symptom.id}
                        style={{
                          padding: "0.75rem 0",
                          borderBottom: "1px solid #eee",
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            gap: "0.75rem",
                          }}
                        >
                          <div
                            style={{
                              fontSize: "16px",
                              fontWeight: "600",
                              color: "#333",
                            }}
                          >
                            🤒 {symptom.symptom} — Level {symptom.level}/5
                          </div>
                          <div
                            style={{
                              fontSize: "14px",
                              color: "#666",
                              fontWeight: "600",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {formatTime12h(symptom.time)}
                          </div>
                        </div>
                        {precedingFoods.length === 0 ? (
                          <div
                            style={{
                              fontSize: "13px",
                              color: "#999",
                              marginTop: "0.4rem",
                              marginLeft: "1.5rem",
                            }}
                          >
                            No food logged in this window.
                          </div>
                        ) : (
                          <div
                            style={{
                              marginTop: "0.4rem",
                              marginLeft: "1.5rem",
                            }}
                          >
                            {precedingFoods.map((c, idx) => (
                              <div
                                key={idx}
                                style={{
                                  display: "flex",
                                  justifyContent: "space-between",
                                  gap: "0.75rem",
                                  fontSize: "13px",
                                  color: "#666",
                                  marginBottom: "0.2rem",
                                }}
                              >
                                <span>🍎 {c.food.note}</span>
                                <span
                                  style={{
                                    whiteSpace: "nowrap",
                                    color: "#999",
                                  }}
                                >
                                  {formatDuration(c.diffMin)}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
}
