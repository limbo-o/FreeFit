/** Default groups of the HIIT exercise catalogue (seeded into the `categories` table, kind 'hiit'). */
export const HIIT_CATEGORIES = ['Machine', 'Bodyweight', 'Equipment', 'Outdoor'] as const;

export type HiitCategory = string;

export const DEFAULT_HIIT_CATEGORY: HiitCategory = 'Machine';

export const HIIT_CATEGORY_COLORS: Record<(typeof HIIT_CATEGORIES)[number], string> = {
  Machine: '#0A84FF',
  Bodyweight: '#30D158',
  Equipment: '#FF9F0A',
  Outdoor: '#40C8C8',
};
