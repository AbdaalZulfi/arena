import { Dice5 } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { showDice, type DiceTrial as Trial } from '@/src/core/dice/host';
import { colors, radius, space, themeName } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { Chip } from '@/src/ui/Chip';
import { Text } from '@/src/ui/Text';

const LANDS: { label: string; mark: Trial['mark'] }[] = [
  { label: 'Anything', mark: null }, { label: '3 skulls', mark: 'skull' }, { label: '3 zeros', mark: 'zero' }, { label: '3 swords', mark: 'swords' },
];
const LOOKS: { label: string; look: Trial['look'] }[] = [{ label: 'Dark', look: 'dark' }, { label: 'Light', look: 'light' }];
const SOUNDS: { label: string; loud: number }[] = [{ label: 'Off', loud: 0 }, { label: 'Quieter', loud: 0.5 }, { label: 'Normal', loud: 1 }];

// What was last chosen, for as long as the app runs: the sheet drops its content when it closes.
let last: Trial = { mark: null, look: themeName, loud: 1 };

/**
 * The admin's place to try the Lucky Lives dice (Settings, Version; owner 2027-01-01: "a place where I can ...
 * change the configurations and test out these designs"): what they land on, in which theme and how loud. It is
 * the same scene as the real roll; nothing chosen here changes a real roll, and nothing is saved.
 */
export function DiceTrial({ onLeave }: { /** The wide pane is a window over the app, so it steps aside first. */ onLeave?: () => void }) {
  const [trial, setTrial] = useState<Trial>(last);
  const change = (some: Partial<Trial>): void => { last = { ...trial, ...some }; setTrial(last); };
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Dice5 size={20} strokeWidth={1.75} color={colors.textMuted} />
        <Text style={styles.flex}>Abdaal-made dice</Text>
        <Text variant="small" muted>Only a test</Text>
      </View>
      <Row label="Lands on">{LANDS.map((o) => <Chip key={o.label} label={o.label} on={trial.mark === o.mark} onPress={() => change({ mark: o.mark })} />)}</Row>
      <Row label="Theme">{LOOKS.map((o) => <Chip key={o.label} label={o.label} on={trial.look === o.look} onPress={() => change({ look: o.look })} />)}</Row>
      <Row label="Sound">{SOUNDS.map((o) => <Chip key={o.label} label={o.label} on={trial.loud === o.loud} onPress={() => change({ loud: o.loud })} />)}</Row>
      <Button
        title="Roll"
        onPress={() => {
          onLeave?.();
          showDice({ title: 'Lucky Lives', lives: null, trial, onDone: () => undefined });
        }}
      />
    </View>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel={label}>
      <Text variant="label" muted>{label}</Text>
      <View style={styles.chips}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.surface, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.bg, padding: space.lg, gap: space.lg },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1 },
  row: { gap: space.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
