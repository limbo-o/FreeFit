import { useIsFocused } from '@react-navigation/native';
import { createContext, ReactNode, useContext, useEffect, useRef } from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';
import type { TipId } from '../domain/tips';
import { registerTarget, unregisterTarget, WINDOW_SCOPE } from '../state/tips';

/** Set by `TipScope` on a modal screen, so its controls are measured and pointed at in there. */
export const TipScopeContext = createContext(WINDOW_SCOPE);

/**
 * Marks a control a first-run tip can point at. It only counts while its screen is the one in
 * front (screens behind a tab or a pushed screen stay mounted), and `enabled` lets a list mark
 * just its first row.
 */
export function TipTarget({ id, enabled = true, style, children }: { id: TipId; enabled?: boolean; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const ref = useRef<View>(null);
  const focused = useIsFocused();
  const scope = useContext(TipScopeContext);
  useEffect(() => {
    const view = ref.current;
    if (!enabled || !focused || !view) return;
    registerTarget(id, view, scope);
    return () => unregisterTarget(id, view, scope);
  }, [id, enabled, focused, scope]);
  return (
    <View ref={ref} collapsable={false} style={style}>
      {children}
    </View>
  );
}
