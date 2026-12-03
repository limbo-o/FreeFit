import { Alert } from 'react-native';
import { alternativesForSlot, manualSwap, type Swap } from '../db/repo/variety';
import type { Measure } from '../domain/measure';
import { showMenu } from './menu';

/**
 * "Swap for a similar one": the close variations of an exercise that the user's kit allows and
 * their plan doesn't already have, best first. Picking one hands back the swap, with the new
 * exercise's starting weight and reps worked out; the caller decides where it goes.
 */
export function offerSwap(current: { exerciseName: string; category: string; measure: Measure }, heaviest: number, apply: (swap: Swap) => void) {
  const options = alternativesForSlot(current);
  if (options.length === 0) {
    Alert.alert('Nothing close enough', `There's no variation of ${current.exerciseName} with your kit that isn't already in your plan.`);
    return;
  }
  showMenu(
    `Swap ${current.exerciseName} for`,
    options.map((o) => ({
      label: o.name,
      onPress: () => {
        const swap = manualSwap(current.exerciseName, heaviest, o.id);
        if (swap) apply(swap);
      },
    })),
  );
}
