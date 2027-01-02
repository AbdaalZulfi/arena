import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useWorn } from '@/src/core/tags/api';
import { Emblem } from '@/src/core/tags/Tag';

/**
 * A player's name with the emblem of the tag they wear right after it (owner 2027-01-02: "I can have this kind
 * of logo there, when my name ends", "all over the place"). Around the name's Text; nothing is added when they
 * wear none. `before`: the emblem comes first, for a name set against the right edge. `middle`: centred.
 */
export function Worn({ userId, size, before, middle, children }: { userId: number | null | undefined; size: number; before?: boolean; middle?: boolean; children: ReactNode }) {
  const tag = useWorn(userId ?? undefined);
  if (!tag) return children;
  const emblem = <Emblem tag={tag.key} size={size} />;
  return (
    <View style={[styles.row, middle && styles.middle]}>
      {before && emblem}
      <View style={styles.name}>{children}</View>
      {!before && emblem}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '100%' },
  middle: { justifyContent: 'center' },
  name: { flexShrink: 1 },
});
