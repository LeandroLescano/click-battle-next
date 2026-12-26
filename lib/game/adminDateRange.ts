export type RoomPeriod = {start: string; end: string};
const pad = (value: number) => String(value).padStart(2, "0");

export const formatDateInput = (date: Date) =>
  [
    String(date.getFullYear()).padStart(4, "0"),
    pad(date.getMonth() + 1),
    pad(date.getDate())
  ].join("-");

export const formatRoomDate = (date: Date) => ({
  day: [pad(date.getDate()), pad(date.getMonth() + 1), date.getFullYear()].join(
    "/"
  ),
  time: [pad(date.getHours()), pad(date.getMinutes())].join(":")
});

const isValid = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000"))
    return false;
  return formatDateInput(new Date(value + "T12:00:00")) === value;
};

const offset = (day: string, change: number) => {
  const date = new Date(day + "T12:00:00");
  date.setDate(date.getDate() + change);
  return formatDateInput(date);
};

export const recentPeriod = (days: number, now = new Date()): RoomPeriod => {
  const end = formatDateInput(now);
  return {start: offset(end, 1 - days), end};
};

// Date-only arithmetic must count calendar dates across daylight saving changes.
const daysApart = ({start, end}: RoomPeriod) =>
  (Date.parse(end + "T00:00:00Z") - Date.parse(start + "T00:00:00Z")) /
  86400000;

export const previousPeriod = (range: RoomPeriod | null) => {
  if (!range) return null;
  const start = offset(range.start, -daysApart(range) - 1);
  return isValid(start) ? {start, end: offset(range.start, -1)} : null;
};

export function resolveRoomPeriod(
  start: string | null,
  end: string | null,
  all: boolean,
  now = new Date()
) {
  const recent = recentPeriod(7, now);
  if (all && start === null && end === null)
    return {period: null, invalid: false};
  if (
    (start !== null && !isValid(start)) ||
    (end !== null && !isValid(end)) ||
    (start && end && end < start)
  )
    return {period: recent, invalid: true};
  // An isolated bound from an old bookmark must not invert the default week.
  return {
    period: {
      start: start ?? (end && end < recent.start ? end : recent.start),
      end: end ?? (start && start > recent.end ? start : recent.end)
    },
    invalid: false
  };
}

export function getRoomStatsDateRange(
  startDate?: string | null,
  endDate?: string | null
) {
  if (
    (startDate != null && !isValid(startDate)) ||
    (endDate != null && !isValid(endDate)) ||
    (startDate && endDate && startDate > endDate)
  )
    throw new RangeError("Invalid room date range");
  return {
    end: endDate ? new Date(endDate + "T23:59:59.999") : undefined,
    start: startDate ? new Date(startDate + "T00:00:00.000") : undefined
  };
}

// Dense charts include zero days. Avoid allocating years of empty rows for full history.
export function periodDates(period: RoomPeriod | null) {
  if (!period) return [];
  const length = daysApart(period) + 1;
  return length > 0 && length <= 366
    ? Array.from({length}, (_, i) => offset(period.start, i))
    : [];
}
