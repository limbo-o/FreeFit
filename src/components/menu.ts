import { useSyncExternalStore } from 'react';
import { Alert } from 'react-native';

export type MenuOption = {
  label: string;
  onPress: () => void;
  destructive?: boolean;
};

export type MenuState = { title: string; options: MenuOption[] } | null;

/**
 * The app's context menus. They used to be the platform's own: an action sheet on iOS and
 * `Alert` elsewhere, but an Android alert only has room for three buttons, so a longer menu
 * (picking a superset partner, say) silently lost most of its options. Everything now goes
 * through one sheet of our own, drawn by `MenuHost`, so every platform gets the whole list.
 */
let state: MenuState = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function showMenu(title: string, options: MenuOption[]) {
  state = { title, options };
  emit();
}

export function dismissMenu() {
  if (state === null) return;
  state = null;
  emit();
}

export function useMenu(): MenuState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}

/** Yes/no question. This stays a system dialog: it is a decision, not a list of actions. */
export function confirm(title: string, message: string, confirmLabel: string, onConfirm: () => void) {
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: confirmLabel, style: 'destructive', onPress: onConfirm },
  ]);
}
