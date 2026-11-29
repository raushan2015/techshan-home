/** European AQI band labels (EEA scale used by Open-Meteo/CAMS). */

export type AqiBand = { label: string; tone: 'good' | 'fair' | 'moderate' | 'poor' | 'verypoor' | 'extreme' };

export function aqiBand(aqi: number): AqiBand {
  if (aqi <= 20) return { label: 'Good', tone: 'good' };
  if (aqi <= 40) return { label: 'Fair', tone: 'fair' };
  if (aqi <= 60) return { label: 'Moderate', tone: 'moderate' };
  if (aqi <= 80) return { label: 'Poor', tone: 'poor' };
  if (aqi <= 100) return { label: 'Very poor', tone: 'verypoor' };
  return { label: 'Extremely poor', tone: 'extreme' };
}
