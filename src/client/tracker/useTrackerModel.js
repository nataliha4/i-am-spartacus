import { completeChecklist, withMovedTime } from "../../shared/checklist";
import {
  historyItems,
  symptomFoodContext,
  latestByTime,
} from "../../shared/selectors";
import { fastGoal, fastReminder } from "../../shared/goals";
import { useState, useEffect, useRef } from "react";

import { useTracker } from "../TrackerProvider";
import { styles } from "./styles";
import {
  readWeighInView,
  storeWeighInView,
  weightChartConfig,
} from "./weightChart";
import {
  instant,
  localDate,
  localTime,
  fastHours,
  scheduledOn,
  dateSchema,
  WEIGHT_CHECKLIST_KEY,
} from "../../shared/model";
import {
  formatWeight,
  toKg,
  weightInputValue,
  hoursMinutesToDecimal,
  decimalToHoursMinutes,
} from "../../shared/units";
const round1 = (value) => Math.round(value * 10) / 10;
const formatSleepHM = (decimalHours) => {
  const { hours, minutes } = decimalToHoursMinutes(decimalHours);
  return minutes ? `${hours}h ${minutes}m` : `${hours}h`;
};
export default () => {
  const {
    state: {
      entries,
      recurringSupps,
      recurringGym,
      recurringMeals = {},
      appSettings,
      activeFast,
    },
    setEntries,
    setRecurringSupps,
    setRecurringGym,
    setRecurringMeals,
    setAppSettings,
    setActiveFast,
    startFastRemote,
    stopFastRemote,
    removeEntity,
    refresh,
  } = useTracker();
  const [activeFastDraft, setActiveFastDraft] = useState(null);
  const [nowTick, setNowTick] = useState(0);
  const [currentDate, updateCurrentDate] = useState(() =>
    localDate(Date.now(), appSettings.timezone),
  );
  const setCurrentDate = (date) => {
    if (dateSchema.safeParse(date).success) updateCurrentDate(date);
  };
  const [activeTab, setActiveTab] = useState("dashboard");
  const [weighInPick, setWeighInPick] = useState(readWeighInView);
  // Set only right after logging a weight the pick would hide; cleared on
  // leaving Stats or on any tap of the switch.
  const [weighInVisit, setWeighInVisit] = useState(null);
  const weighInView = weighInVisit ?? weighInPick;
  const setWeighInView = (view) => {
    setWeighInVisit(null);
    setWeighInPick(view);
    storeWeighInView(view);
  };
  useEffect(() => {
    if (activeTab !== "history") setWeighInVisit(null);
  }, [activeTab]);
  // Someone else's shared Timeline currently being viewed on the Family
  // tab — { userId, email, role } | null. Lifted here (not local to
  // Family) so Tracker can collapse its own date nav and tabs while it's
  // set, since those controls belong to this account, not the one shown.
  const [viewing, setViewing] = useState(null);
  const [formData, setFormData] = useState({
    fastingStart: "",
    fastingEnd: "",
    supplement: "",
    supplementTime: "",
    supplementNotes: "",
    symptom: "",
    symptomLevel: 3,
    symptomNotes: "",
    symptomDate: "",
    symptomTime: "",
    weight: "",
    targetWeight: "",
    foodNote: "",
    foodTime: "",
    foodNotes: "",
    vitalsSystolic: "",
    vitalsDiastolic: "",
    vitalsPulse: "",
    vitalsNotes: "",
    vitalsTime: "",
    weightEntry: "",
    weightTime: "",
    sleepHours: "",
    sleepMinutes: "",
    sleepDeepHoursH: "",
    sleepDeepHoursM: "",
    sleepRemHoursH: "",
    sleepRemHoursM: "",
    sleepNotes: "",
    sleepTime: "",
    medicalEvent: "",
    medicalNotes: "",
    medicalTime: "",
    foodUntil: "",
    journalText: "",
    journalTime: "",
    journalUntil: "",
    gymActivity: "",
    gymNotes: "",
    gymTime: "",
    recurringName: "",
    recurringTime: "",
    recurringFrequency: "daily",
    recurringDayOfWeek: "1",
    recurringGymName: "",
    recurringGymTime: "",
    recurringGymFrequency: "daily",
    recurringGymDayOfWeek: "1",
    recurringMealName: "",
    recurringMealTime: "",
    recurringMealFrequency: "daily",
    recurringMealDayOfWeek: "1",
  });

  // Tick every 30s so the live elapsed-fasting display stays current
  useEffect(() => {
    const interval = setInterval(() => setNowTick((t) => t + 1), 30000);
    return () => clearInterval(interval);
  }, []);
  const dateKey = currentDate;

  // Parse a 'YYYY-MM-DD' string as a LOCAL date (avoids the classic JS bug where
  // new Date('YYYY-MM-DD') is parsed as UTC midnight and can display as the previous day)
  const parseLocalDate = (dateStr) => {
    const [y, m, d] = dateStr.split("-").map(Number);
    return new Date(y, m - 1, d);
  };

  // Format a Date object as 'YYYY-MM-DD' using LOCAL date parts (avoids toISOString(),
  // which converts to UTC first and can shift the date near midnight in some timezones)
  const formatDateLocal = (date) => {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  };
  const getCurrentTimeHHMM = () => localTime(Date.now(), appSettings.timezone);
  const getTodayDateKey = () => localDate(Date.now(), appSettings.timezone);
  const isViewingToday = currentDate === getTodayDateKey();
  const startFast = startFastRemote;
  const stopFast = stopFastRemote;
  const saveActiveFastStartTime = async (newDate, newTime) => {
    if (!activeFastDraft || !newDate || !newTime) return false;
    if (!dateSchema.safeParse(newDate).success) return false;
    const startTimestampMs = instant(
      newDate,
      newTime,
      activeFastDraft.timezone,
    );
    if (startTimestampMs > Date.now()) return false;
    return await setActiveFast({
      ...activeFastDraft,
      startTime: newTime,
      startDateKey: newDate,
      startTimestampMs,
    });
  };
  const getElapsedFastLabel = () => {
    if (!activeFast) return "";
    const elapsedMs = Date.now() - activeFast.startTimestampMs;
    const totalMinutes = Math.max(0, Math.floor(elapsedMs / 60000));
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return `${hours}h ${minutes}m`;
  };
  // Rounds to the nearest half hour, e.g. "5.5 hrs" — used only for the
  // auto-generated note lines, which don't need minute-level precision.
  const formatHoursRounded = (ms) => {
    const hours = Math.round((Math.max(0, ms) / 3600000) * 2) / 2;
    const value = Number.isInteger(hours) ? String(hours) : hours.toFixed(1);
    return `${value} hrs`;
  };
  const getElapsedFastHoursLabel = () =>
    activeFast
      ? formatHoursRounded(Date.now() - activeFast.startTimestampMs)
      : null;
  const getNextFastPrediction = () =>
    fastReminder(
      appSettings.fastingStartTime,
      appSettings.timezone,
      Date.now(),
    );
  const getFastTargetEnd = (
    startTimestampMs,
    timezone = appSettings.timezone,
    now = Date.now(),
  ) => fastGoal(startTimestampMs, appSettings.fastingGoalHours, timezone, now);
  const formatTime12h = (time24) => {
    if (!time24 || time24 === "No time set") return time24 || "No time set";
    const [hStr, mStr] = time24.split(":");
    let h = parseInt(hStr, 10);
    const suffix = h >= 12 ? "PM" : "AM";
    h = h % 12;
    if (h === 0) h = 12;
    return `${h}:${mStr} ${suffix}`;
  };
  const dayNames = [
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
  ];
  const selectedDayOfWeek = parseLocalDate(currentDate).getDay();
  const isSuppScheduledToday = (supp) => scheduledOn(supp, currentDate);
  const getTodayEntries = () => {
    return entries[dateKey] || {};
  };
  const getMostRecentWeight = () => {
    const dates = Object.keys(entries).sort().reverse();
    for (const d of dates) {
      const dayWeights = entries[d] && entries[d].weight;
      if (dayWeights && dayWeights.length > 0) {
        return {
          entry: latestByTime(dayWeights),
          date: d,
        };
      }
    }
    return null;
  };
  const getMostRecentFood = () => {
    const dates = Object.keys(entries).sort().reverse();
    for (const d of dates) {
      const dayFoods = (entries[d] && entries[d].food) || [];
      const withTime = dayFoods.filter(
        (f) => f.time && f.time !== "No time set",
      );
      if (withTime.length > 0) {
        const latest = withTime
          .slice()
          .sort((a, b) => b.time.localeCompare(a.time))[0];
        return { entry: latest, date: d };
      }
    }
    return null;
  };
  // One line per meal logged today (earliest first), each showing how long
  // ago it was eaten — lets a symptom note be checked against every meal of
  // the day, not just the most recent. Falls back to the single most recent
  // meal from an earlier day when nothing has been logged yet today.
  const getMealNoteLines = () => {
    const todayFoods = (
      (entries[dateKey] && entries[dateKey].food) ||
      []
    ).filter((f) => f.time && f.time !== "No time set");
    const meals =
      todayFoods.length > 0
        ? todayFoods
            .slice()
            .sort((a, b) => a.time.localeCompare(b.time))
            .map((entry) => ({ entry, date: dateKey }))
        : (() => {
            const found = getMostRecentFood();
            return found ? [found] : [];
          })();
    return meals.map(({ entry, date }) => {
      // A meal that took a while counts from when it ended.
      const ms = instant(
        date,
        entry.until || entry.time,
        entry.timezone ?? appSettings.timezone,
      );
      const label = formatHoursRounded(Date.now() - ms);
      const desc = entry.note ? ` (${entry.note})` : "";
      return `🥕 ${label} ago${desc}`;
    });
  };
  const buildDayItemsForHistory = historyItems;
  const getSymptomFoodContext = (from, to, hours, severity) =>
    symptomFoodContext(
      entries,
      from,
      to,
      hours,
      severity,
      appSettings.timezone,
    );
  // Returns the new entry's id (or false when it couldn't be saved).
  const addEntry = async (category, data) => {
    const id = crypto.randomUUID();
    const timestamp = new Date().toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
    const timezone = appSettings.timezone;
    if (
      !(await setEntries((prev) => ({
        ...prev,
        [dateKey]: {
          ...prev[dateKey],
          [category]: Array.isArray(prev[dateKey]?.[category])
            ? [
                ...prev[dateKey][category],
                {
                  ...data,
                  timestamp,
                  timezone,
                  id,
                },
              ]
            : [
                {
                  ...data,
                  timestamp,
                  timezone,
                  id,
                },
              ],
        },
      })))
    )
      return false; // Reset form
    setFormData({
      fastingStart: "",
      fastingEnd: "",
      supplement: "",
      supplementTime: "",
      supplementNotes: "",
      symptom: "",
      symptomLevel: 3,
      symptomNotes: "",
      symptomDate: "",
      symptomTime: "",
      weight: "",
      targetWeight: "",
      foodNote: "",
      foodTime: "",
      foodNotes: "",
      vitalsSystolic: "",
      vitalsDiastolic: "",
      vitalsPulse: "",
      vitalsNotes: "",
      vitalsTime: "",
      weightEntry: "",
      weightTime: "",
      sleepHours: "",
      sleepMinutes: "",
      sleepDeepHoursH: "",
      sleepDeepHoursM: "",
      sleepRemHoursH: "",
      sleepRemHoursM: "",
      sleepNotes: "",
      sleepTime: "",
      medicalEvent: "",
      medicalNotes: "",
      medicalTime: "",
      foodUntil: "",
      journalText: "",
      journalTime: "",
      journalUntil: "",
      gymActivity: "",
      gymNotes: "",
      gymTime: "",
      recurringName: "",
      recurringTime: "",
      recurringFrequency: "daily",
      recurringDayOfWeek: "1",
      recurringGymName: "",
      recurringGymTime: "",
      recurringGymFrequency: "daily",
      recurringGymDayOfWeek: "1",
      recurringMealName: "",
      recurringMealTime: "",
      recurringMealFrequency: "daily",
      recurringMealDayOfWeek: "1",
    });
    if (category === "weight") {
      // Land on the half of the day this reading belongs to, so it's in
      // view, without changing the remembered pick.
      if (/^\d{2}:\d{2}$/.test(String(data.time ?? ""))) {
        const half = data.time < "12:00" ? "morning" : "evening";
        setWeighInVisit(
          weighInPick === "both" || weighInPick === half ? null : half,
        );
      }
      setHistoryView("charts");
      setActiveTab("history");
    } else setActiveTab("dashboard");
    return id;
  };
  const deleteEntry = async (category, id, revision, { stay = false } = {}) => {
    if (
      !(await removeEntity(
        category === "fasting" ? "fast" : "entry",
        id,
        revision,
      ))
    )
      return false;
    if (!stay) setActiveTab("dashboard");
    return true;
  };
  const [editingId, setEditingId] = useState(null);
  const [timelineEditingKey, setTimelineEditingKey] = useState(null);
  const [addEntryType, setAddEntryType] = useState(null);
  const [editingActiveFastStart, setEditingActiveFastStart] = useState(false);
  const [showWeightEntryForm, setShowWeightEntryForm] = useState(false);
  const [showAddRecurringSupp, setShowAddRecurringSupp] = useState(false);
  const [showAddRecurringGym, setShowAddRecurringGym] = useState(false);
  const [showAddRecurringMeal, setShowAddRecurringMeal] = useState(false);
  const [historyTypeFilters, setHistoryTypeFilters] = useState([]);
  const [historyDateFrom, setHistoryDateFrom] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return formatDateLocal(d);
  });
  const [historyDateTo, setHistoryDateTo] = useState(() =>
    localDate(Date.now(), appSettings.timezone),
  );
  const [historyView, setHistoryView] = useState("charts");
  const [correlationWindowHours, setCorrelationWindowHours] = useState(6);
  const [minSeverityFilter, setMinSeverityFilter] = useState(1);
  const [Chart, setChart] = useState(null);
  useEffect(() => {
    if (activeTab === "history" && historyView === "charts" && !Chart) {
      let cancelled = false;
      import("chart.js/auto").then((module) => {
        if (!cancelled) setChart(() => module.default);
      });
      return () => {
        cancelled = true;
      };
    }
  }, [activeTab, historyView, Chart]);
  const weightChartRef = useRef(null);
  const weightChartInstanceRef = useRef(null);
  const bpChartRef = useRef(null);
  const bpChartInstanceRef = useRef(null);
  const sleepChartRef = useRef(null);
  const sleepChartInstanceRef = useRef(null);
  const fastingChartRef = useRef(null);
  const fastingChartInstanceRef = useRef(null);
  const planCompletionChartRef = useRef(null);
  const planCompletionChartInstanceRef = useRef(null);
  useEffect(() => {
    if (!Chart || activeTab !== "history" || historyView !== "charts") return;
    if (!weightChartRef.current) return;
    const dates = Object.keys(entries)
      .filter(
        (d) =>
          (!historyDateFrom || d >= historyDateFrom) &&
          (!historyDateTo || d <= historyDateTo),
      )
      .sort();
    if (weightChartInstanceRef.current) {
      weightChartInstanceRef.current.destroy();
      weightChartInstanceRef.current = null;
    }
    const config = weightChartConfig({
      entries,
      dates,
      view: weighInView,
      weightUnit: appSettings.weightUnit || "kg",
      targetWeight: appSettings.targetWeight,
      parseLocalDate,
    });
    if (!config) return;
    weightChartInstanceRef.current = new Chart(weightChartRef.current, config);
    return () => {
      if (weightChartInstanceRef.current) {
        weightChartInstanceRef.current.destroy();
        weightChartInstanceRef.current = null;
      }
    };
  }, [
    Chart,
    activeTab,
    historyView,
    entries,
    historyDateFrom,
    historyDateTo,
    appSettings.targetWeight,
    appSettings.weightUnit,
    weighInView,
  ]);
  useEffect(() => {
    if (!Chart || activeTab !== "history" || historyView !== "charts") return;
    if (!bpChartRef.current) return;
    const dates = Object.keys(entries)
      .filter(
        (d) =>
          (!historyDateFrom || d >= historyDateFrom) &&
          (!historyDateTo || d <= historyDateTo),
      )
      .sort();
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
        plugins: {
          legend: {
            display: true,
            position: "bottom",
          },
        },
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
  }, [Chart, activeTab, historyView, entries, historyDateFrom, historyDateTo]);
  useEffect(() => {
    if (!Chart || activeTab !== "history" || historyView !== "charts") return;
    if (!sleepChartRef.current) return;
    const dates = Object.keys(entries)
      .filter(
        (d) =>
          (!historyDateFrom || d >= historyDateFrom) &&
          (!historyDateTo || d <= historyDateTo),
      )
      .sort();
    // Every reading is its own bar, not just the day's latest, so a nap
    // shows up alongside that night's sleep instead of being collapsed.
    const labels = [];
    const titles = [];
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
          // Dates only under the bars; the tap pop-up keeps the time.
          labels.push(dateLabel);
          titles.push(timeLabel ? `${dateLabel}, ${timeLabel}` : dateLabel);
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
          legend: {
            display: true,
            position: "bottom",
          },
          tooltip: {
            mode: "index",
            intersect: false,
            callbacks: {
              title: (items) => titles[items[0].dataIndex],
              label: (item) =>
                `${item.dataset.label}: ${formatSleepHM(item.parsed.y)}`,
              footer: (items) =>
                `Total: ${formatSleepHM(items.reduce((sum, item) => sum + item.parsed.y, 0))}`,
            },
          },
        },
        scales: {
          y: {
            stacked: true,
            ticks: {
              callback: (v) => `${v}h`,
            },
          },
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
  }, [Chart, activeTab, historyView, entries, historyDateFrom, historyDateTo]);
  useEffect(() => {
    if (!Chart || activeTab !== "history" || historyView !== "charts") return;
    if (!fastingChartRef.current) return;
    const dates = Object.keys(entries)
      .filter(
        (d) =>
          (!historyDateFrom || d >= historyDateFrom) &&
          (!historyDateTo || d <= historyDateTo),
      )
      .sort();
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
        plugins: {
          legend: {
            display: true,
            position: "bottom",
          },
        },
        scales: {
          y: {
            ticks: {
              callback: (v) => `${v}h`,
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
      if (fastingChartInstanceRef.current) {
        fastingChartInstanceRef.current.destroy();
        fastingChartInstanceRef.current = null;
      }
    };
  }, [
    Chart,
    activeTab,
    historyView,
    entries,
    historyDateFrom,
    historyDateTo,
    appSettings.fastingGoalHours,
  ]);
  useEffect(() => {
    if (!Chart || activeTab !== "history" || historyView !== "charts") return;
    if (!planCompletionChartRef.current) return;
    const dates = Object.keys(entries)
      .filter(
        (d) =>
          (!historyDateFrom || d >= historyDateFrom) &&
          (!historyDateTo || d <= historyDateTo),
      )
      .sort();
    const labels = [];
    const dateKeys = [];
    const doneCounts = [];
    const failedCounts = [];
    const pendingCounts = [];
    dates.forEach((d) => {
      const dayData = entries[d] || {};
      const planKeys = [
        ...Object.values(recurringSupps)
          .filter((s) => scheduledOn(s, d))
          .map((s) => `recurring-${s.id}`),
        ...Object.values(recurringGym)
          .filter((g) => scheduledOn(g, d))
          .map((g) => `recurring-gym-${g.id}`),
        ...Object.values(recurringMeals)
          .filter((m) => scheduledOn(m, d))
          .map((m) => `recurring-meal-${m.id}`),
      ];
      if (planKeys.length === 0) return;
      const dismissed = dayData.dueDismissed || [];
      const failed = dayData.failedRecurring || [];
      const doneCount = planKeys.filter((key) =>
        dismissed.includes(key),
      ).length;
      const failedCount = planKeys.filter(
        (key) => !dismissed.includes(key) && failed.includes(key),
      ).length;
      labels.push(
        parseLocalDate(d).toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
        }),
      );
      dateKeys.push(d);
      doneCounts.push(doneCount);
      failedCounts.push(failedCount);
      pendingCounts.push(planKeys.length - doneCount - failedCount);
    });
    if (planCompletionChartInstanceRef.current) {
      planCompletionChartInstanceRef.current.destroy();
      planCompletionChartInstanceRef.current = null;
    }
    if (labels.length === 0) return;
    planCompletionChartInstanceRef.current = new Chart(
      planCompletionChartRef.current,
      {
        type: "bar",
        data: {
          labels,
          datasets: [
            {
              label: "Done",
              data: doneCounts,
              backgroundColor: "#27ae60",
            },
            {
              label: "Skipped",
              data: failedCounts,
              backgroundColor: "#e74c3c",
            },
            {
              label: "Pending",
              data: pendingCounts,
              backgroundColor: "#ccc",
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          onClick: (_evt, elements) => {
            if (elements.length === 0) return;
            const date = dateKeys[elements[0].index];
            if (!date) return;
            setCurrentDate(date);
            setActiveTab("plan");
          },
          onHover: (evt, elements) => {
            evt.native.target.style.cursor = elements.length
              ? "pointer"
              : "default";
          },
          plugins: {
            legend: {
              display: true,
              position: "bottom",
            },
            tooltip: {
              mode: "index",
              intersect: false,
              callbacks: {
                footer: (items) => {
                  const total = items.reduce(
                    (sum, item) => sum + item.parsed.y,
                    0,
                  );
                  const done =
                    items.find((item) => item.dataset.label === "Done")?.parsed
                      .y || 0;
                  const percent =
                    total === 0 ? 0 : Math.round((done / total) * 100);
                  return `Completion: ${percent}%`;
                },
              },
            },
          },
          scales: {
            y: {
              stacked: true,
              beginAtZero: true,
              ticks: {
                stepSize: 1,
              },
            },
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
      },
    );
    return () => {
      if (planCompletionChartInstanceRef.current) {
        planCompletionChartInstanceRef.current.destroy();
        planCompletionChartInstanceRef.current = null;
      }
    };
  }, [
    Chart,
    activeTab,
    historyView,
    entries,
    historyDateFrom,
    historyDateTo,
    recurringSupps,
    recurringGym,
    recurringMeals,
  ]);
  const [editActiveFastTime, setEditActiveFastTime] = useState("");
  const [editActiveFastDate, setEditActiveFastDate] = useState("");
  const [editingCategory, setEditingCategory] = useState(null);
  const [editData, setEditData] = useState({});
  const [editDate, setEditDate] = useState("");
  const [editSourceDate, setEditSourceDate] = useState("");
  const startEdit = (category, entry, sourceDate = dateKey) => {
    setEditingCategory(category);
    setEditingId(entry.id);
    setEditDate(dateKey);
    setEditSourceDate(sourceDate);
    const weightUnit = appSettings.weightUnit || "kg";
    setEditData({
      ...entry,
      ...(category === "fasting"
        ? {
            startDate: localDate(
              Number(entry.startTimestampMs),
              String(entry.timezone),
            ),
            endDate: localDate(
              Number(entry.endTimestampMs),
              String(entry.timezone),
            ),
          }
        : {}),
      // Weight/target are stored in kg but edited in the account's unit.
      ...(category === "weight"
        ? {
            weight: weightInputValue(Number(entry.weight), weightUnit),
            target: entry.target
              ? weightInputValue(Number(entry.target), weightUnit)
              : entry.target,
          }
        : {}),
      // Sleep durations are stored as decimal hours but edited as
      // hours/minutes.
      ...(category === "sleep"
        ? (() => {
            const total = decimalToHoursMinutes(Number(entry.totalHours));
            const deep = decimalToHoursMinutes(Number(entry.deepHours) || 0);
            const rem = decimalToHoursMinutes(Number(entry.remHours) || 0);
            return {
              totalHoursH: String(total.hours),
              totalHoursM: String(total.minutes),
              deepHoursH: entry.deepHours ? String(deep.hours) : "",
              deepHoursM: entry.deepHours ? String(deep.minutes) : "",
              remHoursH: entry.remHours ? String(rem.hours) : "",
              remHoursM: entry.remHours ? String(rem.minutes) : "",
            };
          })()
        : {}),
    });
  };
  const cancelEdit = () => {
    setEditingCategory(null);
    setEditingId(null);
    setEditData({});
  };
  const setEditFastStart = (newDate, newTime) =>
    setEditData((prev) => ({
      ...prev,
      startDate: newDate,
      start: newTime,
      startTimestampMs: instant(
        newDate,
        newTime,
        String(prev.timezone ?? appSettings.timezone),
      ),
    }));
  const setEditFastEnd = (newDate, newTime) =>
    setEditData((prev) => ({
      ...prev,
      endDate: newDate,
      end: newTime,
      endTimestampMs: instant(
        newDate,
        newTime,
        String(prev.timezone ?? appSettings.timezone),
      ),
    }));
  const saveEdit = async (category, { stay = false } = {}) => {
    const targetDate =
      category === "fasting"
        ? localDate(
            Number(editData.endTimestampMs),
            String(editData.timezone ?? appSettings.timezone),
          )
        : editDate;
    if (
      !(await setEntries((prev) => {
        const source = prev[editSourceDate] ?? {};
        const items = source[category] ?? [];
        const entry = items.find((item) => item.id === editingId);
        if (!entry)
          throw new Error(
            "This entry is no longer available. Reload your tracker.",
          );
        const weightUnit = appSettings.weightUnit || "kg";
        const updated = {
          ...entry,
          ...editData,
          ...(category === "weight"
            ? {
                weight: toKg(parseFloat(editData.weight), weightUnit),
                target: editData.target
                  ? toKg(parseFloat(editData.target), weightUnit)
                  : editData.target,
              }
            : {}),
          ...(category === "sleep"
            ? (() => {
                const deepHours = hoursMinutesToDecimal(
                  Number(editData.deepHoursH) || 0,
                  Number(editData.deepHoursM) || 0,
                );
                const remHours = hoursMinutesToDecimal(
                  Number(editData.remHoursH) || 0,
                  Number(editData.remHoursM) || 0,
                );
                return {
                  totalHours: hoursMinutesToDecimal(
                    Number(editData.totalHoursH) || 0,
                    Number(editData.totalHoursM) || 0,
                  ),
                  deepHours: deepHours > 0 ? deepHours : undefined,
                  remHours: remHours > 0 ? remHours : undefined,
                };
              })()
            : {}),
        };
        if (category === "sleep") {
          delete updated.totalHoursH;
          delete updated.totalHoursM;
          delete updated.deepHoursH;
          delete updated.deepHoursM;
          delete updated.remHoursH;
          delete updated.remHoursM;
        }
        if (targetDate === editSourceDate)
          return {
            ...prev,
            [editSourceDate]: {
              ...source,
              [category]: items.map((item) =>
                item.id === editingId ? updated : item,
              ),
            },
          };
        // Dates belong to the day/row, never to the entry's data payload.
        return {
          ...prev,
          [editSourceDate]: {
            ...source,
            [category]: items.filter((item) => item.id !== editingId),
          },
          [targetDate]: {
            ...prev[targetDate],
            [category]: [...(prev[targetDate]?.[category] ?? []), updated],
          },
        };
      }))
    )
      return false;
    cancelEdit();
    if (stay) return true;
    setCurrentDate(targetDate);
    setActiveTab("dashboard");
    return true;
  };
  const isEditing = (category, id) =>
    editingCategory === category && editingId === id;
  const todayData = getTodayEntries();

  // Calculate fasting status
  const getFastingStatus = () => {
    const fast = todayData.fasting
      ?.slice()
      .sort((a, b) => b.endTimestampMs - a.endTimestampMs)[0];
    if (!fast) return null;
    const hours = fastHours(fast.startTimestampMs, fast.endTimestampMs);
    return {
      hours: Math.round(hours * 10) / 10,
      goal: getFastTargetEnd(
        fast.startTimestampMs,
        fast.timezone,
        fast.endTimestampMs,
      ),
      start: fast.start,
      end: fast.end,
      endTimestampMs: fast.endTimestampMs,
    };
  };
  // Where "now" sits between the last fast ending and the next one starting,
  // for the eating-window progress bar.
  const getEatingWindowStatus = () => {
    const status = getFastingStatus();
    if (!status) return null;
    const next = getNextFastPrediction();
    const startMs = status.endTimestampMs;
    const endMs = instant(dateKey, next.time, appSettings.timezone);
    const totalMs = Math.max(1, endMs - startMs);
    const elapsedMs = Math.min(totalMs, Math.max(0, Date.now() - startMs));
    const percent = Math.min(100, Math.max(0, (elapsedMs / totalMs) * 100));
    const elapsedMinutes = Math.floor(elapsedMs / 60000);
    return {
      percent,
      startMs,
      endMs,
      elapsedHoursPart: Math.floor(elapsedMinutes / 60),
      elapsedMinutesPart: elapsedMinutes % 60,
      startTime: status.end,
      endTime: next.time,
      isOverdue: next.isOverdue,
    };
  };
  // Plan actions take `day`, the day the item belongs to: the viewed day,
  // or for an item moved in from another day, that day.
  const isRecurringFailed = (key, day = dateKey) => {
    const failed = (entries[day] || {}).failedRecurring || [];
    return failed.includes(key);
  };
  // Moves a planned item to another time, on its own day or (with `date`)
  // another day, or puts it back to its usual time when `time` is null.
  const moveRecurring = (key, time, date = null, day = dateKey) =>
    setEntries((prev) => ({
      ...prev,
      [day]: withMovedTime(
        prev[day],
        key,
        time,
        date && date !== day ? date : undefined,
      ),
    }));
  const markRecurringFailed = async (key, day = dateKey) => {
    if (
      !(await setEntries((prev) => {
        const prevDay = prev[day] || {};
        return {
          ...prev,
          [day]: {
            ...prevDay,
            failedRecurring: [...(prevDay.failedRecurring || []), key],
          },
        };
      }))
    )
      return false;
    return true;
  };
  const clearRecurringFailed = async (key, day = dateKey) => {
    if (
      !(await setEntries((prev) => {
        const prevDay = prev[day] || {};
        return {
          ...prev,
          [day]: {
            ...prevDay,
            failedRecurring: (prevDay.failedRecurring || []).filter(
              (k) => k !== key,
            ),
          },
        };
      }))
    )
      return false;
    return true;
  };
  // Skips (or, with skipped=false, un-skips) several planned items in one
  // save: [{ key, day }], each on the day it belongs to.
  const setManyFailed = async (items, skipped = true) =>
    Boolean(
      await setEntries((prev) => {
        const next = { ...prev };
        for (const { key, day } of items) {
          const prevDay = next[day] || {};
          const current = prevDay.failedRecurring || [];
          next[day] = {
            ...prevDay,
            failedRecurring: skipped
              ? current.includes(key)
                ? current
                : [...current, key]
              : current.filter((k) => k !== key),
          };
        }
        return next;
      }),
    );
  const isWeightFailed = () => isRecurringFailed(WEIGHT_CHECKLIST_KEY);
  const markWeightFailed = () => markRecurringFailed(WEIGHT_CHECKLIST_KEY);
  const clearWeightFailed = () => clearRecurringFailed(WEIGHT_CHECKLIST_KEY);
  const isRecurringDone = (supp) => {
    const dismissed = todayData.dueDismissed || [];
    return dismissed.includes(`recurring-${supp.id}`);
  };
  const uncheckRecurring = async (supp, day = dateKey) => {
    const key = `recurring-${supp.id}`;
    if (
      !(await setEntries((prev) => {
        const prevDay = prev[day] || {};
        return {
          ...prev,
          [day]: {
            ...prevDay,
            dueDismissed: (prevDay.dueDismissed || []).filter((k) => k !== key),
          },
        };
      }))
    )
      return false;
    return true;
  };
  const confirmRecurringDone = (
    supp,
    time,
    notes,
    logDate = dateKey,
    day = dateKey,
  ) =>
    setEntries((prev) =>
      completeChecklist(prev, day, supp, "supplements", time, notes, logDate),
    );
  const [confirmingSuppId, setConfirmingSuppId] = useState(null);
  const [confirmNotes, setConfirmNotes] = useState("");
  const [confirmTime, setConfirmTime] = useState("");
  const [confirmDate, setConfirmDate] = useState("");
  const [confirmingUncheckSuppId, setConfirmingUncheckSuppId] = useState(null);
  const [confirmingUncheckGymId, setConfirmingUncheckGymId] = useState(null);
  const [editingRecurringId, setEditingRecurringId] = useState(null);
  const [editRecurringData, setEditRecurringData] = useState({});
  const startEditRecurring = (supp) => {
    setEditingRecurringId(supp.id);
    setEditRecurringData({
      ...supp,
    });
  };
  const cancelEditRecurring = () => {
    setEditingRecurringId(null);
    setEditRecurringData({});
  };
  const saveEditRecurring = async () => {
    if (
      !(await setRecurringSupps((prev) => ({
        ...prev,
        [editingRecurringId]: {
          ...prev[editingRecurringId],
          _revision: editRecurringData._revision,
          name: editRecurringData.name,
          time: editRecurringData.time,
          frequency: editRecurringData.frequency || "daily",
          dayOfWeek:
            editRecurringData.frequency === "weekly"
              ? editRecurringData.dayOfWeek
              : undefined,
          createdDate: editRecurringData.createdDate || undefined,
        },
      })))
    )
      return false;
    cancelEditRecurring();
    return true;
  };
  const deleteRecurring = async (id, revision) => {
    if (!(await removeEntity("schedule", id, revision))) return false;
    if (editingRecurringId === id) cancelEditRecurring();
    return true;
  };
  const isRecurringGymDone = (item) => {
    const dismissed = todayData.dueDismissed || [];
    return dismissed.includes(`recurring-gym-${item.id}`);
  };
  const uncheckRecurringGym = async (item, day = dateKey) => {
    const key = `recurring-gym-${item.id}`;
    if (
      !(await setEntries((prev) => {
        const prevDay = prev[day] || {};
        return {
          ...prev,
          [day]: {
            ...prevDay,
            dueDismissed: (prevDay.dueDismissed || []).filter((k) => k !== key),
          },
        };
      }))
    )
      return false;
    return true;
  };
  const confirmRecurringGymDone = (
    item,
    time,
    notes,
    logDate = dateKey,
    day = dateKey,
  ) =>
    setEntries((prev) =>
      completeChecklist(prev, day, item, "gym", time, notes, logDate),
    );
  const [confirmingGymId, setConfirmingGymId] = useState(null);
  const [confirmGymTime, setConfirmGymTime] = useState("");
  const [confirmGymDate, setConfirmGymDate] = useState("");
  const [editingGymRecurringId, setEditingGymRecurringId] = useState(null);
  const [editGymRecurringData, setEditGymRecurringData] = useState({});
  const startEditRecurringGym = (item) => {
    setEditingGymRecurringId(item.id);
    setEditGymRecurringData({
      ...item,
    });
  };
  const cancelEditRecurringGym = () => {
    setEditingGymRecurringId(null);
    setEditGymRecurringData({});
  };
  const saveEditRecurringGym = async () => {
    if (
      !(await setRecurringGym((prev) => ({
        ...prev,
        [editingGymRecurringId]: {
          ...prev[editingGymRecurringId],
          _revision: editGymRecurringData._revision,
          name: editGymRecurringData.name,
          time: editGymRecurringData.time,
          frequency: editGymRecurringData.frequency || "daily",
          dayOfWeek:
            editGymRecurringData.frequency === "weekly"
              ? editGymRecurringData.dayOfWeek
              : undefined,
          createdDate: editGymRecurringData.createdDate || undefined,
        },
      })))
    )
      return false;
    cancelEditRecurringGym();
    return true;
  };
  const deleteRecurringGym = async (id, revision) => {
    if (!(await removeEntity("schedule", id, revision))) return false;
    if (editingGymRecurringId === id) cancelEditRecurringGym();
    return true;
  };
  // Scheduled meals work like recurring pills: confirming one logs a Food
  // entry named after the meal and ticks it off that day's Plan.
  const isRecurringMealDone = (item) =>
    (todayData.dueDismissed || []).includes(`recurring-meal-${item.id}`);
  const uncheckRecurringMeal = (item, day = dateKey) => {
    const key = `recurring-meal-${item.id}`;
    return setEntries((prev) => {
      const prevDay = prev[day] || {};
      return {
        ...prev,
        [day]: {
          ...prevDay,
          dueDismissed: (prevDay.dueDismissed || []).filter((k) => k !== key),
        },
      };
    });
  };
  const confirmRecurringMealDone = (
    item,
    time,
    notes,
    logDate = dateKey,
    day = dateKey,
  ) =>
    setEntries((prev) =>
      completeChecklist(prev, day, item, "food", time, notes, logDate),
    );
  const [confirmingMealId, setConfirmingMealId] = useState(null);
  const [confirmMealTime, setConfirmMealTime] = useState("");
  const [confirmMealDate, setConfirmMealDate] = useState("");
  const [confirmingUncheckMealId, setConfirmingUncheckMealId] = useState(null);
  const [editingMealRecurringId, setEditingMealRecurringId] = useState(null);
  const [editMealRecurringData, setEditMealRecurringData] = useState({});
  const startEditRecurringMeal = (item) => {
    setEditingMealRecurringId(item.id);
    setEditMealRecurringData({ ...item });
  };
  const cancelEditRecurringMeal = () => {
    setEditingMealRecurringId(null);
    setEditMealRecurringData({});
  };
  const saveEditRecurringMeal = async () => {
    if (
      !(await setRecurringMeals((prev) => ({
        ...prev,
        [editingMealRecurringId]: {
          ...prev[editingMealRecurringId],
          _revision: editMealRecurringData._revision,
          name: editMealRecurringData.name,
          time: editMealRecurringData.time,
          frequency: editMealRecurringData.frequency || "daily",
          dayOfWeek:
            editMealRecurringData.frequency === "weekly"
              ? editMealRecurringData.dayOfWeek
              : undefined,
          createdDate: editMealRecurringData.createdDate || undefined,
        },
      })))
    )
      return false;
    cancelEditRecurringMeal();
    return true;
  };
  const deleteRecurringMeal = async (id, revision) => {
    if (!(await removeEntity("schedule", id, revision))) return false;
    if (editingMealRecurringId === id) cancelEditRecurringMeal();
    return true;
  };
  const fastingStatus = getFastingStatus();
  const getDayTimeline = () => {
    const weightUnit = appSettings.weightUnit || "kg";
    const items = [];
    (todayData.supplements || []).forEach((entry) => {
      items.push({
        id: "supp-" + entry.id,
        time: entry.time && entry.time !== "No time set" ? entry.time : null,
        icon: "💊",
        label: entry.name,
        detail: entry.notes || "",
        category: "supplements",
        entry: entry,
        addedBy: entry.addedByEmail || null,
      });
    });
    (todayData.medical || []).forEach((entry) => {
      items.push({
        id: "medical-" + entry.id,
        time: entry.time && entry.time !== "No time set" ? entry.time : null,
        icon: "⛑️",
        label: entry.event,
        detail: entry.notes || "",
        category: "medical",
        entry: entry,
        addedBy: entry.addedByEmail || null,
      });
    });
    (todayData.weight || []).forEach((entry) => {
      items.push({
        id: "weight-" + entry.id,
        time: entry.time && entry.time !== "No time set" ? entry.time : null,
        icon: "🎯",
        label: `Weight: ${formatWeight(Number(entry.weight), weightUnit)}`,
        detail: "",
        category: "weight",
        entry: entry,
        addedBy: entry.addedByEmail || null,
      });
    });
    (todayData.vitals || []).forEach((entry) => {
      items.push({
        id: "vitals-" + entry.id,
        time: entry.time && entry.time !== "No time set" ? entry.time : null,
        icon: "🩺",
        label: `BP: ${entry.systolic}/${entry.diastolic}${entry.pulse ? ` · Pulse ${entry.pulse}` : ""}`,
        detail: entry.notes || "",
        category: "vitals",
        entry: entry,
        addedBy: entry.addedByEmail || null,
      });
    });
    (todayData.sleep || []).forEach((entry) => {
      items.push({
        id: "sleep-" + entry.id,
        time: entry.time && entry.time !== "No time set" ? entry.time : null,
        icon: "😴",
        label: `Sleep: ${round1(Number(entry.totalHours))}h${entry.deepHours ? ` · Deep ${round1(Number(entry.deepHours))}h` : ""}${entry.remHours ? ` · REM ${round1(Number(entry.remHours))}h` : ""}`,
        detail: entry.notes || "",
        category: "sleep",
        entry: entry,
        addedBy: entry.addedByEmail || null,
      });
    });
    (todayData.symptoms || []).forEach((entry) => {
      items.push({
        id: "symp-" + entry.id,
        time: entry.time && entry.time !== "No time set" ? entry.time : null,
        icon: "🤒",
        label: `${entry.symptom} — Level ${entry.level}/5`,
        detail: entry.notes || "",
        category: "symptoms",
        entry: entry,
        addedBy: entry.addedByEmail || null,
      });
    });
    (todayData.food || []).forEach((entry) => {
      items.push({
        id: "food-" + entry.id,
        time: entry.time && entry.time !== "No time set" ? entry.time : null,
        until: entry.until || null,
        icon: "🍎",
        label: entry.note,
        detail: entry.notes || "",
        category: "food",
        entry: entry,
        addedBy: entry.addedByEmail || null,
      });
    });
    (todayData.journal || []).forEach((entry) => {
      items.push({
        id: "journal-" + entry.id,
        time: entry.time && entry.time !== "No time set" ? entry.time : null,
        until: entry.until || null,
        icon: "📔",
        label: entry.text,
        detail: "",
        category: "journal",
        entry: entry,
        addedBy: entry.addedByEmail || null,
      });
    });
    (todayData.gym || []).forEach((entry) => {
      items.push({
        id: "gym-" + entry.id,
        time: entry.time && entry.time !== "No time set" ? entry.time : null,
        icon: "🤸",
        label: entry.activity,
        detail: entry.notes || "",
        category: "gym",
        entry: entry,
        addedBy: entry.addedByEmail || null,
      });
    });
    // Auto-logged when the account's timezone changes (e.g. while
    // traveling). Editable/deletable like any other entry, e.g. to remove
    // a duplicate.
    (todayData.timezone || []).forEach((entry) => {
      items.push({
        id: "tz-" + entry.id,
        time: entry.time || null,
        icon: "🌐",
        label: "Timezone changed",
        detail: `${entry.from} → ${entry.to}`,
        category: "timezone",
        entry: entry,
        milestone: true,
      });
    });
    (todayData.fasting || []).forEach((entry) => {
      let crossesMidnight = false;
      let durationLabel = "";
      if (entry.start && entry.end) {
        crossesMidnight =
          localDate(entry.startTimestampMs, entry.timezone) !==
          localDate(entry.endTimestampMs, entry.timezone);
        const diffH = fastHours(entry.startTimestampMs, entry.endTimestampMs);
        durationLabel = ` · ${diffH.toFixed(1)}h total`;
      }
      if (crossesMidnight) {
        // Started the previous day — only "Fast ended" belongs on this day's timeline.
        // The start info is folded into this entry's detail, and also shown as a
        // read-only preview on the previous day (see the "peek at tomorrow" block below).
        items.push({
          id: "fast-end-" + entry.id,
          time: entry.end || null,
          icon: "⏳",
          label: "✅ Fast ended",
          detail: entry.start
            ? `Started ${formatTime12h(entry.start)}${durationLabel}`
            : "",
          category: "fasting",
          entry: entry,
        });
      } else {
        // Same-day fast — both started and ended genuinely happened today, so show both, editable.
        // No green highlight here — that's reserved for a fast that's currently active.
        const target = entry.start
          ? getFastTargetEnd(entry.startTimestampMs, entry.timezone)
          : null;
        items.push({
          id: "fast-start-" + entry.id,
          time: entry.start || null,
          icon: "⏳",
          label: "✅ Fast started",
          detail: target
            ? `until ${formatTime12h(target.time)} ${target.dayLabel}`
            : "",
          category: "fasting",
          entry: entry,
        });
        items.push({
          id: "fast-end-" + entry.id,
          time: entry.end || null,
          icon: "⏳",
          label: "✅ Fast ended",
          detail: durationLabel ? durationLabel.replace(" · ", "") : "",
          category: "fasting",
          entry: entry,
        });
      }
    });

    // A completed fast may have begun several days before its end date.
    Object.entries(entries).forEach(([endDate, day]) => {
      if (endDate === dateKey) return;
      (day.fasting || []).forEach((entry) => {
        if (localDate(entry.startTimestampMs, entry.timezone) !== dateKey)
          return;
        items.push({
          id: "fast-start-preview-" + entry.id,
          time: entry.start,
          icon: "⏳",
          label: "✅ Fast started",
          detail: `Ended ${endDate} · ${fastHours(entry.startTimestampMs, entry.endTimestampMs).toFixed(1)}h total`,
          category: "fasting",
          entry: entry,
          sourceDate: endDate,
        });
      });
    });

    // Show "Fast started" for a fast that's currently in progress (not yet stopped) —
    // always shown on the day it actually began.
    if (activeFast && activeFast.startDateKey === dateKey) {
      const target = activeFast.startTime
        ? getFastTargetEnd(activeFast.startTimestampMs, activeFast.timezone)
        : null;
      items.push({
        id: "fast-active-start",
        time: activeFast.startTime || null,
        icon: "⏳",
        label: "✅ Fast started",
        detail: target
          ? `until ${formatTime12h(target.time)} ${target.dayLabel}`
          : "",
        category: null,
        entry: null,
        milestone: true,
      });
    }

    // Sort by time (entries without a time go to the end)
    items.sort((a, b) => {
      if (!a.time && !b.time) return 0;
      if (!a.time) return 1;
      if (!b.time) return -1;
      return a.time.localeCompare(b.time);
    });
    return items;
  };
  const dayTimeline = getDayTimeline();
  return {
    setEntries,
    setRecurringSupps,
    setRecurringGym,
    setRecurringMeals,
    setAppSettings,
    setActiveFast,
    startFastRemote,
    stopFastRemote,
    refresh,
    entries,
    recurringSupps,
    recurringGym,
    recurringMeals,
    appSettings,
    activeFast,
    nowTick,
    setNowTick,
    currentDate,
    setCurrentDate,
    activeTab,
    setActiveTab,
    viewing,
    setViewing,
    formData,
    setFormData,
    dateKey,
    parseLocalDate,
    formatDateLocal,
    getCurrentTimeHHMM,
    getTodayDateKey,
    isViewingToday,
    startFast,
    stopFast,
    saveActiveFastStartTime,
    getElapsedFastLabel,
    getElapsedFastHoursLabel,
    getNextFastPrediction,
    getFastTargetEnd,
    formatTime12h,
    dayNames,
    selectedDayOfWeek,
    isSuppScheduledToday,
    getTodayEntries,
    getMostRecentWeight,
    getMealNoteLines,
    buildDayItemsForHistory,
    getSymptomFoodContext,
    addEntry,
    deleteEntry,
    editingId,
    setEditingId,
    timelineEditingKey,
    setTimelineEditingKey,
    addEntryType,
    setAddEntryType,
    editingActiveFastStart,
    setEditingActiveFastStart,
    showWeightEntryForm,
    setShowWeightEntryForm,
    showAddRecurringSupp,
    setShowAddRecurringSupp,
    showAddRecurringGym,
    setShowAddRecurringGym,
    showAddRecurringMeal,
    setShowAddRecurringMeal,
    historyTypeFilters,
    setHistoryTypeFilters,
    historyDateFrom,
    setHistoryDateFrom,
    historyDateTo,
    setHistoryDateTo,
    historyView,
    setHistoryView,
    correlationWindowHours,
    setCorrelationWindowHours,
    minSeverityFilter,
    setMinSeverityFilter,
    weightChartRef,
    weighInView,
    setWeighInView,
    weightChartInstanceRef,
    bpChartRef,
    bpChartInstanceRef,
    sleepChartRef,
    sleepChartInstanceRef,
    fastingChartRef,
    fastingChartInstanceRef,
    planCompletionChartRef,
    planCompletionChartInstanceRef,
    editActiveFastTime,
    setEditActiveFastTime,
    editActiveFastDate,
    setEditActiveFastDate,
    setActiveFastDraft,
    editingCategory,
    setEditingCategory,
    editData,
    setEditData,
    startEdit,
    cancelEdit,
    setEditFastStart,
    setEditFastEnd,
    saveEdit,
    editDate,
    setEditDate,
    isEditing,
    todayData,
    getFastingStatus,
    getEatingWindowStatus,
    isRecurringFailed,
    markRecurringFailed,
    setManyFailed,
    moveRecurring,
    clearRecurringFailed,
    isWeightFailed,
    markWeightFailed,
    clearWeightFailed,
    isRecurringDone,
    uncheckRecurring,
    confirmRecurringDone,
    confirmingSuppId,
    setConfirmingSuppId,
    confirmNotes,
    setConfirmNotes,
    confirmTime,
    setConfirmTime,
    confirmDate,
    setConfirmDate,
    confirmingUncheckSuppId,
    setConfirmingUncheckSuppId,
    confirmingUncheckGymId,
    setConfirmingUncheckGymId,
    editingRecurringId,
    setEditingRecurringId,
    editRecurringData,
    setEditRecurringData,
    startEditRecurring,
    cancelEditRecurring,
    saveEditRecurring,
    deleteRecurring,
    isRecurringGymDone,
    uncheckRecurringGym,
    confirmRecurringGymDone,
    confirmingGymId,
    setConfirmingGymId,
    confirmGymTime,
    setConfirmGymTime,
    confirmGymDate,
    setConfirmGymDate,
    editingGymRecurringId,
    setEditingGymRecurringId,
    editGymRecurringData,
    setEditGymRecurringData,
    startEditRecurringGym,
    cancelEditRecurringGym,
    saveEditRecurringGym,
    deleteRecurringGym,
    isRecurringMealDone,
    uncheckRecurringMeal,
    confirmRecurringMealDone,
    confirmingMealId,
    setConfirmingMealId,
    confirmMealTime,
    setConfirmMealTime,
    confirmMealDate,
    setConfirmMealDate,
    confirmingUncheckMealId,
    setConfirmingUncheckMealId,
    editingMealRecurringId,
    setEditingMealRecurringId,
    editMealRecurringData,
    setEditMealRecurringData,
    startEditRecurringMeal,
    cancelEditRecurringMeal,
    saveEditRecurringMeal,
    deleteRecurringMeal,
    fastingStatus,
    getDayTimeline,
    dayTimeline,
    styles,
  };
};
