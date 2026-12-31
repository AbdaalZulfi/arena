import { ChevronDown, Check } from 'lucide-react-native';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useLeague } from '@/src/core/league/LeagueProvider';
import { STAGE_INK, useHeaderSlotValue } from '@/src/core/shell/HeaderSlot';
import { gameModules } from '@/src/games/registry';
import { useLayout } from '@/src/theme/layout';
import { colors, iconSize, iconStroke, radius, space } from '@/src/theme/tokens';
import { Mark } from '@/src/ui/Mark';
import { Text } from '@/src/ui/Text';

/**
 * On tablets and desktops it shows the page's title instead (`title`). Slim header: the Arena mark and the league name, with an optional subtitle and actions from the
 * screen in view (HeaderSlot). With more than one league the name opens a switcher. No sync dot; the
 * profile lives on Settings (PLAN.md 8). `stage`: the page under it is a dark stage (Play's dice table), so the
 * header is see-through and pale on it; `hidden`: it steps out while the stage has the whole screen.
 */
export function Header({ title, stage, hidden }: { title?: string; stage?: boolean; hidden?: boolean } = {}) {
  const insets = useSafeAreaInsets();
  const { leagues, current } = useLeague();
  const [open, setOpen] = useState<boolean>(false);
  // Big screens show the page's title here; the league and its switcher are in the side panel.
  const canSwitch = leagues.length > 1 && !title;
  const slot = useHeaderSlotValue();
  const { gutter } = useLayout();
  // What's on now, once its cards are put away: the game's icon that brings them back, before the page's own actions.
  const LiveIcon = current ? gameModules[current.gameId]?.LiveIcon : undefined;
  const still = useReducedMotion();
  const out = useAnimatedStyle(() => ({ opacity: withTiming(hidden ? 0 : 1, { duration: still ? 0 : 200 }) }), [hidden, still]);

  return (
    <Animated.View pointerEvents={hidden ? 'none' : 'auto'} style={[styles.root, { paddingTop: insets.top + space.sm }, title ? [styles.wide, { paddingHorizontal: gutter }] : null, stage && styles.onStage, out]}>
      {!title && <Mark size={24} onDark={stage} />}
      <Pressable
        accessibilityRole={title ? 'header' : canSwitch ? 'button' : 'text'}
        accessibilityLabel={title ?? (canSwitch ? `League ${current?.name ?? ''}, switch league` : current?.name)}
        disabled={!canSwitch}
        onPress={() => setOpen(true)}
        style={styles.league}>
        <View style={styles.titles}>
          <View style={styles.nameLine}>
            <Text variant={title ? 'heading' : 'subheading'} numberOfLines={1} color={stage ? STAGE_INK.pale : undefined}>
              {title ?? current?.name ?? 'Arena'}
            </Text>
            {canSwitch && <ChevronDown size={iconSize.sm} strokeWidth={iconStroke} color={stage ? STAGE_INK.grey : colors.textMuted} />}
          </View>
          {slot?.subtitle ? (
            <Text variant="small" muted numeric numberOfLines={1} color={stage ? STAGE_INK.grey : undefined}>
              {slot.subtitle}
            </Text>
          ) : null}
        </View>
      </Pressable>
      <View style={styles.actions}>
        {current && LiveIcon && <LiveIcon leagueId={current.id} color={stage ? STAGE_INK.pale : undefined} />}
        {slot?.actions}
      </View>

      <LeagueSwitcher open={open} onClose={() => setOpen(false)} top={insets.top + 56} />
    </Animated.View>
  );
}

/** The leagues to switch between, under the header (phones) or beside the side panel's league (big screens). */
export function LeagueSwitcher({ open, onClose, top }: { open: boolean; onClose: () => void; top: number }) {
  const { leagues, current, select } = useLeague();
  const reduceMotion = useReducedMotion();
  return (
    <Modal visible={open} transparent animationType={reduceMotion ? 'none' : 'fade'} onRequestClose={onClose}>
      <View style={styles.scrim}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close league switcher" />
        <View style={[styles.sheet, { marginTop: top }]}>
          {leagues.map((l, i) => (
            <Pressable
              key={l.id}
              accessibilityRole="button"
              accessibilityState={{ selected: l.id === current?.id }}
              onPress={() => {
                select(l.id);
                onClose();
              }}
              style={[styles.option, i > 0 && styles.divider]}>
              <Text style={styles.flex}>{l.name}</Text>
              {l.id === current?.id && <Check size={iconSize.md} strokeWidth={iconStroke} color={colors.text} />}
            </Pressable>
          ))}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.edge,
    paddingBottom: space.sm,
    backgroundColor: colors.bg,
  },
  onStage: { backgroundColor: 'transparent' },
  /** Tablets and desktops: the page's title; the league is in the side panel. */
  // Big screens: the page's own gutter (useLayout), so the title lines up with the page under it.
  wide: { paddingTop: 20, paddingBottom: 4 },
  league: { flex: 1, flexDirection: 'row', alignItems: 'center', minHeight: space.touch },
  titles: { flexShrink: 1 },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  actions: { flexDirection: 'row', alignItems: 'center', marginRight: -space.sm },
  scrim: { flex: 1, backgroundColor: colors.scrim, paddingHorizontal: space.edge },
  sheet: { backgroundColor: colors.surface, borderRadius: radius.surface, borderWidth: 1, borderColor: colors.border },
  option: { flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingHorizontal: space.lg },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  flex: { flex: 1 },
});
