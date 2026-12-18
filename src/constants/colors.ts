export interface ColorPreset {
  name: string;
  hex: string;
}

export const COLOR_PRESETS: ColorPreset[] = [
  { name: '翡翠绿', hex: '#10b981' },
  { name: '湖泊蓝', hex: '#3b82f6' },
  { name: '珊瑚橙', hex: '#f97316' },
  { name: '晴空青', hex: '#0ea5e9' },
  { name: '丁香紫', hex: '#8b5cf6' },
  { name: '玫瑰粉', hex: '#ec4899' },
  { name: '琥珀金', hex: '#eab308' },
  { name: '丹霞红', hex: '#ef4444' },
];

export const DEFAULT_COLOR = COLOR_PRESETS[0].hex;

export const FREQUENCY_STEPS = [
  { label: '1 次', min: 1, max: 1, color: '#6ee7b7' },
  { label: '2 次', min: 2, max: 2, color: '#10b981' },
  { label: '3–4 次', min: 3, max: 4, color: '#059669' },
  { label: '5 次及以上', min: 5, max: Infinity, color: '#047857' },
];

export function getFrequencyColor(count: number): string {
  if (count <= 0) return '#ffffff';
  if (count === 1) return '#6ee7b7';
  if (count === 2) return '#10b981';
  if (count <= 4) return '#059669';
  return '#047857';
}

/**
 * Blend a hex color with white to create a soft pastel tint
 * (used when showing province-level coverage on the city map).
 */
export function hexToSoftTint(hex: string, ratio = 0.68): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#bbf7d0';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return '#bbf7d0';
  const tr = Math.round(r + (255 - r) * ratio);
  const tg = Math.round(g + (255 - g) * ratio);
  const tb = Math.round(b + (255 - b) * ratio);
  return `#${tr.toString(16).padStart(2, '0')}${tg.toString(16).padStart(2, '0')}${tb
    .toString(16)
    .padStart(2, '0')}`;
}

export interface CityColorSource {
  name: string;
  color: string;
  visitDate: string;
}

/**
 * Roll city colors up to their parent province.
 * Each visited city contributes its latest color once.
 * The most common city color wins; ties go to the most recent visit.
 */
export function pickSyncedProvinceColor(cities: CityColorSource[]): string | null {
  if (cities.length === 0) return null;

  const groups = new Map<string, { hex: string; count: number; latestDate: string }>();
  for (const city of cities) {
    const key = city.color.toLowerCase();
    const existing = groups.get(key);
    if (!existing) {
      groups.set(key, { hex: city.color, count: 1, latestDate: city.visitDate });
      continue;
    }
    existing.count += 1;
    if (city.visitDate > existing.latestDate) {
      existing.latestDate = city.visitDate;
    }
  }

  let best: { hex: string; count: number; latestDate: string } | null = null;
  for (const group of groups.values()) {
    if (
      !best ||
      group.count > best.count ||
      (group.count === best.count && group.latestDate > best.latestDate)
    ) {
      best = group;
    }
  }
  return best?.hex ?? null;
}

export function darkenHex(hex: string, amount = 0.14): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = Math.max(0, Math.round(parseInt(clean.slice(0, 2), 16) * (1 - amount)));
  const g = Math.max(0, Math.round(parseInt(clean.slice(2, 4), 16) * (1 - amount)));
  const b = Math.max(0, Math.round(parseInt(clean.slice(4, 6), 16) * (1 - amount)));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b
    .toString(16)
    .padStart(2, '0')}`;
}
