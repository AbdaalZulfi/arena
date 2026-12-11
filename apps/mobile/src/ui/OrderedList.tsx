import { ChevronDown, ChevronUp, Plus, RotateCcw, X } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { colors, fonts, radius, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { IconButton } from '@/src/ui/IconButton';
import { Text } from '@/src/ui/Text';

export interface OrderedItem {
  key: string;
  name: string;
  active: boolean;
  leading?: ReactNode;
}

interface Props<T extends OrderedItem> {
  items: T[];
  onChange: (items: T[]) => void;
  /** Builds a new item from the typed name. */
  create: (name: string) => T;
  addPlaceholder: string;
  noun: string;
  dirty: boolean;
  saving: boolean;
  onSave: () => void;
  error?: string | null;
}

/**
 * An editable, ordered list for Settings (players, roles; PLAN.md 8.6): arrows to reorder (precise,
 * and they work with a screen reader), x to remove (kept as inactive, so old matches keep their
 * names), restore to bring one back, a field to add one, and one "Save changes".
 */
export function OrderedList<T extends OrderedItem>({ items, onChange, create, addPlaceholder, noun, dirty, saving, onSave, error }: Props<T>) {
  const [name, setName] = useState<string>('');
  const live = items.filter((i) => i.active);
  const removed = items.filter((i) => !i.active);

  const move = (key: string, by: -1 | 1) => {
    const order = live.map((i) => i.key);
    const at = order.indexOf(key);
    const to = at + by;
    if (to < 0 || to >= order.length) return;
    [order[at], order[to]] = [order[to]!, order[at]!];
    onChange([...order.map((k) => live.find((i) => i.key === k)!), ...removed]);
  };
  const setActive = (key: string, active: boolean) => {
    const next = items.map((i) => (i.key === key ? { ...i, active } : i));
    onChange([...next.filter((i) => i.active), ...next.filter((i) => !i.active)]);
  };
  const add = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const existing = items.find((i) => i.name.toLowerCase() === trimmed.toLowerCase());
    if (existing) {
      if (!existing.active) setActive(existing.key, true);
    } else {
      onChange([...live, create(trimmed), ...removed]);
    }
    setName('');
  };

  return (
    <View>
      {live.map((item, i) => (
        <View key={item.key} style={[styles.row, i > 0 && styles.divider]}>
          {item.leading}
          <Text style={styles.flex} numberOfLines={1}>
            {item.name}
          </Text>
          <IconButton icon={ChevronUp} label={`Move ${item.name} up`} disabled={i === 0} onPress={() => move(item.key, -1)} />
          <IconButton icon={ChevronDown} label={`Move ${item.name} down`} disabled={i === live.length - 1} onPress={() => move(item.key, 1)} />
          <IconButton icon={X} label={`Remove ${item.name}`} color={colors.textMuted} onPress={() => setActive(item.key, false)} />
        </View>
      ))}
      {removed.map((item) => (
        <View key={item.key} style={[styles.row, styles.divider]}>
          {item.leading}
          <Text style={styles.flex} muted numberOfLines={1}>
            {item.name} (removed)
          </Text>
          <IconButton icon={RotateCcw} label={`Bring back ${item.name}`} color={colors.textMuted} onPress={() => setActive(item.key, true)} />
        </View>
      ))}
      <View style={[styles.row, styles.divider]}>
        <TextInput
          value={name}
          onChangeText={setName}
          onSubmitEditing={add}
          placeholder={addPlaceholder}
          placeholderTextColor={colors.placeholder}
          accessibilityLabel={`New ${noun}`}
          returnKeyType="done"
          style={styles.input}
        />
        <IconButton icon={Plus} label={`Add ${noun}`} onPress={add} />
      </View>
      {(dirty || error) && (
        <View style={styles.footer}>
          {error && <Text color={colors.danger}>{error}</Text>}
          {dirty && <Button title="Save changes" onPress={onSave} busy={saving} />}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 52, paddingLeft: space.lg, paddingRight: space.sm },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  flex: { flex: 1, marginLeft: space.xs },
  input: { flex: 1, minHeight: 44, color: colors.text, fontFamily: fonts.regular, fontSize: 15, marginLeft: space.xs, outlineWidth: 0 },
  footer: { padding: space.lg, gap: space.sm, borderTopWidth: 1, borderTopColor: colors.border, borderRadius: radius.surface },
});
