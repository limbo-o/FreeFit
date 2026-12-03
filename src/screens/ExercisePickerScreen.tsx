import { StyleSheet, View } from 'react-native';
import { ExerciseList } from '../components/ExerciseList';
import { IconButton } from '../components/IconButton';
import { ScreenHeader } from '../components/ScreenHeader';
import { addExerciseToTemplate } from '../db/repo/templates';
import { addExerciseToWorkout, getWorkout, pushExerciseToTemplate } from '../db/repo/workouts';
import { offerTemplateFromDay } from '../domain/createTemplate';
import { lockInSuggestion } from '../domain/lockIn';
import type { RootScreenProps } from '../navigation/types';
import { colors } from '../theme';

/** Modal picker; performs the add itself so no callbacks need to travel through route params. */
export function ExercisePickerScreen({ navigation, route }: RootScreenProps<'ExercisePicker'>) {
  const { target } = route.params;

  const pick = (exerciseId: number) => {
    if (target.kind === 'template') {
      addExerciseToTemplate(target.templateId, exerciseId);
      navigation.goBack();
      return;
    }
    // Adding to today's faded plan makes it the workout first, so the new exercise joins it.
    lockInSuggestion(target.date);
    const weId = addExerciseToWorkout(target.date, exerciseId);
    // A day that came from a template keeps it in step; one that didn't can become a template.
    if (getWorkout(target.date)?.templateId) pushExerciseToTemplate(weId);
    else offerTemplateFromDay(target.date);
    navigation.goBack();
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader
        modal
        left={<IconButton name="close" size={28} onPress={() => navigation.goBack()} accessibilityLabel="close" />}
        title="Choose Exercise"
        right={<IconButton name="add" size={28} onPress={() => navigation.navigate('ExerciseForm', {})} accessibilityLabel="new exercise" />}
      />
      <ExerciseList onPress={(e) => pick(e.id)} onInfo={(e) => navigation.navigate('ExerciseForm', { exerciseId: e.id })} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
});
