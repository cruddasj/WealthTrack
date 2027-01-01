const monthlyFrom = (freq, amount) =>
  ({
    none: 0,
    monthly: amount,
    quarterly: amount / 3,
    yearly: amount / 12,
  })[freq] || 0;
const DEFAULT_DEPOSIT_DAY = 31;
const clampDepositDay = (value, fallback = DEFAULT_DEPOSIT_DAY) => {
  const raw = Number.parseInt(value, 10);
  if (!Number.isFinite(raw)) return fallback;
  if (raw < 1) return 1;
  if (raw > 31) return 31;
  return raw;
};
const daysInMonth = (year, monthIndex) => {
  const m = monthIndex + 1;
  if (m === 2)
    return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28;
  return m === 4 || m === 6 || m === 9 || m === 11 ? 30 : 31;
};
const buildDepositDate = (year, monthIndex, depositDay) => {
  const day = clampDepositDay(depositDay);
  const limit = daysInMonth(year, monthIndex);
  const clampedDay = Math.min(day, limit);
  const date = new Date(year, monthIndex, clampedDay);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
};
const addMonthsForDeposit = (timestamp, monthsToAdd, depositDay) => {
  const date = new Date(timestamp);
  date.setHours(0, 0, 0, 0);
  const targetMonth = date.getMonth() + monthsToAdd;
  const year = date.getFullYear() + Math.floor(targetMonth / 12);
  const monthIndex = ((targetMonth % 12) + 12) % 12;
  return buildDepositDate(year, monthIndex, depositDay);
};
// The guarantee includes the day before the full term's anniversary.
function scheduledGuaranteeEnd(start: string, frequency: string, count: string): string {
  const step = DEPOSIT_MONTH_STEPS[frequency];
  const limit = normalizeDepositLimit(count);
  if (!step || !limit || !start) return "";
  const first = parseDateInput(start);
  const anniversary = new Date(addMonthsForDeposit(first, step * limit, new Date(first).getDate()));
  if (!Number.isFinite(+anniversary) || anniversary.getFullYear() > 9999) return "";
  anniversary.setDate(anniversary.getDate() - 1);
  return formatDateForInput(anniversary);
}

const completedDepositPeriods = (start, monthsPerPeriod, referenceTime) => {
  // Anchor quarterly and yearly payments to the start month. Reopening
  // the app in a different month must not reset the schedule.
  const first = new Date(start);
  const ref = new Date(referenceTime);
  const offset = (ref.getFullYear() - first.getFullYear()) * 12
    + ref.getMonth() - first.getMonth();
  return Math.max(0, Math.floor(offset / monthsPerPeriod));
};


const remainingDeposits = (asset, now = Date.now()) => {
  const limit = normalizeDepositLimit(asset.depositLimit);
  const step = DEPOSIT_MONTH_STEPS[asset.frequency];
  if (!limit || !step) return Infinity;
  return Math.max(0, limit - completedDepositPeriods(getStartDate(asset), step, now));
};

const cashCutoff = asset => {
  if (!movesToCash(asset)) return Infinity;
  if (asset.guarantee) return guaranteeEnd(asset) - 1;
  const limit = normalizeDepositLimit(asset.depositLimit);
  const step = DEPOSIT_MONTH_STEPS[asset.frequency];
  const date = addMonthsForDeposit(getStartDate(asset), limit * step - 1, DEFAULT_DEPOSIT_DAY);
  return Number.isFinite(date) ? date : Infinity;
};

const firstDepositOnOrAfter = (start, monthsPerPeriod, depositDay, referenceTime = start) => {
  if (!(monthsPerPeriod > 0)) return null;
  const period = completedDepositPeriods(start, monthsPerPeriod, referenceTime) + 1;
  const nextDeposit = addMonthsForDeposit(start, period * monthsPerPeriod - 1, depositDay);
  // Chart points are month openings, so this month's closing payment is
  // still due even when the projection is run on the final calendar day.
  return nextDeposit;
};

const createDepositIterator = (asset, referenceTime = Date.now()) => {
  if (!asset) return null;
  const monthsPerPeriod = DEPOSIT_MONTH_STEPS[asset.frequency] || 0;
  if (!(monthsPerPeriod > 0)) return null;
  const amountRaw = Number.parseFloat(asset.originalDeposit);
  if (!(amountRaw > 0)) return null;
  const depositDay = DEFAULT_DEPOSIT_DAY;
  const start = getStartDate(asset);
  let remaining = remainingDeposits(asset, referenceTime);
  if (!remaining) return null;
  let nextDeposit = firstDepositOnOrAfter(start, monthsPerPeriod, depositDay, referenceTime);
  if (!Number.isFinite(nextDeposit)) return null;
  const consumeBefore = (limit) => {
    if (!Number.isFinite(limit) || nextDeposit == null) return 0;
    let total = 0;
    let iterations = 0;
    const safetyLimit = 1000;
    while (
      nextDeposit != null &&
      nextDeposit < limit &&
      iterations < safetyLimit
    ) {
      total += amountRaw;
      remaining -= 1;
      if (remaining === 0) {
        nextDeposit = null;
        break;
      }
      const candidate = addMonthsForDeposit(
        nextDeposit,
        monthsPerPeriod,
        depositDay,
      );
      if (!Number.isFinite(candidate) || candidate <= nextDeposit) {
        nextDeposit = null;
        break;
      }
      nextDeposit = candidate;
      iterations += 1;
    }
    return total;
  };
  return {
    consumeBefore,
    peekNext: () => nextDeposit,
  };
};

const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

const toTimestamp = (value) => {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (!value) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return parseDateInput(value);
  const parsed = new Date(value);
  const time = parsed.getTime();
  return Number.isFinite(time) ? time : null;
};

const parseDateInput = (value, fallback?) => {
  const defaultTime = Number.isFinite(fallback) ? fallback : startOfToday();
  if (!value) return defaultTime;

  // Treat ISO "YYYY-MM-DD" values as local dates instead of UTC to avoid the
  // browser shifting Sunday selections (and other days) to the previous day in
  // negative timezones.
  const isoMatch = /^\d{4}-\d{2}-\d{2}$/.test(value);
  if (isoMatch) {
    const [year, month, day] = value
      .split("-")
      .map((part) => parseInt(part, 10));
    if (
      Number.isInteger(year) &&
      Number.isInteger(month) &&
      Number.isInteger(day)
    ) {
      const localDate = new Date(year, month - 1, day);
      if (Number.isFinite(localDate.getTime())) {
        localDate.setHours(0, 0, 0, 0);
        return localDate.getTime();
      }
    }
  }

  const parsed = new Date(value);
  const time = parsed.getTime();
  if (!Number.isFinite(time)) return defaultTime;
  parsed.setHours(0, 0, 0, 0);
  return parsed.getTime();
};

const toDateInputValue = (timestamp) => {
  const time = toTimestamp(timestamp);
  if (time == null) return "";
  const date = new Date(time);
  if (!Number.isFinite(date.getTime())) return "";
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

function calendarTime(value) {
  const time = toTimestamp(value);
  if (time == null || time % 86400000 !== 0) return time;
  // Older date inputs were saved as midnight UTC, even during British summer time.
  return parseDateInput(new Date(time).toISOString().slice(0, 10));
}

const getStartDate = (item) => {
  if (!item) return startOfToday();
  const start = toTimestamp(item.startDate);
  if (start != null) return start;
  const added = toTimestamp(item.dateAdded);
  if (added != null) return added;
  return startOfToday();
};

// Seed a simple demo profile (creates/uses a profile named "Demo")

// Only ongoing accounts can receive proceeds. This rules out chains and cycles,
// and prevents a second maturity from swallowing redirected contributions.
function maturityTarget(source: Asset, key: string | undefined, holdings: Asset[]) {
  if (!key || key === "stop" || !source.guarantee?.until) return undefined;
  return holdings.find(asset => asset !== source && asset.assetKey === key &&
    !asset.guarantee?.until && cashCutoff(asset) === Infinity && getStartDate(asset) <= Date.now());
}

function maturityDeposits(asset: Asset, times: number[], now: number, redirect: boolean) {
  const end = guaranteeEnd(asset);
  const stop = asset.guarantee?.depositTo === "stop" || redirect;
  if (!stop || !Number.isFinite(end)) {
    return { own: scheduledAmounts(asset, asset.originalDeposit, times, now), outgoing: null };
  }
  const own = scheduledAmounts(asset, asset.originalDeposit, times.map(time => Math.min(time, end)), now);
  if (!redirect) return { own, outgoing: null };
  // Keep the original cadence, even when the saver has used its final deposit.
  // Consume the part before expiry separately so it is never paid twice.
  const iterator = createDepositIterator({ ...asset, depositLimit: null }, now);
  iterator?.consumeBefore(end);
  return { own, outgoing: times.map(time => iterator?.consumeBefore(time) || 0) };
}
