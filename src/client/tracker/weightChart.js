import { weighInSeries } from "../../shared/selectors";
import { weightInputValue } from "../../shared/units";

const SERIES = {
  morning: { label: "☀️ Morning", color: "#b86e00" },
  evening: { label: "🌒 Evening", color: "#3b4a8f" },
};
const VIEWS = ["morning", "evening", "both"];
const STORAGE_KEY = "spartacus.weighInView";

// The pick is a per-device convenience; storage can be unavailable (private
// windows, blocked site data), so it always falls back to Mornings.
export function readWeighInView() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return VIEWS.includes(stored) ? stored : "morning";
  } catch {
    return "morning";
  }
}
export function storeWeighInView(view) {
  try {
    localStorage.setItem(STORAGE_KEY, view);
  } catch {
    // Not remembered on this device; the chart still switches.
  }
}

/** Why the Weight Trend chart has nothing to draw, or null when it does. */
export function weighInEmptyMessage(entries, dates, view) {
  if (!dates.some((date) => (entries[date]?.weight ?? []).length > 0))
    return "No weight entries in this date range yet.";
  const series = weighInSeries(entries, dates);
  const has = (key) => series[key].some((value) => value !== null);
  if (view === "morning" && !has("morning"))
    return "No morning weigh-ins (before noon) in this date range.";
  if (view === "evening" && !has("evening"))
    return "No evening weigh-ins (noon or later) in this date range.";
  if (view === "both" && !has("morning") && !has("evening"))
    return "No timed weigh-ins in this date range.";
  return null;
}

/** Chart.js config for the Weight Trend chart, or null when nothing to plot. */
export function weightChartConfig({
  entries,
  dates,
  view,
  weightUnit,
  targetWeight,
  parseLocalDate,
}) {
  const series = weighInSeries(entries, dates);
  const shown = view === "both" ? ["morning", "evening"] : [view];
  if (!shown.some((key) => series[key].some((value) => value !== null)))
    return null;
  const labels = series.dates.map((date) =>
    parseLocalDate(date).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    }),
  );
  const datasets = shown.map((key) => ({
    label: `${SERIES[key].label} (${weightUnit})`,
    data: series[key].map((kg) =>
      kg === null ? null : weightInputValue(kg, weightUnit),
    ),
    borderColor: SERIES[key].color,
    backgroundColor: SERIES[key].color,
    pointBackgroundColor: SERIES[key].color,
    tension: 0.3,
    pointRadius: 4,
    spanGaps: true,
    fill: false,
  }));
  if (targetWeight) {
    const target = weightInputValue(parseFloat(targetWeight), weightUnit);
    datasets.push({
      label: "Target",
      data: labels.map(() => target),
      borderColor: "#27ae60",
      borderDash: [6, 6],
      pointRadius: 0,
      fill: false,
    });
  }
  return {
    type: "line",
    data: { labels, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: true, position: "bottom" } },
      scales: {
        y: {
          ticks: {
            callback: (v) => `${Math.round(v * 10) / 10} ${weightUnit}`,
          },
        },
        x: {
          ticks: {
            autoSkip: true,
            maxTicksLimit: 10,
            maxRotation: 45,
            minRotation: 0,
          },
        },
      },
    },
  };
}
