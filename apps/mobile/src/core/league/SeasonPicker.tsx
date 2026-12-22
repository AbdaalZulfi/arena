import type { components } from '@arena/shared';
import { CalendarRange, Check, ChevronDown, ChevronUp } from 'lucide-react-native';
import { useRef, useState, type ComponentRef } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { colors, iconSize, iconStroke, radius, space } from '@/src/theme/tokens';
import { IconButton } from '@/src/ui/IconButton';
import type { PressState } from '@/src/ui/pressState';
import { Text } from '@/src/ui/Text';

type Season = components['schemas']['SeasonDto'];

interface Props {
  seasons: Season[];
  selectedId: number | null;
  onSelect: (seasonId: number) => void;
}

/** "Season 2" / "Season 1 (ended)", for a header subtitle. */
export function seasonLabel(seasons: Season[], selectedId: number | null): string {
  const s = seasons.find((x) => x.id === selectedId);
  return s ? `${s.name}${s.current ? '' : ' (ended)'}` : '';
}

/** One row a season: its name, whether it's on or over, and a tick on the one on screen. */
function Options({ seasons, selectedId, onSelect }: Props) {
  return seasons.map((s) => (
    <Pressable
      key={s.id}
      accessibilityRole="radio"
      accessibilityState={{ checked: s.id === selectedId }}
      accessibilityLabel={`${s.name}, ${s.current ? 'current' : 'ended'}`}
      onPress={() => onSelect(s.id)}
      style={({ pressed, hovered }: PressState) => [styles.option, (pressed || hovered) && styles.optionOn]}>
      <Text numberOfLines={1} style={styles.flex}>
        {s.name}
      </Text>
      {s.id === selectedId ? (
        <Check size={iconSize.sm} strokeWidth={2.25} color={colors.text} />
      ) : (
        <Text variant="small" muted>
          {s.current ? 'Current' : 'Ended'}
        </Text>
      )}
    </Pressable>
  ));
}

const MENU_WIDTH = 220;

/**
 * Stats' season button in the header (PLAN.md 8.4): a small menu under the button, only once there is more
 * than one season. Core: every game has seasons. (Until 2026-12-22 it was a card across the whole window.)
 */
export function SeasonPicker({ seasons, selectedId, onSelect }: Props) {
  const button = useRef<ComponentRef<typeof View>>(null);
  const { width, height } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const [at, setAt] = useState<{ top: number; right: number } | null>(null);
  const selected = seasons.find((s) => s.id === selectedId);

  if (seasons.length < 2) return null;
  const open = () => button.current?.measureInWindow((x, y, w, h) => setAt({ top: y + h + space.xs, right: Math.max(space.sm, width - x - w) }));
  return (
    <>
      <View ref={button} collapsable={false}>
        <IconButton icon={CalendarRange} label={`${selected?.name ?? 'Season'}, switch season`} onPress={open} />
      </View>
      <Modal visible={at !== null} transparent statusBarTranslucent animationType={reduceMotion ? 'none' : 'fade'} onRequestClose={() => setAt(null)}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => setAt(null)} accessibilityRole="button" accessibilityLabel="Close season menu" />
        {at && (
          <View style={[styles.menu, at, { maxHeight: height - at.top - space.section }]} accessibilityRole="radiogroup">
            <ScrollView>
              <Options seasons={seasons} selectedId={selectedId} onSelect={(id) => { onSelect(id); setAt(null); }} />
            </ScrollView>
          </View>
        )}
      </Modal>
    </>
  );
}

/** The season as a select in History's filters: the one on screen, and the rest open under it. */
export function SeasonSelect({ seasons, selectedId, onSelect }: Props) {
  const [open, setOpen] = useState<boolean>(false);
  const selected = seasons.find((s) => s.id === selectedId);
  const Chevron = open ? ChevronUp : ChevronDown;
  return (
    <View style={styles.select}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`Season: ${selected?.name ?? 'none'}`}
        onPress={() => setOpen(!open)}
        style={({ pressed }) => [styles.option, pressed && styles.optionOn]}>
        <Text numberOfLines={1} style={styles.flex}>
          {seasonLabel(seasons, selectedId)}
        </Text>
        <Chevron size={iconSize.sm} strokeWidth={iconStroke} color={colors.textMuted} />
      </Pressable>
      {open && (
        <View style={styles.list} accessibilityRole="radiogroup">
          <Options seasons={seasons} selectedId={selectedId} onSelect={(id) => { onSelect(id); setOpen(false); }} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  option: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 48, paddingHorizontal: space.md },
  optionOn: { backgroundColor: colors.surfaceRaised },
  menu: {
    position: 'absolute',
    width: MENU_WIDTH,
    backgroundColor: colors.surface,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    boxShadow: '0 8px 24px rgba(0, 0, 0, 0.18)',
  },
  select: { borderRadius: radius.control, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  list: { borderTopWidth: 1, borderTopColor: colors.border },
  flex: { flex: 1 },
});
