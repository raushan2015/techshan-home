/** Curated timezones offered in the world-clocks card. */

export type ZoneOption = { id: string; label: string };

export const TIMEZONE_OPTIONS: ZoneOption[] = [
  { id: 'Asia/Tokyo', label: 'Tokyo' },
  { id: 'Asia/Kathmandu', label: 'Kathmandu' },
  { id: 'Asia/Kolkata', label: 'Kolkata' },
  { id: 'Asia/Dubai', label: 'Dubai' },
  { id: 'Asia/Bangkok', label: 'Bangkok' },
  { id: 'Asia/Shanghai', label: 'Shanghai' },
  { id: 'Asia/Singapore', label: 'Singapore' },
  { id: 'Australia/Sydney', label: 'Sydney' },
  { id: 'Pacific/Auckland', label: 'Auckland' },
  { id: 'Europe/London', label: 'London' },
  { id: 'Europe/Berlin', label: 'Berlin' },
  { id: 'America/New_York', label: 'New York' },
  { id: 'America/Chicago', label: 'Chicago' },
  { id: 'America/Los_Angeles', label: 'Los Angeles' },
  { id: 'UTC', label: 'UTC' },
];

export function zoneLabel(id: string): string {
  return TIMEZONE_OPTIONS.find((zone) => zone.id === id)?.label ?? id.split('/').pop()?.replace(/_/g, ' ') ?? id;
}
