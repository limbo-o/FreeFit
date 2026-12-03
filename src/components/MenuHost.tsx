import { useEffect, useRef } from 'react';
import { Animated, Easing, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FullWindowOverlay } from 'react-native-screens';
import { dismissMenu, useMenu, type MenuOption } from './menu';
import { colors, radius, spacing } from '../theme';

/**
 * The one context menu, on every platform: a sheet that slides up from the bottom with the
 * whole list of options, a red one for anything destructive, and Cancel underneath. Mounted
 * once near the root; `showMenu` decides what it holds.
 *
 * On iOS it is drawn in a `FullWindowOverlay`, not a React Native `Modal`. A `Modal` is presented
 * from the root view controller, and iOS quietly refuses that while a modal screen (Calendar,
 * a form) is already up: the menu never appeared, yet it counted as open, so from then on no
 * menu anywhere in the app would show until it was restarted. The overlay sits above every
 * native modal. Android keeps `Modal`, which is a window of its own there and handles Back.
 */
export function MenuHost() {
  const menu = useMenu();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const slide = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // Only animate on the way in; a swap between two menus keeps the sheet where it is.
    if (!menu) return;
    slide.setValue(0);
    Animated.timing(slide, { toValue: 1, duration: 180, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  }, [menu === null, slide]);

  if (!menu) return null;

  /**
   * Close first, then run the action: an option that opens another menu (choosing a superset
   * partner) simply refills this sheet instead of fighting a dismissal.
   */
  const choose = (option: MenuOption) => {
    dismissMenu();
    option.onPress();
  };

  const sheet = (
    <>
      <Animated.View style={[styles.backdrop, { opacity: slide }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={dismissMenu} accessibilityLabel="close menu" />
      </Animated.View>
      <Animated.View
        style={[
          styles.wrap,
          {
            paddingBottom: Math.max(insets.bottom, spacing.md),
            opacity: slide,
            transform: [{ translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) }],
          },
        ]}
        pointerEvents="box-none"
      >
        <View style={styles.group}>
          {menu.title ? (
            <View style={styles.titleRow}>
              <Text style={styles.title}>{menu.title}</Text>
            </View>
          ) : null}
          <ScrollView style={{ maxHeight: height * 0.5 }} bounces={false}>
            {menu.options.map((option, i) => (
              <Pressable
                key={`${option.label}-${i}`}
                onPress={() => choose(option)}
                accessibilityRole="button"
                style={({ pressed }) => [styles.option, (i > 0 || menu.title) && styles.divider, pressed && styles.pressed]}
              >
                <Text style={[styles.optionText, option.destructive && styles.destructive]} numberOfLines={2}>
                  {option.label}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
        <Pressable onPress={dismissMenu} accessibilityRole="button" style={({ pressed }) => [styles.group, styles.cancel, pressed && styles.pressed]}>
          <Text style={styles.cancelText}>Cancel</Text>
        </Pressable>
      </Animated.View>
    </>
  );

  if (Platform.OS === 'ios') {
    return <FullWindowOverlay unstable_accessibilityContainerViewIsModal>{sheet}</FullWindowOverlay>;
  }
  return (
    <Modal transparent visible animationType="fade" onRequestClose={dismissMenu} statusBarTranslucent>
      {sheet}
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)' },
  wrap: { position: 'absolute', left: spacing.sm, right: spacing.sm, bottom: 0, gap: spacing.sm },
  group: { backgroundColor: colors.card, borderRadius: radius.md + 2, overflow: 'hidden' },
  titleRow: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  title: { color: colors.textMuted, fontSize: 13, textAlign: 'center' },
  option: { minHeight: 56, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  optionText: { color: colors.accent, fontSize: 19, textAlign: 'center' },
  destructive: { color: colors.red },
  pressed: { backgroundColor: colors.cardHeader },
  cancel: { minHeight: 56, alignItems: 'center', justifyContent: 'center' },
  cancelText: { color: colors.accent, fontSize: 19, fontWeight: '700' },
});
