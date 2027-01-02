import { scheduledOn } from "../../shared/model";
import { checklistMark, onDay } from "../../shared/checklist";

// Turning readings read from a screenshot into a review list for someone's
// shared Timeline: which day each goes on, whether it's already logged, and
// which planned pill or activity it ticks off.

const minutes = (time) => {
  const match = /^(\d{2}):(\d{2})$/.exec(time || "");
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
};
const normalize = (text) =>
  String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Whether a planned item's name and a logged name refer to the same thing. */
export function namesMatch(planned, logged) {
  const a = normalize(planned);
  const b = normalize(logged);
  if (!a || !b) return false;
  if (a === b) return true;
  // "Levadopa DAY #3" vs "levadopa": one name's words start the other's.
  const shorter = a.length <= b.length ? a : b;
  const longer = a.length <= b.length ? b : a;
  return shorter.length >= 3 && longer.startsWith(shorter);
}

const PLAN_TYPES = {
  supplements: {
    schedules: "recurringSupps",
    prefix: "recurring-",
    field: "name",
  },
  gym: {
    schedules: "recurringGym",
    prefix: "recurring-gym-",
    field: "activity",
  },
};

/**
 * Planned items on that day that this reading could tick off, nearest to the
 * reading's time first. Items already done or skipped that day are left out.
 */
export function planOptions(state, category, data, date) {
  const type = PLAN_TYPES[category];
  if (!type) return [];
  const day = state.entries[date] || {};
  const done = new Set([
    ...(day.dueDismissed || []),
    ...(day.failedRecurring || []),
  ]);
  const at = minutes(data.time);
  return Object.values(state[type.schedules] || {})
    .filter(
      (item) =>
        scheduledOn(item, date) &&
        !done.has(`${type.prefix}${item.id}`) &&
        namesMatch(item.name, data[type.field]),
    )
    .map((item) => onDay(item, `${type.prefix}${item.id}`, day, date))
    .map((item) => ({
      key: `${type.prefix}${item.id}`,
      name: item.name,
      time: item.time || "",
      distance:
        at === null || minutes(item.time) === null
          ? Number.MAX_SAFE_INTEGER
          : Math.abs(minutes(item.time) - at),
    }))
    .sort((a, b) => a.distance - b.distance || a.time.localeCompare(b.time));
}

const MAIN_TEXT = {
  symptoms: "symptom",
  food: "note",
  supplements: "name",
  gym: "activity",
  medical: "event",
  journal: "text",
};

/** Whether the same reading is already logged on that day. */
export function isAlreadyLogged(state, category, data, date) {
  const existing = (state.entries[date] || {})[category] || [];
  return existing.some((entry) => {
    switch (category) {
      case "vitals":
        return (
          Number(entry.systolic) === data.systolic &&
          Number(entry.diastolic) === data.diastolic
        );
      case "sleep":
        return Math.abs(Number(entry.totalHours) - data.totalHours) < 0.05;
      case "weight":
        return Math.abs(Number(entry.weight) - data.weight) < 0.05;
      default: {
        const field = MAIN_TEXT[category];
        return (
          field !== undefined &&
          normalize(entry[field]) === normalize(data[field]) &&
          (!entry.time || !data.time || entry.time === data.time)
        );
      }
    }
  });
}

// A planned item is ticked off once a day, so each one goes to one reading.
const planSlot = (date, key) => `${date}|${key}`;
const firstFree = (options, date, taken) =>
  options.find((option) => !taken.has(planSlot(date, option.key)))?.key ?? null;

/**
 * The plan items (by day) that ticked readings other than `id` already tick
 * off, so no two readings tick off the same one.
 */
export function takenPlanSlots(items, id) {
  return new Set(
    items
      .filter((item) => item.id !== id && item.checked && item.planKey)
      .map((item) => planSlot(item.date, item.planKey)),
  );
}

/**
 * Which reading ticks off each plan item: the first ticked one that names it
 * (the same one addOperations saves the tick for). Keyed by day and item.
 */
export function planOwners(items) {
  const owners = new Map();
  for (const item of items)
    if (item.checked && item.planKey) {
      const slot = planSlot(item.date, item.planKey);
      if (!owners.has(slot)) owners.set(slot, item.id);
    }
  return owners;
}
export const planSlotOf = (item, key = item.planKey) =>
  planSlot(item.date, key);

/**
 * The review list for a screenshot's readings. Each item starts ticked unless
 * it's already logged, and ticks off the nearest matching planned item that
 * an earlier reading doesn't already tick off.
 */
export function reviewItems(readings, state, viewedDate) {
  const taken = new Set();
  return readings.map((reading, index) => {
    const date = reading.date || viewedDate;
    const data = { ...reading.data };
    const duplicate = isAlreadyLogged(state, reading.category, data, date);
    const options = planOptions(state, reading.category, data, date);
    // One already logged starts unticked, so it claims nothing from the rest.
    const planKey = firstFree(options, date, taken);
    if (planKey && !duplicate) taken.add(planSlot(date, planKey));
    return {
      id: `reading-${index}`,
      category: reading.category,
      date,
      data,
      dateFromScreenshot: Boolean(reading.date),
      timeFrom: reading.timeFrom,
      duplicate,
      checked: !duplicate,
      planKey,
    };
  });
}

/**
 * Re-checks an item after its date or values were edited; `taken` is what
 * the other readings tick off (takenPlanSlots).
 */
export function refreshItem(item, state, taken = new Set()) {
  const options = planOptions(state, item.category, item.data, item.date);
  const keep =
    options.some((option) => option.key === item.planKey) &&
    !taken.has(planSlot(item.date, item.planKey));
  return {
    ...item,
    duplicate: isAlreadyLogged(state, item.category, item.data, item.date),
    planKey: keep ? item.planKey : firstFree(options, item.date, taken),
  };
}

/**
 * The commit operations that add the ticked items. `rows` should be read just
 * before saving: a plan item ticked off meanwhile (on another phone, say) is
 * then updated rather than added twice, and one already done is left alone.
 */
export function addOperations(
  items,
  newId = () => crypto.randomUUID(),
  rows = [],
) {
  const operations = [];
  const marked = new Set();
  for (const item of items) {
    if (!item.checked) continue;
    operations.push({
      action: "put",
      row: {
        id: newId(),
        kind: "entry",
        date: item.date,
        category: item.category,
        revision: 0,
        data: item.data,
      },
    });
    if (!item.planKey) continue;
    const slot = planSlot(item.date, item.planKey);
    if (marked.has(slot)) continue;
    marked.add(slot);
    const old = rows.find(
      (row) =>
        row.kind === "checklist" &&
        row.date === item.date &&
        row.data?.key === item.planKey,
    );
    if (old?.data?.done) continue;
    operations.push(
      checklistMark(
        rows,
        item.date,
        item.planKey,
        { done: true, failed: false },
        newId,
      ),
    );
  }
  return operations;
}

/** How many screenshots can be read together (the server allows the same). */
export const MAX_SCREENSHOTS = 5;
/** Base64 text the screenshots may add up to in one request. */
export const MAX_IMAGE_TEXT = 3_300_000;

/**
 * Shrinks a picked or pasted image to at most `maxSide` px on its longest
 * side and re-encodes it as JPEG, so it stays well under the request size
 * limit. Several screenshots together may need a smaller size.
 */
export async function shrinkImage(
  file,
  { maxSide = 1600, quality = 0.85 } = {},
) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  const blob = await new Promise((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", quality),
  );
  if (!blob) throw new Error("Couldn't prepare that image");
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
  return {
    image: dataUrl.slice(dataUrl.indexOf(",") + 1),
    mediaType: "image/jpeg",
    preview: dataUrl,
  };
}
