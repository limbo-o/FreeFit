import { useNavigation } from '@react-navigation/native';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { IconButton } from '../components/IconButton';
import { ScreenHeader } from '../components/ScreenHeader';
import { colors, radius, spacing } from '../theme';

/**
 * Credits for the artwork the app ships. The exercise drawings are CC BY-SA 4.0, which asks for
 * the creator, a link to the licence and a note of what was changed, so this screen is a licence
 * obligation rather than a nicety. It is reachable from the templates list's menu.
 */

type Credit = {
  what: string;
  who: string;
  licence: string;
  url: string;
  changes?: string;
};

const CREDITS: Credit[] = [
  {
    what: 'Exercise drawings',
    who: 'Workout Guide by Bryl Lim, whose pose artwork derives from Everkinetic',
    licence: 'CC BY-SA 4.0',
    url: 'https://creativecommons.org/licenses/by-sa/4.0/',
    changes:
      'The first animation frame of each exercise was taken, its path pulled out of the SVG wrapper, its coordinates rounded, and its colour changed to suit a dark screen. The drawings and these changes to them stay under CC BY-SA 4.0.',
  },
  {
    what: 'Body maps',
    who: 'react-native-body-highlighter by ELABBASSI Hicham',
    licence: 'MIT',
    url: 'https://github.com/HichamELBSI/react-native-body-highlighter',
    changes: 'Used as published, recoloured through the props it provides.',
  },
  {
    what: 'Welcome photographs',
    who: 'StockSnap and rawpixel, found through Openverse',
    licence: 'CC0 / public domain',
    url: 'https://creativecommons.org/publicdomain/zero/1.0/',
    changes: 'Cropped to portrait and compressed.',
  },
];

export function AboutScreen() {
  const navigation = useNavigation();
  return (
    <View style={styles.screen}>
      <ScreenHeader
        modal
        left={<IconButton name="close" size={28} onPress={() => navigation.goBack()} accessibilityLabel="close" />}
        title="About"
      />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.intro}>
          FreeFit keeps your training on this phone. No login and no adverts. The only thing that ever leaves it is
          what you choose to share with friends: your name, your username and your weekly numbers, and you can delete
          that at any time. The artwork it ships with was made by other people, under the licences below.
        </Text>
        {CREDITS.map((c) => (
          <View key={c.what} style={styles.card}>
            <Text style={styles.what}>{c.what}</Text>
            <Text style={styles.who}>{c.who}</Text>
            <Pressable onPress={() => Linking.openURL(c.url).catch(() => {})} accessibilityRole="link">
              <Text style={styles.licence}>{c.licence}</Text>
            </Pressable>
            {c.changes ? <Text style={styles.changes}>{c.changes}</Text> : null}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl * 2 },
  intro: { color: colors.textMuted, fontSize: 15, lineHeight: 21, paddingHorizontal: spacing.xs },
  card: { backgroundColor: colors.card, borderRadius: radius.md, padding: spacing.md, gap: spacing.xs },
  what: { color: colors.text, fontSize: 17, fontWeight: '700' },
  who: { color: colors.textMuted, fontSize: 15, lineHeight: 21 },
  licence: { color: colors.accent, fontSize: 15, fontWeight: '600', paddingVertical: 2 },
  changes: { color: colors.textMuted, fontSize: 13, lineHeight: 19, fontStyle: 'italic' },
});
