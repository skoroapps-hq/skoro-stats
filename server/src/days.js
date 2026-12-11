// The days the dashboard counts by: UTC, or Pacific Time (App Store Connect's days).
// Everything is stored by UTC day. A Pacific day starts at 07:00 or 08:00 UTC, so a UTC day
// covers the end of the Pacific day before and the start of the Pacific day of the same date.

const HOUR = 3_600_000, DAY = 24 * HOUR;

export const ZONES = ["utc", "pt"];

/// sessions.pacific, which Pacific days a session's row (one UTC day) was seen on.
export const DAY_BEFORE = 1, SAME_DAY = 2, FIRST_RUN_DAY_BEFORE = 4;

const pacificParts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" });

export const utcDay = (ms) => new Date(ms).toISOString().slice(0, 10);
export function pacificDay(ms) {
  const part = Object.fromEntries(pacificParts.formatToParts(ms).map(({ type, value }) => [type, value]));
  return `${part.year}-${part.month}-${part.day}`;
}
export const dayOf = (ms, zone) => (zone === "pt" ? pacificDay(ms) : utcDay(ms));

/// The day `days` before `day`.
export const shift = (day, days) => utcDay(Date.parse(day + "T00:00:00Z") - days * DAY);

/// When a Pacific day starts, ms since 1970: 07:00 UTC in daylight time, else 08:00.
export function pacificMidnight(day) {
  const daylight = Date.parse(day + "T07:00:00Z");
  return pacificDay(daylight) === day ? daylight : daylight + HOUR;
}

/// SQL and arguments for the events from day `from` up to, not including, `until` (null: up to
/// now). Always a range of `day`, which the index has; Pacific days then cut it by `ts`.
export function eventPeriod(from, until, zone) {
  if (zone !== "pt") return until ? { sql: "day >= ? AND day < ?", args: [from, until] } : { sql: "day >= ?", args: [from] };
  const start = pacificMidnight(from);
  return until ? { sql: "day >= ? AND day <= ? AND ts >= ? AND ts < ?", args: [from, until, start, pacificMidnight(until)] }
               : { sql: "day >= ? AND ts >= ?", args: [from, start] };
}

/// sessions.pacific for a batch received at `now`.
export function pacificFlags(now, firstRun) {
  if (pacificDay(now) === utcDay(now)) return SAME_DAY;
  return DAY_BEFORE | (firstRun ? FIRST_RUN_DAY_BEFORE : 0);
}

/// Session rows by Pacific day: one for each Pacific day the row was seen on.
export const byPacificDay = (rows) => rows.flatMap((row) => {
  const firstBefore = row.pacific & FIRST_RUN_DAY_BEFORE;
  return [
    ...(row.pacific & DAY_BEFORE ? [{ ...row, day: shift(row.day, 1), firstRun: firstBefore ? row.firstRun : 0 }] : []),
    ...(row.pacific & SAME_DAY ? [{ ...row, firstRun: firstBefore ? 0 : row.firstRun }] : []),
  ];
});
