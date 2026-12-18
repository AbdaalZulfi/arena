import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { useMlbbBootstrap } from '@/src/games/mlbb/api';
import { HeroPickerSheet } from '@/src/games/mlbb/heroes/HeroPickerSheet';
import { BannedHeroes } from '@/src/games/mlbb/tournaments/BannedHeroes';
import { space } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

/**
 * Bans on the new-tournament page (user decision 2026-12-14): banned heroes as avatars, a + avatar
 * that opens the hero picker, tap a banned one to unban. Shown through the module registry. The game's
 * own bans (owner 2026-12-18) come first and can't be taken off; the server puts them on every tournament.
 */
export function BanPicker({ leagueId, value, onChange }: { leagueId: number; value: number[]; onChange: (ids: number[]) => void }) {
  const boot = useMlbbBootstrap(leagueId);
  const picker = useRef<BottomSheetModal>(null);
  const heroes = useMemo(() => boot.data?.heroes ?? [], [boot.data]);
  const standing = useMemo(() => boot.data?.standingBanIds ?? [], [boot.data]);
  const chosen = useMemo(() => value.filter((id) => !standing.includes(id)), [value, standing]);
  const choices = useMemo(() => heroes.filter((h) => !value.includes(h.id) && !standing.includes(h.id)), [heroes, value, standing]);
  if (!boot.data) return null;

  return (
    <View style={styles.root}>
      <Text variant="label" muted>
        Bans
      </Text>
      <BannedHeroes
        heroIds={[...standing, ...chosen]}
        locked={standing}
        heroes={heroes}
        roles={boot.data.roles}
        onRemove={(id) => onChange(value.filter((x) => x !== id))}
        onAdd={() => picker.current?.present()}
      />
      <HeroPickerSheet
        ref={picker}
        heroes={choices}
        roles={boot.data.roles}
        roundRole={null}
        playerName=""
        title="Ban a hero"
        subtitle="Never dealt in this tournament"
        selectedId={null}
        onPick={(hero) => onChange([...value, hero.id])}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.sm },
});
