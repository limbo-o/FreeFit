/**
 * Strength exercise categories. The catalogue is data-driven (the `categories` table, see
 * `db/repo/categories.ts`) so the user can add their own; these are the defaults it is seeded
 * with, and a category is just its name.
 */
export const CATEGORIES = ['Abs', 'Back', 'Biceps', 'Cardio', 'Chest', 'Legs', 'Shoulders', 'Triceps'] as const;

export type Category = string;

export const CATEGORY_COLORS: Record<(typeof CATEGORIES)[number], string> = {
  Abs: '#40C8C8',
  Back: '#34C759',
  Biceps: '#FF3B30',
  Cardio: '#FFD60A',
  Chest: '#BF5AF2',
  Legs: '#0A84FF',
  Shoulders: '#FF9F0A',
  Triceps: '#7D7AFF',
};
