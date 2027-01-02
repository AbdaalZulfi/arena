import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { Check, ChevronLeft } from 'lucide-react-native';
import { useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLayout } from '@/src/theme/layout';
import { colors, fonts, radius, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { IconButton } from '@/src/ui/IconButton';
import { Sheet } from '@/src/ui/Sheet';
import { Text } from '@/src/ui/Text';

/** One thing to wear: a tag or a border. */
export interface Prize {
  key: string;
  name: string;
  /** The group it stands in, and the heading's colour. */
  group?: { name: string; colour: string };
  picture: (size: number) => ReactNode;
  /** One line: what you do to get it. */
  how: string;
  /** How far you got. */
  best?: string;
  /** You have it, so a tap wears it. */
  mine: boolean;
  on: boolean;
  wear: () => void;
}

/**
 * Everything there is to wear, on a page of its own (owner 2027-01-02: "you list them out, I can just click on
 * one, and then tick appears"). It is only yours: nobody else's faces or numbers ("not something I am gonna be
 * competing with my friends with"). On top, how you look now. Tap one you have and it gets the tick. Tap one
 * you don't, or hold any, and a sheet shows it big with how to get it ("click any symbol, long press it, and it
 * brings me the bottom sheet on how to obtain it"). Tags and Borders are both this page.
 */
export function Collection({ title, preview, prizes }: { title: string; preview: ReactNode; prizes: Prize[] }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { gutter, wide } = useLayout();
  const sheet = useRef<BottomSheetModal>(null);
  const [asked, setAsked] = useState<string | null>(null);
  const about = prizes.find((p) => p.key === asked);
  const tell = (key: string) => {
    setAsked(key);
    sheet.current?.present();
  };
  const { width } = useWindowDimensions();
  const room = Math.min(640, width - gutter * 2);
  const groups: { name?: string; colour?: string; list: Prize[] }[] = [];
  for (const p of prizes) {
    const last = groups[groups.length - 1];
    if (last && last.name === p.group?.name) last.list.push(p);
    else groups.push({ ...p.group, list: [p] });
  }

  return (
    <View style={styles.screen}>
    <ScrollView contentContainerStyle={{ paddingTop: insets.top + space.sm, paddingBottom: insets.bottom + space.section * 2, paddingHorizontal: gutter }}>
      <View style={styles.page}>
        <View style={styles.back}>
          <IconButton icon={ChevronLeft} label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/profile'))} />
        </View>
        <Text fixed accessibilityRole="header" style={styles.title}>{title}</Text>
        <View style={styles.preview}>{preview}</View>
        {groups.map((g, n) => {
          // Four to a row in a group, or three where four would leave one alone; the borders, in no group, three.
          const across = g.name ? (g.list.length % 4 === 1 ? 3 : 4) : wide ? 5 : 3;
          const size = Math.min(PICTURE, Math.floor(room / across) - 8);
          return (
          <View key={g.name ?? n} style={styles.group}>
            {g.name && <Text fixed accessibilityRole="header" style={styles.groupName} color={g.colour}>{g.name}</Text>}
            <View style={styles.row}>
              {g.list.map((p) => <Cell key={p.key} prize={p} size={size} width={`${100 / across}%`} onPress={() => (p.mine ? p.wear() : tell(p.key))} onHold={() => tell(p.key)} />)}
            </View>
          </View>
          );
        })}
      </View>
    </ScrollView>
      <Sheet ref={sheet} title={about?.name ?? title} hideHeader>
        {about && (
          <View style={styles.about}>
            {about.picture(184)}
            <View style={styles.words}>
              <Text fixed accessibilityRole="header" style={styles.aboutName}>{about.name}</Text>
              {about.group && <Text fixed style={styles.aboutGroup} color={about.group.colour}>{about.group.name}</Text>}
            </View>
            <View style={styles.words}>
              <Text style={styles.center}>{about.how}</Text>
              {about.best && <Text variant="small" muted style={styles.center}>{about.best}</Text>}
            </View>
            {about.mine && (
              <View style={styles.wear}>
                <Button title={about.on ? 'Take off' : 'Wear'} kind={about.on ? 'quiet' : 'primary'} onPress={() => { about.wear(); sheet.current?.dismiss(); }} />
              </View>
            )}
          </View>
        )}
      </Sheet>
    </View>
  );
}

const PICTURE = 88;

function Cell({ prize: p, size, width, onPress, onHold }: { prize: Prize; size: number; width: `${number}%`; onPress: () => void; onHold: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: p.on }} accessibilityLabel={`${p.name}${p.mine ? (p.on ? ', wearing' : '') : `. ${p.how}`}`}
      accessibilityActions={[{ name: 'longpress', label: 'How to get it' }]} onAccessibilityAction={onHold}
      onPress={onPress} delayLongPress={350}
      onLongPress={() => {
        if (Platform.OS !== 'web') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onHold();
      }}
      style={({ pressed }) => [styles.cell, { width }, pressed && styles.pressed]}>
      <View style={!p.mine && styles.locked}>{p.picture(size)}</View>
      {p.on && (
        <Animated.View entering={ZoomIn.duration(160)} style={[styles.tick, { top: size - 24, marginLeft: size / 2 - 26 }]}>
          <Check size={15} strokeWidth={3.5} color={colors.onAccent} />
        </Animated.View>
      )}
      <Text variant="small" numberOfLines={1} color={p.mine ? colors.text : colors.textMuted} style={p.on && styles.bold}>{p.name}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  page: { width: '100%', maxWidth: 640, alignSelf: 'center' },
  back: { marginLeft: -10, alignSelf: 'flex-start' },
  title: { fontFamily: fonts.display, fontSize: 44, lineHeight: 46, paddingTop: 4, letterSpacing: 0.5, color: colors.text },
  preview: { alignItems: 'center', justifyContent: 'center', marginTop: space.section, marginBottom: space.sm },
  group: { marginTop: space.section },
  groupName: { fontFamily: fonts.display, fontSize: 22, lineHeight: 24, letterSpacing: 0.6, marginBottom: space.md },
  row: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space.lg },
  cell: { alignItems: 'center', gap: 6 },
  pressed: { opacity: 0.75 },
  locked: { opacity: 0.36 },
  tick: { position: 'absolute', left: '50%', width: 28, height: 28, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent, borderWidth: 2, borderColor: colors.bg },
  bold: { fontFamily: fonts.bold },
  about: { alignItems: 'center', gap: space.lg, paddingTop: space.md },
  words: { alignItems: 'center', gap: 2 },
  aboutName: { fontFamily: fonts.display, fontSize: 44, lineHeight: 46, paddingTop: 4, letterSpacing: 0.5, color: colors.text },
  aboutGroup: { fontFamily: fonts.display, fontSize: 20, lineHeight: 22, letterSpacing: 0.6 },
  wear: { alignSelf: 'stretch', marginTop: space.sm },
  center: { textAlign: 'center' },
});
