import type { SQLiteDatabase } from "expo-sqlite";
import type { Category } from "../domain/categories";
import { anchorRange, inferProfile } from "../domain/exerciseProfile";
import { measureFor } from "../domain/measure";
import type { HiitCategory } from "../domain/hiitCategories";
import type { StretchArea } from "../domain/stretchAreas";

const DEFAULT_EXERCISES: [string, Category][] = [
  ["Ab-Wheel Rollout", "Abs"],
  ["Cable Crunch", "Abs"],
  ["Crunch", "Abs"],
  ["Hanging Leg Raise", "Abs"],
  ["Plank", "Abs"],
  ["Back Raises", "Back"],
  ["Barbell Row", "Back"],
  ["Calf Machine Shrug", "Back"],
  ["Deadlift", "Back"],
  ["Lat Pulldown", "Back"],
  ["Pull Up", "Back"],
  ["Seated Cable Row", "Back"],
  ["T-Bar Row", "Back"],
  ["Barbell Curl", "Biceps"],
  ["Dumbbell Curl", "Biceps"],
  ["Hammer Curl", "Biceps"],
  ["Preacher Curl", "Biceps"],
  ["Reverse Preacher Curl", "Biceps"],
  ["Cycling", "Cardio"],
  ["Rowing Machine", "Cardio"],
  ["Running", "Cardio"],
  ["Cable Fly", "Chest"],
  ["Flat Barbell Bench Press", "Chest"],
  ["Flat Dumbbell Bench Press", "Chest"],
  ["Incline Dumbbell Bench Press", "Chest"],
  ["Dips", "Chest"],
  ["Barbell Squat", "Legs"],
  ["Barbell Front Squat", "Legs"],
  ["Hack Squat", "Legs"],
  ["Leg Extension", "Legs"],
  ["Leg Press", "Legs"],
  ["Lying Leg Curl", "Legs"],
  ["Romanian Deadlift", "Legs"],
  ["Seated Calf Raise", "Legs"],
  ["Tib Bar", "Legs"],
  ["Arnold Dumbbell Press", "Shoulders"],
  ["Dumbbell Shoulder Press", "Shoulders"],
  ["Smith Machine Shoulder Press", "Shoulders"],
  ["Lateral Machine Raise", "Shoulders"],
  ["Face Pull", "Shoulders"],
  ["Lateral Raise", "Shoulders"],
  ["Overhead Press", "Shoulders"],
  ["Rear Delt Fly", "Shoulders"],
  ["Cable Pushdown", "Triceps"],
  ["Dumbbell Overhead Triceps Extension", "Triceps"],
  ["Skullcrusher", "Triceps"],
  // Home and bodyweight options, so a plan can still be built without a gym.
  ["Sit Up", "Abs"],
  ["Leg Raise", "Abs"],
  ["Russian Twist", "Abs"],
  ["Mountain Climber", "Abs"],
  ["Dead Bug", "Abs"],
  ["Side Plank", "Abs"],
  ["Inverted Row", "Back"],
  ["Chin Up", "Back"],
  ["Superman", "Back"],
  ["Band Pull-Apart", "Back"],
  ["Dumbbell Row", "Back"],
  ["Single-Arm Dumbbell Row", "Back"],
  ["Band Curl", "Biceps"],
  ["Dumbbell Concentration Curl", "Biceps"],
  ["Incline Dumbbell Curl", "Biceps"],
  ["Push Up", "Chest"],
  ["Incline Push Up", "Chest"],
  ["Diamond Push Up", "Chest"],
  ["Dumbbell Fly", "Chest"],
  ["Incline Barbell Bench Press", "Chest"],
  ["Bodyweight Squat", "Legs"],
  ["Goblet Squat", "Legs"],
  ["Walking Lunge", "Legs"],
  ["Bulgarian Split Squat", "Legs"],
  ["Glute Bridge", "Legs"],
  ["Hip Thrust", "Legs"],
  ["Standing Calf Raise", "Legs"],
  ["Step Up", "Legs"],
  ["Nordic Curl", "Legs"],
  ["Pike Push Up", "Shoulders"],
  ["Dumbbell Upright Row", "Shoulders"],
  ["Band Lateral Raise", "Shoulders"],
  ["Dumbbell Front Raise", "Shoulders"],
  ["Bench Dip", "Triceps"],
  ["Close-Grip Push Up", "Triceps"],
  ["Dumbbell Kickback", "Triceps"],
  ["Overhead Band Extension", "Triceps"],
  // Timed holds, logged in seconds (see domain/measure.ts). Cardio lives in the Cardio tab.
  ["Wall Sit", "Legs"],
  ["Hollow Body Hold", "Abs"],
  ["Dead Hang", "Back"],
];

/** Add any default exercises that aren't in the catalogue yet (matched by name). */
function seedExercises(db: SQLiteDatabase) {
  for (const [name, category] of DEFAULT_EXERCISES)
    exerciseId(db, name, category);
}

/** [name, has a left and right side, body part, default hold in seconds (per side), reps per side when it is counted rather than held] */
const DEFAULT_STRETCHES: [string, boolean, StretchArea, number, number?][] = [
  ["Chin Tuck Hold", false, "Neck", 30],
  ["Ear-to-Shoulder Stretch", true, "Neck", 30],
  ["Levator Scapulae Stretch", true, "Neck", 30],
  ["Neck Extension Stretch", false, "Neck", 30],
  ["Neck Flexion Stretch", false, "Neck", 30],
  ["Neck Rotation Stretch", true, "Neck", 30],
  ["Banded Shoulder Distraction", true, "Shoulders", 60],
  ["Cow Face Arms", true, "Shoulders", 30],
  ["Cross-Body Shoulder Stretch", true, "Shoulders", 30],
  ["Dead Hang", false, "Shoulders", 30],
  ["Dolphin Pose", false, "Shoulders", 45],
  ["Eagle Arms", true, "Shoulders", 30],
  ["Puppy Pose", false, "Shoulders", 60],
  ["Saddle Archer (Shoulders)", true, "Shoulders", 60],
  ["Sleeper Stretch", true, "Shoulders", 30],
  ["Thread the Needle", true, "Shoulders", 45],
  ["Bench Chest Stretch", false, "Chest", 45],
  ["Camel Pose", false, "Chest", 30],
  ["Clasped Hands Chest Stretch", false, "Chest", 30],
  ["Doorway Chest Stretch", false, "Chest", 30],
  ["Fish Pose", false, "Chest", 45],
  ["Foam Roller Chest Opener", false, "Chest", 60],
  ["Prone Pec Stretch", true, "Chest", 45],
  ["Reverse Table Top", false, "Chest", 30],
  ["Wall Pec Stretch", true, "Chest", 30],
  ["Cat Cow", false, "Back", 45],
  ["Child's Pose", false, "Back", 60],
  ["Kneeling Lat Stretch", false, "Back", 45],
  ["Knees-to-Chest Stretch", false, "Back", 45],
  ["QL Stretch", true, "Back", 45],
  ["Seated Spinal Twist", true, "Back", 30],
  ["Sphinx", false, "Back", 60],
  ["Standing Lat Stretch", true, "Back", 30],
  ["Supine Spinal Twist", true, "Back", 45],
  ["Thoracic Extension on Foam Roller", false, "Back", 45],
  ["Flipped Palm", false, "Arms", 30],
  ["Overhead Triceps Stretch", true, "Arms", 30],
  ["Prayer Stretch", false, "Arms", 30],
  ["Reverse Prayer", false, "Arms", 30],
  ["Seated Biceps Stretch", false, "Arms", 30],
  ["Wall Biceps Stretch", true, "Arms", 30],
  ["Wrist Extensor Stretch", true, "Arms", 30],
  ["Wrist Flexor Stretch", true, "Arms", 30],
  ["Bow Pose", false, "Core", 30],
  ["Bridge Pose", false, "Core", 30],
  ["Cobra", false, "Core", 45],
  ["Gate Pose", true, "Core", 45],
  ["Stability Ball Ab Stretch", false, "Core", 45],
  ["Standing Side Bend", true, "Core", 30],
  ["Stomach Vacuum", false, "Core", 30],
  ["Upward Dog", false, "Core", 30],
  ["90/90 Hip Stretch", true, "Hips", 60],
  ["Butterfly Pose", false, "Hips", 60],
  ["Cossack Squat Hold", true, "Hips", 45],
  ["Crescent Lunge", true, "Hips", 45],
  ["Deep Squat Hold", false, "Hips", 60],
  ["Frog", false, "Hips", 90],
  ["Half Lotus", true, "Hips", 60],
  ["Happy Baby", false, "Hips", 60],
  ["Hip Flexor Stretch", true, "Hips", 45],
  ["Kneeling Adductor Stretch", true, "Hips", 45],
  ["Lizard (Kickstand)", true, "Hips", 60],
  ["Pancake Stretch", false, "Hips", 90],
  ["Cow Face Pose", true, "Glutes", 60],
  ["Figure Four Pigeon", true, "Glutes", 60],
  ["Fire Log Pose", true, "Glutes", 60],
  ["Pigeon Pose", true, "Glutes", 90],
  ["Seated Piriformis Stretch", true, "Glutes", 45],
  ["Standing Figure Four", true, "Glutes", 45],
  ["Front Splits", true, "Hamstrings", 60],
  ["Half Splits", true, "Hamstrings", 45],
  ["Hamstring Flex", true, "Hamstrings", 45, 30], // counted: 30 a side, tap when done
  ["Head-to-Knee Pose", true, "Hamstrings", 60],
  ["Legs Up the Wall", false, "Hamstrings", 120],
  ["Lying Hamstring Stretch", true, "Hamstrings", 60],
  ["Pyramid Pose", true, "Hamstrings", 45],
  ["Seated Forward Fold", false, "Hamstrings", 60],
  ["Standing Forward Fold", false, "Hamstrings", 60],
  ["Standing Hamstring Stretch", true, "Hamstrings", 45],
  ["Wide-Legged Forward Fold", false, "Hamstrings", 60],
  ["Couch Stretch", true, "Quads", 60],
  ["Dancer's Pose", true, "Quads", 30],
  ["Half Saddle", true, "Quads", 60],
  ["Hero Pose", false, "Quads", 90],
  ["Prone Quad Stretch", true, "Quads", 45],
  ["Saddle (Quads)", false, "Quads", 90],
  ["Side-Lying Quad Stretch", true, "Quads", 45],
  ["Standing Quad Stretch", true, "Quads", 45],
  ["Bent-Knee Calf Stretch", true, "Calves & Feet", 45],
  ["Knee-to-Wall Ankle Stretch", true, "Calves & Feet", 45],
  ["Kneeling Shin Stretch", false, "Calves & Feet", 60],
  ["Plantar Fascia Stretch", true, "Calves & Feet", 45],
  ["Seated Calf Stretch", true, "Calves & Feet", 45],
  ["Slant Board Calf Stretch", false, "Calves & Feet", 60],
  ["Standing Calf Stretch", true, "Calves & Feet", 45],
  ["Step Calf Stretch", true, "Calves & Feet", 45],
  ["Toe Squat", false, "Calves & Feet", 60],
  ["Downward Dog", false, "Full Body", 60],
  ["Extended Side Angle", true, "Full Body", 45],
  ["Full-Body Reach", false, "Full Body", 30],
  ["Plow Pose", false, "Full Body", 60],
  ["Pretzel Stretch", true, "Full Body", 60],
  ["Triangle Pose", true, "Full Body", 45],
  ["Wheel Pose", false, "Full Body", 30],
];

/**
 * Add any default stretches that aren't in the catalogue yet (matched by name). Rows that already
 * exist only get the body part and default hold filled in while they are still at the column
 * defaults (v12 added both), so a user's own edits are never reverted by a re-seed.
 */
function seedStretches(db: SQLiteDatabase) {
  for (const [name, twoSided, area, seconds, reps] of DEFAULT_STRETCHES) {
    stretchId(db, name, twoSided, area, seconds, reps ?? 0);
    db.runSync(
      "UPDATE stretches SET area = ?, default_seconds = ? WHERE name = ? COLLATE NOCASE AND area = 'Full Body' AND default_seconds = 60",
      area,
      seconds,
      name,
    );
    // Counted stretches only gained their rep count in v16, so fill it in where it is still unset.
    if (reps) db.runSync("UPDATE stretches SET default_reps = ? WHERE name = ? COLLATE NOCASE AND default_reps = 0", reps, name);
  }
}

// --- default HIIT exercises ---------------------------------------------------------

/** [name, category, usual shape, work s, rest s, rounds]: steady entries use work as the total. */
const DEFAULT_HIIT_EXERCISES: [string, HiitCategory, "interval" | "steady", number, number, number][] = [
  ["Bike Sprints", "Machine", "interval", 30, 30, 8],
  ["Stationary Bike", "Machine", "steady", 1200, 0, 1],
  ["Spin Bike", "Machine", "steady", 1800, 0, 1],
  ["Assault Bike", "Machine", "interval", 30, 30, 8],
  ["Assault Bike Tabata", "Machine", "interval", 20, 10, 8],
  ["Treadmill Sprints", "Machine", "interval", 30, 60, 8],
  ["Treadmill Run", "Machine", "steady", 1800, 0, 1],
  ["Treadmill Incline Walk", "Machine", "steady", 1200, 0, 1],
  ["Curved Treadmill Sprints", "Machine", "interval", 20, 40, 8],
  ["Rowing Sprints", "Machine", "interval", 40, 20, 10],
  ["Rowing Steady State", "Machine", "steady", 1200, 0, 1],
  ["Ski Erg", "Machine", "interval", 30, 30, 8],
  ["Stair Climber", "Machine", "steady", 900, 0, 1],
  ["Elliptical", "Machine", "steady", 1200, 0, 1],
  ["Burpees", "Bodyweight", "interval", 30, 30, 8],
  ["Mountain Climbers", "Bodyweight", "interval", 30, 30, 8],
  ["Jump Squats", "Bodyweight", "interval", 30, 30, 8],
  ["High Knees", "Bodyweight", "interval", 30, 30, 8],
  ["Skaters", "Bodyweight", "interval", 30, 30, 8],
  ["Jumping Jacks", "Bodyweight", "interval", 40, 20, 8],
  ["Bear Crawl", "Bodyweight", "interval", 30, 30, 6],
  ["Jumping Lunges", "Bodyweight", "interval", 30, 30, 8],
  ["Plank Jacks", "Bodyweight", "interval", 30, 30, 8],
  ["Tuck Jumps", "Bodyweight", "interval", 20, 40, 8],
  ["Squat Thrusts", "Bodyweight", "interval", 30, 30, 8],
  ["Broad Jumps", "Bodyweight", "interval", 20, 40, 8],
  ["Star Jumps", "Bodyweight", "interval", 30, 30, 8],
  ["Shadow Boxing", "Bodyweight", "interval", 60, 30, 6],
  ["Kettlebell Swings", "Equipment", "interval", 30, 30, 8],
  ["Battle Ropes", "Equipment", "interval", 30, 30, 8],
  ["Box Jumps", "Equipment", "interval", 30, 30, 8],
  ["Jump Rope", "Equipment", "interval", 60, 30, 8],
  ["Sled Push", "Equipment", "interval", 20, 60, 8],
  ["Sled Pull", "Equipment", "interval", 20, 60, 6],
  ["Wall Balls", "Equipment", "interval", 40, 20, 8],
  ["Med Ball Slams", "Equipment", "interval", 30, 30, 8],
  ["Thrusters", "Equipment", "interval", 30, 30, 8],
  ["Dumbbell Snatch", "Equipment", "interval", 30, 30, 8],
  ["Farmer Carry", "Equipment", "interval", 40, 20, 6],
  ["Sandbag Carry", "Equipment", "interval", 40, 20, 6],
  ["Tire Flips", "Equipment", "interval", 30, 60, 6],
  ["Kettlebell Clean And Press", "Equipment", "interval", 30, 30, 8],
  ["Devil Press", "Equipment", "interval", 30, 30, 6],
  ["Man Makers", "Equipment", "interval", 30, 30, 6],
  ["Step-Ups", "Equipment", "interval", 40, 20, 8],
  ["Sledgehammer Slams", "Equipment", "interval", 30, 30, 8],
  ["Heavy Bag Rounds", "Equipment", "interval", 120, 60, 5],
  ["Sprints", "Outdoor", "interval", 15, 45, 10],
  ["Hill Sprints", "Outdoor", "interval", 20, 60, 8],
  ["Stair Runs", "Outdoor", "interval", 30, 60, 8],
  ["Shuttle Runs", "Outdoor", "interval", 30, 30, 8],
  ["400m Repeats", "Outdoor", "interval", 90, 90, 6],
  ["Fartlek Run", "Outdoor", "interval", 60, 60, 10],
  ["Running", "Outdoor", "steady", 1800, 0, 1],
  ["Walking", "Outdoor", "steady", 1800, 0, 1],
  ["Outdoor Cycling", "Outdoor", "steady", 2400, 0, 1],
  ["Swimming", "Outdoor", "steady", 1200, 0, 1],
  ["Swim Sprints", "Outdoor", "interval", 30, 30, 8],
  ["Hiking", "Outdoor", "steady", 3600, 0, 1],
  ["Ruck March", "Outdoor", "steady", 2400, 0, 1],
];

/** Add any default HIIT exercises missing from the catalogue (matched by name). */
function seedHiitExercises(db: SQLiteDatabase) {
  for (const [name, category, kind, work, rest, rounds] of DEFAULT_HIIT_EXERCISES) {
    const row = db.getFirstSync<{ id: number }>("SELECT id FROM hiit_exercises WHERE name = ? COLLATE NOCASE", name);
    if (row) continue;
    db.runSync(
      "INSERT INTO hiit_exercises (name, category, kind, work_seconds, rest_seconds, rounds) VALUES (?, ?, ?, ?, ?, ?)",
      name,
      category,
      kind,
      work,
      rest,
      rounds,
    );
  }
}

/** Find a catalogue row by name, inserting it if this is the first time it has been seeded. */
function exerciseId(db: SQLiteDatabase, name: string, category: Category): number {
  const row = db.getFirstSync<{ id: number }>(
    "SELECT id FROM exercises WHERE name = ? COLLATE NOCASE",
    name,
  );
  if (row) return row.id;
  return Number(
    db.runSync(
      "INSERT INTO exercises (name, category, measure) VALUES (?, ?, ?)",
      name,
      category,
      measureFor(name, category),
    ).lastInsertRowId,
  );
}

function stretchId(
  db: SQLiteDatabase,
  name: string,
  twoSided: boolean,
  area: StretchArea = "Full Body",
  seconds = 60,
  reps = 0,
): number {
  const row = db.getFirstSync<{ id: number }>(
    "SELECT id FROM stretches WHERE name = ? COLLATE NOCASE",
    name,
  );
  if (row) return row.id;
  return Number(
    db.runSync(
      "INSERT INTO stretches (name, two_sided, area, default_seconds, default_reps) VALUES (?, ?, ?, ?, ?)",
      name,
      twoSided ? 1 : 0,
      area,
      seconds,
      reps,
    ).lastInsertRowId,
  );
}

/**
 * Bump this when the default catalogues gain entries. Catalogue seeding is only re-run when the
 * stored version is behind, so an entry the user deliberately deleted doesn't keep coming back.
 *
 * Only the catalogues, the movements, stretches and conditioning exercises to pick from, are
 * seeded. Templates and routines are not: onboarding either generates them from the user's
 * answers or walks them through writing their own, so nobody starts with someone else's plan.
 */
const SEED_VERSION = 9;

export function seedAll(db: SQLiteDatabase) {
  const stored = Number(
    db.getFirstSync<{ value: string }>(
      "SELECT value FROM settings WHERE key = 'seed_version'",
    )?.value ?? 0,
  );
  db.withTransactionSync(() => {
    if (stored < SEED_VERSION) {
      seedExercises(db);
      seedStretches(db);
      seedHiitExercises(db);
      db.runSync(
        "INSERT INTO settings (key, value) VALUES ('seed_version', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        String(SEED_VERSION),
      );
    }
  });
}
