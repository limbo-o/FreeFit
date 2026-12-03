/** Default body parts the stretch catalogue is organised by (seeded into the `categories` table, kind 'stretch'). */
export const STRETCH_AREAS = [
  'Neck',
  'Shoulders',
  'Chest',
  'Back',
  'Arms',
  'Core',
  'Hips',
  'Glutes',
  'Hamstrings',
  'Quads',
  'Calves & Feet',
  'Full Body',
] as const;

export type StretchArea = string;

export const DEFAULT_STRETCH_AREA: StretchArea = 'Full Body';

export const STRETCH_AREA_COLORS: Record<(typeof STRETCH_AREAS)[number], string> = {
  Neck: '#FF9F0A',
  Shoulders: '#FF6B35',
  Chest: '#BF5AF2',
  Back: '#34C759',
  Arms: '#FF3B30',
  Core: '#40C8C8',
  Hips: '#0A84FF',
  Glutes: '#5E5CE6',
  Hamstrings: '#64D2FF',
  Quads: '#30B0C7',
  'Calves & Feet': '#AC8E68',
  'Full Body': '#8E8E93',
};
