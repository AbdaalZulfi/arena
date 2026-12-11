import type { LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { useUiScale } from '@/src/theme/scale';
import { colors, iconStroke, radius, space } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

export interface EmptyAction {
  label: string;
  onPress: () => void;
}

interface Props {
  icon: LucideIcon;
  title: string;
  body?: string;
  action?: EmptyAction;
  /** Fill the screen and centre (a whole tab is empty) or sit inline in a list. */
  fill?: boolean;
  /** A shortcut the tab bar already offers (Go to the wheel): hidden on small screens. */
  actionLargeOnly?: boolean;
}

/**
 * An empty or error state (PLAN.md 8): the icon on a round plate with an amber spark for the one
 * accent, a title, one line of why, and the next step as a button when there is one. Sized with the
 * window scale.
 */
export function EmptyState({ icon: Icon, title, body, action, fill, actionLargeOnly }: Props) {
  const s = useUiScale();
  const showAction = action && !(actionLargeOnly && s < 0.9);
  const plate = Math.round(72 * s);
  return (
    <View style={[styles.root, fill && styles.fill]} accessible={!action} accessibilityLabel={[title, body].filter(Boolean).join('. ')}>
      <View style={[styles.plate, { width: plate, height: plate, borderRadius: plate / 2 }]}>
        <Icon size={Math.round(28 * s)} strokeWidth={iconStroke} color={colors.text} />
        <View style={[styles.spark, { top: Math.round(plate * 0.06), right: Math.round(plate * 0.06) }]} />
      </View>
      <Text variant="subheading" style={styles.center}>
        {title}
      </Text>
      {body && (
        <Text muted style={[styles.center, styles.body]}>
          {body}
        </Text>
      )}
      {showAction && action && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={action.label}
          onPress={action.onPress}
          style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
          <Text variant="label" style={styles.actionText}>
            {action.label}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', gap: space.sm, paddingVertical: space.section, paddingHorizontal: space.edge },
  fill: { flex: 1, justifyContent: 'center' },
  plate: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.sm,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.track,
  },
  spark: { position: 'absolute', width: 8, height: 8, borderRadius: 4, backgroundColor: colors.winner },
  center: { textAlign: 'center' },
  body: { maxWidth: 300 },
  action: {
    marginTop: space.sm,
    minHeight: space.touch,
    justifyContent: 'center',
    paddingHorizontal: space.lg,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
  },
  pressed: { backgroundColor: colors.surface },
  actionText: { color: colors.text },
});
