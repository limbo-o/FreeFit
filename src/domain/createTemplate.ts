import { Alert, Platform } from 'react-native';
import { addHiitTemplateItem, createHiitTemplate, getHiitItems, getHiitSession, linkHiitSessionToTemplate } from '../db/repo/hiit';
import {
  addStretchTemplateItem,
  createStretchTemplate,
  getStretchItems,
  getStretchSession,
  linkStretchSessionToTemplate,
  updateStretchTemplateItem,
} from '../db/repo/stretches';
import { createTemplate, insertTemplateExercise } from '../db/repo/templates';
import { adoptTemplate, getWorkout, getWorkoutExercises, linkWorkoutToTemplate } from '../db/repo/workouts';

/** Ask for a name (iOS), or fall back to a default that can be renamed in the editor. */
function askName(title: string, message: string, create: (name: string) => void) {
  Alert.alert('Save as a routine?', message, [
    { text: 'Not now', style: 'cancel' },
    {
      text: 'Save',
      onPress: () =>
        Platform.OS === 'ios'
          ? Alert.prompt(
              title,
              'It joins the cycle and today gets linked to it.',
              [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Create', onPress: (name?: string) => create(name ?? '') },
              ],
              'plain-text',
              '',
            )
          : create(''),
    },
  ]);
}

/** Turn a day's stretches into a routine and link the day to it. */
export function offerStretchTemplateFromDay(date: string) {
  const session = getStretchSession(date);
  if (!session || session.templateId !== null) return;
  const items = getStretchItems(session.id);
  if (items.length === 0) return;
  askName('Name this routine', "This day isn't from a routine yet. Save what you've added so it comes round again.", (name) => {
    const templateId = createStretchTemplate(name.trim() || 'New routine');
    for (const item of items) {
      const templateItemId = addStretchTemplateItem(templateId, item.stretchId);
      updateStretchTemplateItem(templateItemId, item.seconds);
      linkStretchSessionToTemplate(session.id, templateId, item.id, templateItemId);
    }
    linkStretchSessionToTemplate(session.id, templateId);
  });
}

/** Turn a day's blocks into a routine and link the day to it. */
export function offerHiitTemplateFromDay(date: string) {
  const session = getHiitSession(date);
  if (!session || session.templateId !== null) return;
  const items = getHiitItems(session.id);
  if (items.length === 0) return;
  askName('Name this routine', "This day isn't from a routine yet. Save what you've added so it comes round again.", (name) => {
    const templateId = createHiitTemplate(name.trim() || 'New routine');
    for (const item of items) {
      const templateItemId = addHiitTemplateItem(templateId, item);
      linkHiitSessionToTemplate(session.id, templateId, item.id, templateItemId);
    }
    linkHiitSessionToTemplate(session.id, templateId);
  });
}

/**
 * Turn what is already logged on a day into a new template and link the day to it, so from then
 * on the day's edits keep it up to date. Asks for a name first (iOS); elsewhere it falls back to
 * a default name that can be edited in the template editor.
 */
export function offerTemplateFromDay(date: string, onCreated?: (templateId: number) => void) {
  const workout = getWorkout(date);
  if (!workout || workout.templateId !== null) return;

  const create = (name: string) => {
    const exercises = getWorkoutExercises(workout.id);
    if (exercises.length === 0) return;
    const templateId = createTemplate(name.trim() || 'New template');
    for (const ex of exercises) {
      const te = insertTemplateExercise(
        templateId,
        ex.exerciseId,
        ex.sets.map((s) => ({ weight: s.weight, reps: s.reps })),
      );
      adoptTemplate(ex.id, te.id, te.setIds);
    }
    linkWorkoutToTemplate(workout.id, templateId);
    onCreated?.(templateId);
  };

  const ask = () =>
    Platform.OS === 'ios'
      ? Alert.prompt('Name this workout', 'It joins the cycle and today gets linked to it.', [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Create', onPress: (name?: string) => create(name ?? '') },
        ], 'plain-text', '')
      : create('New template');

  Alert.alert('Save as a template?', "This day isn't from a template yet. Save what you've added so it comes round again.", [
    { text: 'Not now', style: 'cancel' },
    { text: 'Save', onPress: ask },
  ]);
}
