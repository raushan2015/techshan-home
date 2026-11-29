/**
 * Compact sunrise/sunset and moon-phase math — no dependencies.
 *
 * Sunrise/sunset follow the classic Almanac for Computers algorithm
 * (used by the US Naval Observatory): good to a few minutes anywhere
 * on Earth. Moon phase uses the mean synodic month from the known
 * new moon of 2000-01-06 18:14 UTC; illumination is the standard
 * `(1 - cos(phase angle)) / 2` approximation.
 */

const ZENITH_DEG = 90.833; // official sunrise/sunset zenith (refraction + disc)
const SYNODIC_DAYS = 29.53058867;
const NEW_MOON_EPOCH_MS = Date.UTC(2000, 0, 6, 18, 14);

const PHASE_NAMES = [
  'New Moon',
  'Waxing Crescent',
  'First Quarter',
  'Waxing Gibbous',
  'Full Moon',
  'Waning Gibbous',
  'Last Quarter',
  'Waning Crescent',
] as const;

export type MoonPhase = {
  ageDays: number;
  /** 0 at new moon, 1 at full moon. */
  illumination: number;
  name: (typeof PHASE_NAMES)[number];
};

export type SunTimes = {
  sunrise: Date | null;
  sunset: Date | null;
};

const rad = (deg: number) => (deg * Math.PI) / 180;
const deg = (radValue: number) => (radValue * 180) / Math.PI;

function normalize360(value: number): number {
  return ((value % 360) + 360) % 360;
}

function normalize24(value: number): number {
  return ((value % 24) + 24) % 24;
}

function dayOfYear(year: number, month1to12: number, day: number): number {
  const start = Date.UTC(year, 0, 0);
  return Math.floor((Date.UTC(year, month1to12 - 1, day) - start) / 86_400_000);
}

/** One pass of the almanac algorithm for sunrise (rise=true) or sunset. */
function sunEventUtcHours(
  year: number,
  month: number,
  day: number,
  latitude: number,
  longitude: number,
  rise: boolean,
): number | null {
  const n = dayOfYear(year, month, day);
  const lngHour = longitude / 15;
  const t = n + ((rise ? 6 : 18) - lngHour) / 24;

  // Solar mean anomaly, then true longitude.
  const meanAnomaly = 0.9856 * t - 3.289;
  let trueLongitude = meanAnomaly
    + 1.916 * Math.sin(rad(meanAnomaly))
    + 0.020 * Math.sin(rad(2 * meanAnomaly))
    + 282.634;
  trueLongitude = normalize360(trueLongitude);

  // Right ascension (hours), in the same quadrant as the longitude.
  let rightAscension = deg(Math.atan(0.91764 * Math.tan(rad(trueLongitude))));
  rightAscension = normalize360(rightAscension);
  rightAscension += Math.floor(trueLongitude / 90) * 90 - Math.floor(rightAscension / 90) * 90;
  rightAscension /= 15;

  // Declination and the local hour angle of the event.
  const sinDec = 0.39782 * Math.sin(rad(trueLongitude));
  const cosDec = Math.cos(Math.asin(sinDec));
  const cosHourAngle = (Math.cos(rad(ZENITH_DEG)) - sinDec * Math.sin(rad(latitude)))
    / (cosDec * Math.cos(rad(latitude)));
  if (cosHourAngle > 1 || cosHourAngle < -1) return null; // polar day/night

  let hourAngle = deg(Math.acos(cosHourAngle));
  if (rise) hourAngle = 360 - hourAngle;
  hourAngle /= 15;

  const localMeanTime = hourAngle + rightAscension - 0.06571 * t - 6.622;
  // UTC hour of the event *relative to the civil date's UTC midnight*.
  // Deliberately not normalised into [0, 24): for far-east longitudes
  // sunrise falls on the previous UTC day (negative), for far-west
  // longitudes sunset on the next (over 24) — the caller's Date
  // arithmetic lands on the right instant either way.
  return normalize24(localMeanTime) - lngHour;
}

/**
 * Sunrise and sunset (UTC instants) for a civil date at a location.
 * The civil date is the one the caller cares about (usually "today"
 * in the location's timezone); both results fall on that UTC date or
 * the neighbouring one depending on longitude.
 */
export function sunTimesForDate(
  latitude: number,
  longitude: number,
  year: number,
  month1to12: number,
  day: number,
): SunTimes {
  const base = Date.UTC(year, month1to12 - 1, day);
  const riseHours = sunEventUtcHours(year, month1to12, day, latitude, longitude, true);
  const setHours = sunEventUtcHours(year, month1to12, day, latitude, longitude, false);
  return {
    sunrise: riseHours === null ? null : new Date(base + riseHours * 3_600_000),
    sunset: setHours === null ? null : new Date(base + setHours * 3_600_000),
  };
}

/** Moon phase for an instant: age, illumination and the common name. */
export function moonPhase(at: Date): MoonPhase {
  const elapsedDays = (at.getTime() - NEW_MOON_EPOCH_MS) / 86_400_000;
  const ageDays = ((elapsedDays % SYNODIC_DAYS) + SYNODIC_DAYS) % SYNODIC_DAYS;
  const illumination = (1 - Math.cos((2 * Math.PI * ageDays) / SYNODIC_DAYS)) / 2;
  const index = Math.floor(((ageDays / SYNODIC_DAYS) * 8 + 0.5)) % 8;
  return { ageDays, illumination, name: PHASE_NAMES[index] ?? 'New Moon' };
}
