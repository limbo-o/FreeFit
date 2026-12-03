import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BouncingArrow, Choice, NumberField, Pill, PillRow, ProgressBar, StepHeader } from '../components/onboarding/kit';
import { useLiveQuery } from '../db/live';
import { listCategories } from '../db/repo/categories';
import { applyHiitPlan, applyStretchPlan, applyWorkoutPlan, exerciseCatalogue, hiitCatalogue, stretchCatalogue } from '../db/repo/plans';
import { listHiitTemplates } from '../db/repo/hiit';
import { setOnboarded, setSetting } from '../db/repo/settings';
import { listStretchTemplates } from '../db/repo/stretches';
import { createTemplate, listTemplates } from '../db/repo/templates';
import { createStretchTemplate } from '../db/repo/stretches';
import { createHiitTemplate } from '../db/repo/hiit';
import {
  MODE_LABELS,
  MODE_ORDER,
  modeOf,
  stepsFor,
  type Mode,
  type Path,
  type StepId,
} from '../domain/onboardingSteps';
import {
  EQUIPMENT_LABELS,
  generateHiitPlan,
  generateStretchPlan,
  generateWorkoutPlan,
  splitLabel,
  type Equipment,
  type Experience,
  type Goal,
  type Intensity,
} from '../domain/planner';
import type { RootStackParamList } from '../navigation/types';
import { colors, radius, spacing } from '../theme';

/**
 * Setup. One screen driving a list of steps rather than a stack of routes: the answers all live
 * together, going back never loses them, and `stepsFor` (unit-tested) decides what gets asked.
 */

const EXPERIENCE: { id: Experience; label: string; sub: string }[] = [
  { id: 'beginner', label: 'New to it', sub: 'First few months' },
  { id: 'returning', label: 'Getting back', sub: 'Trained before' },
  { id: 'intermediate', label: 'Comfortable', sub: 'A year or two' },
  { id: 'advanced', label: 'Advanced', sub: 'Years of it' },
];

const GOALS: { id: Goal; label: string; sub: string; icon: 'barbell' | 'body' | 'heart' }[] = [
  { id: 'strength', label: 'Get stronger', sub: 'Heavier weight, lower reps', icon: 'barbell' },
  { id: 'muscle', label: 'Build muscle', sub: 'Moderate weight, more reps', icon: 'body' },
  { id: 'general', label: 'General fitness', sub: 'A bit of everything', icon: 'heart' },
];

/** Bodyweight is never ticked: it is always available, and the sheet says so. */
const KIT: Equipment[] = ['barbell', 'dumbbell', 'machine', 'cable', 'bar', 'bands'];

const INTENSITY: { id: Intensity; label: string; sub: string }[] = [
  { id: 'easy', label: 'Steady', sub: 'Long rests' },
  { id: 'moderate', label: 'Moderate', sub: 'Even split' },
  { id: 'hard', label: 'Brutal', sub: 'Short rests' },
];

const MODE_ICON: Record<Mode, 'barbell' | 'body' | 'fitness'> = { workout: 'barbell', stretch: 'body', hiit: 'fitness' };
/** What "add some things to it" actually means for each kind of plan. */
const OWN_HINT: Record<Mode, string> = {
  workout: "Add a few exercises with the weight and reps you're working with. FreeFit takes it from there.",
  stretch: 'Add the stretches you do and how long you hold each one. Left and right sides are handled for you.',
  hiit: 'Add your intervals: how long you work, how long you rest, and how many rounds.',
};
const MODE_BLURB: Record<Mode, string> = {
  workout: 'Sets, reps and automatic progressive overload',
  stretch: 'Timed holds, run hands-free with a voice guide',
  hiit: 'Runs and rides tracked with GPS, plus intervals, HIIT and steady sessions on any machine',
};

const num = (text: string): number | null => {
  const n = Number(text.replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : null;
};

const toggle = <T,>(list: T[], item: T): T[] => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

export function OnboardingScreen() {
  const navigation = useNavigation();
  const route = useRoute<RouteProp<RootStackParamList, 'Onboarding'>>();
  const insets = useSafeAreaInsets();

  // "Build me a plan" from a single tab has already answered both opening questions (which tab,
  // and build rather than write), so it opens on the first real question. Steps: modes, path, ...
  const only = route.params?.only;
  const first = only ? 2 : 0;
  const [modes, setModes] = useState<Mode[]>(only ? [only] : []);
  const [paths, setPaths] = useState<Partial<Record<Mode, Path>>>(only ? { [only]: 'generate' } : {});
  const [index, setIndex] = useState(first);

  const [heightCm, setHeightCm] = useState('');
  const [weightKg, setWeightKg] = useState('');
  const [experience, setExperience] = useState<Experience>('beginner');
  const [wDays, setWDays] = useState(3);
  const [wMinutes, setWMinutes] = useState(60);
  const [equipment, setEquipment] = useState<Equipment[]>(['barbell', 'dumbbell', 'machine', 'cable', 'bar']);
  const [goal, setGoal] = useState<Goal>('muscle');
  const [wFocus, setWFocus] = useState<string[]>([]);

  const [sDays, setSDays] = useState(4);
  const [sMinutes, setSMinutes] = useState(10);
  const [sFocus, setSFocus] = useState<string[]>([]);
  const [sAvoid, setSAvoid] = useState<string[]>([]);

  const [hDays, setHDays] = useState(2);
  const [hMinutes, setHMinutes] = useState(20);
  const [hGroups, setHGroups] = useState<string[]>([]);
  const [intensity, setIntensity] = useState<Intensity>('moderate');

  const steps = stepsFor(modes, paths);
  const step: StepId = steps[Math.min(index, steps.length - 1)] ?? 'modes';

  const { exerciseCategories, stretchAreas, hiitGroups, counts } = useLiveQuery(() => ({
    exerciseCategories: listCategories('exercise').map((c) => c.name).filter((n) => n !== 'Cardio'),
    stretchAreas: listCategories('stretch').map((c) => c.name),
    hiitGroups: listCategories('hiit').map((c) => c.name),
    counts: { workout: listTemplates().length, stretch: listStretchTemplates().length, hiit: listHiitTemplates().length },
  }));

  /* ---------------------------------------------------------------- plans */

  const plans = useMemo(() => {
    if (step !== 'review') return null;
    return {
      workout:
        paths.workout === 'generate'
          ? generateWorkoutPlan(
              {
                heightCm: num(heightCm),
                weightKg: num(weightKg),
                experience,
                daysPerWeek: wDays,
                sessionMinutes: wMinutes,
                equipment,
                goal,
                focus: wFocus,
              },
              exerciseCatalogue(),
            )
          : [],
      stretch:
        paths.stretch === 'generate'
          ? generateStretchPlan({ daysPerWeek: sDays, sessionMinutes: sMinutes, focus: sFocus, avoid: sAvoid }, stretchCatalogue())
          : [],
      hiit:
        paths.hiit === 'generate'
          ? generateHiitPlan({ daysPerWeek: hDays, sessionMinutes: hMinutes, groups: hGroups, intensity }, hiitCatalogue())
          : [],
    };
  }, [step, paths, heightCm, weightKg, experience, wDays, wMinutes, equipment, goal, wFocus, sDays, sMinutes, sFocus, sAvoid, hDays, hMinutes, hGroups, intensity]);

  const finish = () => {
    // Kept for estimates elsewhere (calories on a run); never leaves the phone.
    const kg = num(weightKg);
    if (kg && kg > 20 && kg < 400) setSetting('body_weight_kg', String(kg));
    // The kit they have: exercise variety only ever swaps in what they can do.
    if (paths.workout === 'generate') setSetting('equipment', JSON.stringify(equipment));
    if (plans) {
      if (plans.workout.length) applyWorkoutPlan(plans.workout, splitLabel(wDays));
      if (plans.stretch.length) applyStretchPlan(plans.stretch, `${sDays}-day stretching`);
      if (plans.hiit.length) applyHiitPlan(plans.hiit, `${hDays}-day cardio`);
    }
    setOnboarded(true);
    if (route.params?.again || only) navigation.goBack();
    else navigation.reset({ index: 0, routes: [{ name: 'Tabs' }] });
  };

  const back = () => {
    if (index <= first) navigation.goBack();
    else setIndex((i) => i - 1);
  };
  const next = () => setIndex((i) => Math.min(i + 1, steps.length - 1));

  /* ---------------------------------------------------------------- "make my own" */

  /** Start a blank plan of the right kind and drop straight into its editor. */
  const startOwn = (mode: Mode) => {
    if (mode === 'workout') navigation.navigate('TemplateEditor', { templateId: createTemplate('My workout'), isNew: true });
    else if (mode === 'stretch') navigation.navigate('StretchTemplateEditor', { templateId: createStretchTemplate('My routine'), isNew: true });
    else navigation.navigate('HiitTemplateEditor', { templateId: createHiitTemplate('My session'), isNew: true });
  };

  const ownStep = (mode: Mode) => {
    const made = counts[mode] > 0;
    const noun = mode === 'workout' ? 'template' : mode === 'stretch' ? 'routine' : 'session';
    return (
      <>
        <StepHeader
          eyebrow={MODE_LABELS[mode]}
          title={made ? `That's your first ${noun}` : `Let's make your first ${noun}`}
          hint={
            made
              ? undefined
              : `Give it a name, then add what you actually do. You can change any of it later, nothing here is locked in.`
          }
        />
        {made ? (
          <View style={styles.doneCard}>
            <View style={styles.doneRow}>
              <Ionicons name="checkmark-circle" size={22} color={colors.green} />
              <Text style={styles.doneTitle}>
                {counts[mode]} {noun}
                {counts[mode] === 1 ? '' : 's'} ready
              </Text>
            </View>
            <Text style={styles.doneBody}>
              Templates pop up on the current day, faded, ready to tick off, and the cycle moves to the next one once
              you've completed it. You can swap the order from the {noun === 'template' ? 'templates' : 'routines'} list
              any time by holding one and dragging it.
            </Text>
            <Pressable onPress={() => startOwn(mode)} style={({ pressed }) => [styles.ghost, pressed && styles.pressed]}>
              <Ionicons name="add" size={18} color={colors.accent} />
              <Text style={styles.ghostText}>Add another</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.guide}>
            <BouncingArrow label="Tap here" />
            <Pressable onPress={() => startOwn(mode)} style={({ pressed }) => [styles.bigCta, pressed && styles.pressed]}>
              <Ionicons name="add-circle" size={26} color={colors.text} />
              <Text style={styles.bigCtaText}>Create my first {noun}</Text>
            </Pressable>
            <Text style={styles.guideHint}>{OWN_HINT[mode]}</Text>
          </View>
        )}
      </>
    );
  };

  /* ---------------------------------------------------------------- steps */

  const dayPills = (value: number, onChange: (n: number) => void, max: number, recommend: number[] = []) => (
    <PillRow>
      {Array.from({ length: max }, (_, i) => i + 1).map((d) => (
        <Pill
          key={d}
          label={String(d)}
          sub={recommend.includes(d) ? 'ideal' : undefined}
          selected={value === d}
          onPress={() => onChange(d)}
        />
      ))}
    </PillRow>
  );

  const minutePills = (value: number, onChange: (n: number) => void, options: number[]) => (
    <PillRow>
      {options.map((m) => (
        <Pill key={m} label={`${m}`} sub="min" selected={value === m} onPress={() => onChange(m)} />
      ))}
    </PillRow>
  );

  const pathStep = (mode: Mode) => (
    <>
      <StepHeader
        eyebrow={MODE_LABELS[mode]}
        title={mode === 'workout' ? 'How do you want your workouts set up?' : `How do you want your ${mode === 'stretch' ? 'stretching' : 'cardio'} set up?`}
      />
      <View style={styles.stack}>
        <Choice
          icon="sparkles"
          title="Build one for me"
          subtitle="Answer a few questions and FreeFit writes the plan"
          selected={paths[mode] === 'generate'}
          onPress={() => {
            setPaths((p) => ({ ...p, [mode]: 'generate' }));
            next();
          }}
        />
        <Choice
          icon="create"
          title="I'll make my own"
          subtitle="Start from a blank plan and add what you do"
          selected={paths[mode] === 'own'}
          onPress={() => {
            setPaths((p) => ({ ...p, [mode]: 'own' }));
            next();
          }}
        />
      </View>
    </>
  );

  const body = () => {
    switch (step) {
      case 'modes':
        return (
          <>
            <StepHeader title="What are you using FreeFit for?" hint="Pick everything that applies: each one gets its own tab." />
            <View style={styles.stack}>
              {MODE_ORDER.map((m) => (
                <Choice
                  key={m}
                  multi
                  icon={MODE_ICON[m]}
                  title={MODE_LABELS[m]}
                  subtitle={MODE_BLURB[m]}
                  selected={modes.includes(m)}
                  onPress={() => setModes((cur) => toggle(cur, m))}
                />
              ))}
            </View>
          </>
        );

      case 'workout.path':
      case 'stretch.path':
      case 'hiit.path':
        return pathStep(modeOf(step)!);

      case 'workout.own':
      case 'stretch.own':
      case 'hiit.own':
        return ownStep(modeOf(step)!);

      case 'workout.about':
        return (
          <>
            <StepHeader
              eyebrow="Strength"
              title="A bit about you"
              hint="Only used to suggest starting weights: it stays on your phone and is never sent anywhere."
            />
            <View style={styles.stack}>
              <NumberField label="Height" unit="cm" value={heightCm} onChange={setHeightCm} placeholder="180" optional />
              <NumberField label="Bodyweight" unit="kg" value={weightKg} onChange={setWeightKg} placeholder="80" optional />
              <Text style={styles.label}>How long have you been training?</Text>
              <PillRow>
                {EXPERIENCE.map((e) => (
                  <Pill key={e.id} label={e.label} sub={e.sub} selected={experience === e.id} onPress={() => setExperience(e.id)} />
                ))}
              </PillRow>
            </View>
          </>
        );

      case 'workout.schedule':
        return (
          <>
            <StepHeader eyebrow="Strength" title="How often, and for how long?" hint="This decides the split and how many exercises land in each session." />
            <View style={styles.stack}>
              <Text style={styles.label}>Days a week</Text>
              {dayPills(wDays, setWDays, 6, [3, 4])}
              <Text style={styles.label}>Time per session</Text>
              {minutePills(wMinutes, setWMinutes, [30, 45, 60, 75, 90])}
            </View>
          </>
        );

      case 'workout.equipment':
        return (
          <>
            <StepHeader eyebrow="Strength" title="What can you get to?" hint="Nothing you don't tick will be prescribed. Bodyweight moves are always included." />
            <View style={styles.stack}>
              {KIT.map((k) => (
                <Choice key={k} multi title={EQUIPMENT_LABELS[k]} selected={equipment.includes(k)} onPress={() => setEquipment((cur) => toggle(cur, k))} />
              ))}
            </View>
          </>
        );

      case 'workout.goal':
        return (
          <>
            <StepHeader eyebrow="Strength" title="What are you after?" />
            <View style={styles.stack}>
              {GOALS.map((g) => (
                <Choice key={g.id} single icon={g.icon} title={g.label} subtitle={g.sub} selected={goal === g.id} onPress={() => setGoal(g.id)} />
              ))}
              <Text style={styles.label}>Anything to bring forward? (optional)</Text>
              <PillRow>
                {exerciseCategories.map((c) => (
                  <Pill key={c} label={c} selected={wFocus.includes(c)} onPress={() => setWFocus((cur) => toggle(cur, c))} />
                ))}
              </PillRow>
            </View>
          </>
        );

      case 'stretch.schedule':
        return (
          <>
            <StepHeader eyebrow="Stretching" title="How often, and for how long?" hint="Little and often beats one long session: four or five short ones a week is the sweet spot." />
            <View style={styles.stack}>
              <Text style={styles.label}>Days a week</Text>
              {dayPills(sDays, setSDays, 7, [4, 5])}
              <Text style={styles.label}>Time per session</Text>
              {minutePills(sMinutes, setSMinutes, [5, 10, 15, 20, 30])}
            </View>
          </>
        );

      case 'stretch.focus':
        return (
          <>
            <StepHeader eyebrow="Stretching" title="Anywhere in particular?" hint="Focused areas come up every session. Skipped ones are left out entirely." />
            <View style={styles.stack}>
              <Text style={styles.label}>Focus on</Text>
              <PillRow>
                {stretchAreas.map((a) => (
                  <Pill
                    key={a}
                    label={a}
                    selected={sFocus.includes(a)}
                    onPress={() => {
                      setSFocus((cur) => toggle(cur, a));
                      setSAvoid((cur) => cur.filter((x) => x !== a));
                    }}
                  />
                ))}
              </PillRow>
              <Text style={styles.label}>Skip</Text>
              <PillRow>
                {stretchAreas.map((a) => (
                  <Pill
                    key={a}
                    label={a}
                    selected={sAvoid.includes(a)}
                    onPress={() => {
                      setSAvoid((cur) => toggle(cur, a));
                      setSFocus((cur) => cur.filter((x) => x !== a));
                    }}
                  />
                ))}
              </PillRow>
            </View>
          </>
        );

      case 'hiit.schedule':
        return (
          <>
            <StepHeader eyebrow="CARDIO" title="How often, how long, how hard?" hint="Two or three sessions a week is plenty alongside lifting." />
            <View style={styles.stack}>
              <Text style={styles.label}>Days a week</Text>
              {dayPills(hDays, setHDays, 5, [2, 3])}
              <Text style={styles.label}>Time per session</Text>
              {minutePills(hMinutes, setHMinutes, [10, 15, 20, 30, 45])}
              <Text style={styles.label}>How hard?</Text>
              <PillRow>
                {INTENSITY.map((i) => (
                  <Pill key={i.id} label={i.label} sub={i.sub} selected={intensity === i.id} onPress={() => setIntensity(i.id)} />
                ))}
              </PillRow>
            </View>
          </>
        );

      case 'hiit.gear':
        return (
          <>
            <StepHeader eyebrow="CARDIO" title="What can you train on?" hint="Pick at least one. Sessions are built from these only." />
            <View style={styles.stack}>
              {hiitGroups.map((g) => (
                <Choice key={g} multi title={g} selected={hGroups.includes(g)} onPress={() => setHGroups((cur) => toggle(cur, g))} />
              ))}
            </View>
          </>
        );

      case 'review':
        return <Review plans={plans} modes={modes} paths={paths} counts={counts} />;
    }
  };

  /** Steps that can't be left until something is answered. */
  const nothingMade = step.endsWith('.own') && counts[modeOf(step)!] === 0;
  // A path step with no path chosen: the cards advance by themselves, so Continue here could only
  // ever skip a tab the user just said they wanted, leaving it with no plan and no explanation.
  const noPath = step.endsWith('.path') && !paths[modeOf(step)!];
  const blocked =
    (step === 'modes' && modes.length === 0) || (step === 'hiit.gear' && hGroups.length === 0) || nothingMade || noPath;

  const last = step === 'review';

  return (
    <View style={[styles.screen, { paddingTop: insets.top + spacing.sm }]}>
      <View style={styles.topBar}>
        <Pressable onPress={back} hitSlop={12} accessibilityLabel="back" style={({ pressed }) => pressed && styles.pressed}>
          <Ionicons name="chevron-back" size={28} color={colors.text} />
        </Pressable>
        <View style={styles.progressWrap}>
          <ProgressBar step={index - first} total={steps.length - first} />
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
        {body()}
      </ScrollView>

      {/* Nothing made yet means there is nothing to continue to, and the button above is the way
          on. A greyed-out Continue would only draw the eye away from it. */}
      {nothingMade ? null : (
      <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.md }]}>
        <Pressable
          onPress={last ? finish : next}
          disabled={blocked}
          accessibilityRole="button"
          style={({ pressed }) => [styles.cta, blocked && styles.ctaOff, pressed && !blocked && styles.pressed]}
        >
          <Text style={[styles.ctaText, blocked && styles.ctaTextOff]}>{last ? 'Start training' : 'Continue'}</Text>
          {last ? null : <Ionicons name="arrow-forward" size={20} color={blocked ? colors.textMuted : colors.text} />}
        </Pressable>
      </View>
      )}
    </View>
  );
}

/* ------------------------------------------------------------------ review */

type Plans = { workout: { name: string; exercises: unknown[] }[]; stretch: { name: string; items: unknown[] }[]; hiit: { name: string; blocks: unknown[] }[] } | null;

function Review({
  plans,
  modes,
  paths,
  counts,
}: {
  plans: Plans;
  modes: Mode[];
  paths: Partial<Record<Mode, Path>>;
  counts: Record<Mode, number>;
}) {
  const rows: { mode: Mode; lines: string[] }[] = MODE_ORDER.filter((m) => modes.includes(m)).map((mode) => {
    if (paths[mode] === 'own') {
      const n = counts[mode];
      return { mode, lines: [`${n} of your own, ready to go`] };
    }
    if (!plans) return { mode, lines: [] };
    if (mode === 'workout') return { mode, lines: plans.workout.map((t) => `${t.name} · ${t.exercises.length} exercises`) };
    if (mode === 'stretch') return { mode, lines: plans.stretch.map((r) => `${r.name} · ${r.items.length} stretches`) };
    return { mode, lines: plans.hiit.map((r) => `${r.name} · ${r.blocks.length} blocks`) };
  });

  return (
    <>
      <StepHeader title="Here's your plan" hint="Everything below is yours to change: rename it, reorder it, swap exercises out." />
      <View style={styles.stack}>
        {rows.map((r) => (
          <View key={r.mode} style={styles.reviewCard}>
            <View style={styles.reviewHead}>
              <Ionicons name={MODE_ICON[r.mode]} size={18} color={colors.accent} />
              <Text style={styles.reviewTitle}>{MODE_LABELS[r.mode]}</Text>
            </View>
            {r.lines.length === 0 ? (
              <Text style={styles.reviewEmpty}>Nothing yet: you can add it from the list icon on that tab.</Text>
            ) : (
              r.lines.map((l) => (
                <Text key={l} style={styles.reviewLine}>
                  {l}
                </Text>
              ))
            )}
          </View>
        ))}
        {/* Only lifting has weights to guess; a stretch or cardio plan has nothing to adjust. */}
        {plans && plans.workout.length > 0 ? (
          <Text style={styles.caveat}>
            Starting weights are a deliberately light guess. Adjust them on your first session: FreeFit adds weight
            automatically from there.
          </Text>
        ) : null}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, paddingBottom: spacing.lg },
  progressWrap: { flex: 1, marginRight: spacing.lg },
  content: { paddingBottom: spacing.xl },
  stack: { gap: spacing.md },
  label: { color: colors.text, fontSize: 16, fontWeight: '600', paddingHorizontal: spacing.lg, paddingTop: spacing.xs },

  guide: { alignItems: 'center', gap: spacing.lg, paddingTop: spacing.lg, paddingHorizontal: spacing.lg },
  bigCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    alignSelf: 'stretch',
    height: 60,
    borderRadius: radius.lg,
    backgroundColor: colors.accent,
  },
  bigCtaText: { color: colors.text, fontSize: 18, fontWeight: '700' },
  guideHint: { color: colors.textMuted, fontSize: 14, lineHeight: 20, textAlign: 'center' },

  doneCard: { marginHorizontal: spacing.lg, padding: spacing.lg, borderRadius: radius.lg, backgroundColor: colors.card, gap: spacing.md },
  doneRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  doneTitle: { color: colors.text, fontSize: 17, fontWeight: '700' },
  doneBody: { color: colors.textMuted, fontSize: 15, lineHeight: 21 },
  ghost: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, alignSelf: 'flex-start' },
  ghostText: { color: colors.accent, fontSize: 16, fontWeight: '600' },

  reviewCard: { marginHorizontal: spacing.lg, padding: spacing.md, borderRadius: radius.lg, backgroundColor: colors.card, gap: spacing.xs },
  reviewHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.xs },
  reviewTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
  reviewLine: { color: colors.textMuted, fontSize: 15, lineHeight: 21 },
  reviewEmpty: { color: colors.textMuted, fontSize: 14, fontStyle: 'italic' },
  caveat: { color: colors.textMuted, fontSize: 13, lineHeight: 19, paddingHorizontal: spacing.lg, paddingTop: spacing.xs },

  footer: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    height: 54,
    borderRadius: radius.lg,
    backgroundColor: colors.accent,
  },
  ctaOff: { backgroundColor: colors.card },
  ctaText: { color: colors.text, fontSize: 18, fontWeight: '700' },
  ctaTextOff: { color: colors.textMuted },
  pressed: { opacity: 0.75 },
});
