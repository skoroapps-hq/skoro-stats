-- Pacific days for the dashboard's UTC / PT picker. `day` stays the UTC day; `pacific` says which
-- Pacific days the session was seen on during it (bits, see src/days.js):
--   1  the Pacific day before   2  the Pacific day of the same date   4  first_run came on the day before
-- The default is right for a session seen after Pacific midnight, so only the others are written below.
ALTER TABLE sessions ADD COLUMN pacific INTEGER NOT NULL DEFAULT 2;

-- Sessions already counted, from their events' times. One pass over the events, and a write only
-- for the sessions seen before Pacific midnight (07:00 UTC in daylight time, else 08:00).
UPDATE sessions SET pacific = seen.pacific
FROM (
  SELECT app, day, session, version, os, device, country, pro,
         MAX(early) + 2 * MAX(NOT early) + 4 * MAX(early AND name = 'first_run') AS pacific
  FROM (
    SELECT *, (ts % 86400000) < 3600000 * (CASE
      WHEN (day > '2025-03-09' AND day <= '2025-11-02')
        OR (day > '2026-03-08' AND day <= '2026-11-01')
        OR (day > '2027-03-14' AND day <= '2027-11-07') THEN 7 ELSE 8 END) AS early
    FROM events
  )
  GROUP BY app, day, session, version, os, device, country, pro
  HAVING MAX(early)
) AS seen
WHERE sessions.app = seen.app AND sessions.day = seen.day AND sessions.session = seen.session
  AND sessions.version = seen.version AND sessions.os = seen.os AND sessions.device = seen.device
  AND sessions.country = seen.country AND sessions.pro = seen.pro;
