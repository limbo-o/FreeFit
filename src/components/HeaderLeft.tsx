import { useNavigation } from '@react-navigation/native';
import { StyleSheet, View } from 'react-native';
import { tipDone } from '../state/tips';
import { spacing } from '../theme';
import { IconButton } from './IconButton';
import { TipTarget } from './TipTarget';

/** The top left of every day screen: this tab's plans, and friends beside them. */
export function HeaderLeft({ onPlans, plansLabel }: { onPlans: () => void; plansLabel: string }) {
  const navigation = useNavigation();
  return (
    <View style={styles.row}>
      <TipTarget id="plans">
        <IconButton
          name="list"
          size={26}
          onPress={() => {
            tipDone('plans');
            onPlans();
          }}
          accessibilityLabel={plansLabel}
        />
      </TipTarget>
      <TipTarget id="social">
        <IconButton
          name="people"
          size={25}
          onPress={() => {
            tipDone('social');
            navigation.navigate('Social');
          }}
          accessibilityLabel="friends"
        />
      </TipTarget>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
});
