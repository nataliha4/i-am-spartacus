import { useEffect, useRef, useState } from "react";
import { fastHours, localDate } from "../../shared/model";
import { weightInputValue, decimalToHoursMinutes } from "../../shared/units";
import { latestByTime } from "../../shared/selectors";

const formatSleepHM = (decimalHours) => {
  const { hours, minutes } = decimalToHoursMinutes(decimalHours);
  return minutes ? `${hours}h ${minutes}m` : `${hours}h`;
};

export default function SharedStats({
  state,
  styles,
  parseLocalDate,
  formatDateLocal,
  formatTime12h,
}) {
  const { entries, appSettings } = state;
  const weightUnit = appSettings.weightUnit || "kg";
  const [dateFrom, setDateFrom] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return formatDateLocal(d);
  });
  const [dateTo, setDateTo] = useState(() =>
    localDate(Date.now(), appSettings.timezone),
  );
  const [Chart, setChart] = useState(null);
  useEffect(() => {
    if (Chart) return;
    let cancelled = false;
    import("chart.js/auto").then((module) => {
      if (!cancelled) setChart(() => module.default);
    });
    return () => {
      cancelled = true;
    };
  }, [Chart]);
  const weightChartRef = useRef(null);
  const weightChartInstanceRef = useRef(null);
  const bpChartRef = useRef(null);
  const bpChartInstanceRef = useRef(null);
  const sleepChartRef = useRef(null);
  const sleepChartInstanceRef = useRef(null);
  const fastingChartRef = useRef(null);
  const fastingChartInstanceRef = useRef(null);

  const inRange = (d) =>
    (!dateFrom || d >= dateFrom) && (!dateTo || d <= dateTo);

  useEffect(() => {
    if (!Chart || !weightChartRef.current) return;
    const dates = Object.keys(entries).filter(inRange).sort();
    const labels = [];
    const dataPoints = [];
    dates.forEach((d) => {
      const dayWeights = entries[d] && entries[d].weight;
      if (dayWeights && dayWeights.length > 0) {
        const latest = latestByTime(dayWeights);
        labels.push(
          parseLocalDate(d).toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
          }),
        );
        dataPoints.push(
          weightInputValue(parseFloat(latest.weight), weightUnit),
        );
      }
    });
    if (weightChartInstanceRef.current) {
      weightChartInstanceRef.current.destroy();
      weightChartInstanceRef.current = null;
    }
    if (dataPoints.length === 0) return;
    const target = appSettings.targetWeight
      ? weightInputValue(parseFloat(appSettings.targetWeight), weightUnit)
      : null;
    const datasets = [
      {
        label: `Weight (${weightUnit})`,
        data: dataPoints,
        borderColor: "#333",
        backgroundColor: "rgba(51, 51, 51, 0.1)",
        tension: 0.3,
        pointRadius: 4,
        pointBackgroundColor: "#333",
        fill: true,
      },
    ];
    if (target !== null) {
      datasets.push({
        label: "Target",
        data: labels.map(() => target),
        borderColor: "#27ae60",
        borderDash: [6, 6],
        pointRadius: 0,
        fill: false,
      });
    }
    weightChartInstanceRef.current = new Chart(weightChartRef.current, {
      type: "line",
      data: { labels, datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: target !== null, position: "bottom" } },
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
    });
    return () => {
      if (weightChartInstanceRef.current) {
        weightChartInstanceRef.current.destroy();
        weightChartInstanceRef.current = null;
      }
    };
  }, [Chart, entries, dateFrom, dateTo, appSettings.targetWeight, weightUnit]);

  useEffect(() => {
    if (!Chart || !bpChartRef.current) return;
    const dates = Object.keys(entries).filter(inRange).sort();
    // Every reading is its own point, not just the day's latest, since
    // multiple readings in one day (e.g. before/after a meal) are the point.
    const labels = [];
    const systolicPoints = [];
    const diastolicPoints = [];
    dates.forEach((d) => {
      const dayVitals = entries[d] && entries[d].vitals;
      if (!dayVitals || dayVitals.length === 0) return;
      const dateLabel = parseLocalDate(d).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      });
      [...dayVitals]
        .sort((a, b) =>
          (a.time && a.time !== "No time set" ? a.time : "24:00").localeCompare(
            b.time && b.time !== "No time set" ? b.time : "24:00",
          ),
        )
        .forEach((entry) => {
          const timeLabel =
            entry.time && entry.time !== "No time set"
              ? formatTime12h(entry.time)
              : null;
          labels.push(timeLabel ? `${dateLabel}, ${timeLabel}` : dateLabel);
          systolicPoints.push(Number(entry.systolic));
          diastolicPoints.push(Number(entry.diastolic));
        });
    });
    if (bpChartInstanceRef.current) {
      bpChartInstanceRef.current.destroy();
      bpChartInstanceRef.current = null;
    }
    if (systolicPoints.length === 0) return;
    bpChartInstanceRef.current = new Chart(bpChartRef.current, {
      type: "line",
      data: {
        labels,
        datasets: [
          {
            label: "Systolic",
            data: systolicPoints,
            borderColor: "#c0392b",
            backgroundColor: "rgba(192, 57, 43, 0.1)",
            tension: 0.3,
            pointRadius: 4,
            pointBackgroundColor: "#c0392b",
            fill: true,
          },
          {
            label: "Diastolic",
            data: diastolicPoints,
            borderColor: "#2980b9",
            backgroundColor: "rgba(41, 128, 185, 0.1)",
            tension: 0.3,
            pointRadius: 4,
            pointBackgroundColor: "#2980b9",
            fill: true,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: true, position: "bottom" } },
        scales: {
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
    });
    return () => {
      if (bpChartInstanceRef.current) {
        bpChartInstanceRef.current.destroy();
        bpChartInstanceRef.current = null;
      }
    };
  }, [Chart, entries, dateFrom, dateTo]);

  useEffect(() => {
    if (!Chart || !sleepChartRef.current) return;
    const dates = Object.keys(entries).filter(inRange).sort();
    // Every reading is its own bar, not just the day's latest, so a nap
    // shows up alongside that night's sleep instead of being collapsed.
    const labels = [];
    const deepPoints = [];
    const remPoints = [];
    const otherPoints = [];
    dates.forEach((d) => {
      const daySleep = entries[d] && entries[d].sleep;
      if (!daySleep || daySleep.length === 0) return;
      const dateLabel = parseLocalDate(d).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      });
      [...daySleep]
        .sort((a, b) =>
          (a.time && a.time !== "No time set" ? a.time : "24:00").localeCompare(
            b.time && b.time !== "No time set" ? b.time : "24:00",
          ),
        )
        .forEach((entry) => {
          const timeLabel =
            entry.time && entry.time !== "No time set"
              ? formatTime12h(entry.time)
              : null;
          labels.push(timeLabel ? `${dateLabel}, ${timeLabel}` : dateLabel);
          const total = Number(entry.totalHours);
          const deep = entry.deepHours ? Number(entry.deepHours) : 0;
          const rem = entry.remHours ? Number(entry.remHours) : 0;
          deepPoints.push(deep);
          remPoints.push(rem);
          otherPoints.push(Math.max(total - deep - rem, 0));
        });
    });
    if (sleepChartInstanceRef.current) {
      sleepChartInstanceRef.current.destroy();
      sleepChartInstanceRef.current = null;
    }
    if (labels.length === 0) return;
    sleepChartInstanceRef.current = new Chart(sleepChartRef.current, {
      type: "bar",
      data: {
        labels,
        datasets: [
          {
            label: "Deep Sleep",
            data: deepPoints,
            backgroundColor: "#6c3483",
            stack: "sleep",
          },
          {
            label: "REM Sleep",
            data: remPoints,
            backgroundColor: "#16a085",
            stack: "sleep",
          },
          {
            label: "Other Sleep",
            data: otherPoints,
            backgroundColor: "#5b6fa8",
            stack: "sleep",
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: true, position: "bottom" },
          tooltip: {
            mode: "index",
            intersect: false,
            callbacks: {
              label: (item) =>
                `${item.dataset.label}: ${formatSleepHM(item.parsed.y)}`,
              footer: (items) =>
                `Total: ${formatSleepHM(items.reduce((sum, item) => sum + item.parsed.y, 0))}`,
            },
          },
        },
        scales: {
          y: { stacked: true, ticks: { callback: (v) => `${v}h` } },
          x: {
            stacked: true,
            ticks: {
              autoSkip: true,
              maxTicksLimit: 10,
              maxRotation: 45,
              minRotation: 0,
            },
          },
        },
      },
    });
    return () => {
      if (sleepChartInstanceRef.current) {
        sleepChartInstanceRef.current.destroy();
        sleepChartInstanceRef.current = null;
      }
    };
  }, [Chart, entries, dateFrom, dateTo]);

  useEffect(() => {
    if (appSettings.hideFastingCard) return;
    if (!Chart || !fastingChartRef.current) return;
    const dates = Object.keys(entries).filter(inRange).sort();
    const goalHours = appSettings.fastingGoalHours || 16;
    const labels = [];
    const dataPoints = [];
    dates.forEach((d) => {
      const dayFasts = entries[d] && entries[d].fasting;
      if (dayFasts && dayFasts.length > 0) {
        let totalHours = 0;
        dayFasts.forEach((f) => {
          if (!f.start || !f.end) return;
          totalHours += fastHours(f.startTimestampMs, f.endTimestampMs);
        });
        labels.push(
          parseLocalDate(d).toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
          }),
        );
        dataPoints.push(totalHours);
      }
    });
    if (fastingChartInstanceRef.current) {
      fastingChartInstanceRef.current.destroy();
      fastingChartInstanceRef.current = null;
    }
    if (dataPoints.length === 0) return;
    const barColors = dataPoints.map((h) =>
      h >= goalHours ? "#27ae60" : "#f39c12",
    );
    fastingChartInstanceRef.current = new Chart(fastingChartRef.current, {
      data: {
        labels,
        datasets: [
          {
            type: "bar",
            label: "Hours Fasted",
            data: dataPoints,
            backgroundColor: barColors,
          },
          {
            type: "line",
            label: `Goal (${goalHours}h)`,
            data: labels.map(() => goalHours),
            borderColor: "#333",
            borderDash: [6, 6],
            pointRadius: 0,
            fill: false,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: true, position: "bottom" } },
        scales: {
          y: { ticks: { callback: (v) => `${v}h` } },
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
    });
    return () => {
      if (fastingChartInstanceRef.current) {
        fastingChartInstanceRef.current.destroy();
        fastingChartInstanceRef.current = null;
      }
    };
  }, [
    Chart,
    entries,
    dateFrom,
    dateTo,
    appSettings.fastingGoalHours,
    appSettings.hideFastingCard,
  ]);

  const hasWeightData = Object.keys(entries).some((d) => {
    if (!inRange(d)) return false;
    const w = entries[d] && entries[d].weight;
    return w && w.length > 0;
  });
  const hasBpData = Object.keys(entries).some((d) => {
    if (!inRange(d)) return false;
    const v = entries[d] && entries[d].vitals;
    return v && v.length > 0;
  });
  const hasSleepData = Object.keys(entries).some((d) => {
    if (!inRange(d)) return false;
    const s = entries[d] && entries[d].sleep;
    return s && s.length > 0;
  });
  const hasFastingData = Object.keys(entries).some((d) => {
    if (!inRange(d)) return false;
    const f = entries[d] && entries[d].fasting;
    return f && f.length > 0;
  });

  return (
    <>
      <div style={styles.card}>
        <div style={styles.cardTitle}>🔍 Filters</div>
        <div style={styles.twoColumnForm}>
          <div style={styles.formGroup}>
            <label style={styles.label}>From</label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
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
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              style={{
                ...styles.input,
                fontSize: "15px",
                padding: "0.75rem 0.5rem",
              }}
            />
          </div>
        </div>
      </div>

      {!appSettings.hideWeightCard && (
        <div style={styles.card}>
          <div style={styles.cardTitle}>⚖️ Weight Trend</div>
          {hasWeightData ? (
            <div style={{ position: "relative", height: "280px" }}>
              <canvas ref={weightChartRef}></canvas>
            </div>
          ) : (
            <div style={styles.emptyState}>
              No weight entries in this date range yet.
            </div>
          )}
        </div>
      )}

      {!appSettings.hideVitalsCard && (
        <div style={styles.card}>
          <div style={styles.cardTitle}>🩺 Blood Pressure Trend</div>
          {hasBpData ? (
            <div style={{ position: "relative", height: "280px" }}>
              <canvas ref={bpChartRef}></canvas>
            </div>
          ) : (
            <div style={styles.emptyState}>
              No blood pressure entries in this date range yet.
            </div>
          )}
        </div>
      )}

      {!appSettings.hideSleepCard && (
        <div style={styles.card}>
          <div style={styles.cardTitle}>😴 Sleep Duration</div>
          {hasSleepData ? (
            <div style={{ position: "relative", height: "280px" }}>
              <canvas ref={sleepChartRef}></canvas>
            </div>
          ) : (
            <div style={styles.emptyState}>
              No sleep entries in this date range yet.
            </div>
          )}
        </div>
      )}

      {!appSettings.hideFastingCard && (
        <div style={styles.card}>
          <div style={styles.cardTitle}>⏳ Fasting Duration</div>
          {hasFastingData ? (
            <div style={{ position: "relative", height: "280px" }}>
              <canvas ref={fastingChartRef}></canvas>
            </div>
          ) : (
            <div style={styles.emptyState}>
              No fasting entries in this date range yet.
            </div>
          )}
        </div>
      )}
    </>
  );
}
