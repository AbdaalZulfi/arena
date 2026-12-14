import * as Haptics from 'expo-haptics';
import { Check, ChevronLeft, Hourglass } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useSession } from '@/src/core/session/SessionProvider';
import type { MlbbBootstrap } from '@/src/games/mlbb/api';
import { HeroTile } from '@/src/games/mlbb/heroes/HeroTile';
import { useHand, usePickHero } from '@/src/games/mlbb/tournaments/api';
import { colors, fonts, iconStroke, radius, roleLine, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { IconButton } from '@/src/ui/IconButton';
import { roleFill, roleIcon } from '@/src/ui/roleIcons';
import { Text } from '@/src/ui/Text';

type Hero = MlbbBootstrap['heroes'][number];

interface Props {
  leagueId: number;
  boot: MlbbBootstrap;
  seriesId: number;
  roleName: string;
  label: string | null;
  player1Id: number;
  player2Id: number;
  picked1: boolean;
  picked2: boolean;
  onBack: () => void;
}

/**
 * Before a tournament match (user decision 2026-12-14): each player picks one of their own three
 * heroes, blind. Everyone sees who has picked, never what. The match screen opens only once both have.
 * The admin can pick for a player without a login (they can't sign in to do it themselves).
 */
export function PickScreen({ leagueId, boot, seriesId, roleName, label, player1Id, player2Id, picked1, picked2, onBack }: Props) {
  const insets = useSafeAreaInsets();
  const { me } = useSession();
  const isAdmin = me?.role === 'ADMIN';
  const mine = me?.id === player1Id ? player1Id : me?.id === player2Id ? player2Id : null;
  const nameOf = (id: number) => boot.core.members.find((m) => m.userId === id)?.name ?? '?';
  // Your own hand; the admin also tries both players' (the API only answers for one without a login).
  const hand1 = useHand(leagueId, seriesId, player1Id, mine === player1Id || isAdmin);
  const hand2 = useHand(leagueId, seriesId, player2Id, mine === player2Id || isAdmin);
  const role = boot.roles.find((r) => r.name === roleName);
  const RoleIcon = roleIcon(role?.icon);
  const fill = roleFill(roleName, role?.color);
  const hands = [
    { playerId: player1Id, data: hand1.data?.hand ?? null },
    { playerId: player2Id, data: hand2.data?.hand ?? null },
  ].filter((h) => h.data);
  // You play someone without a login: you never see their hand; Arena picks one of their three for them.
  const blindFor = [
    { playerId: player1Id, code: hand1.data?.code, picked: picked1 },
    { playerId: player2Id, code: hand2.data?.code, picked: picked2 },
  ].find((h) => h.code === 'OPPONENT_HAND' && !h.picked);
  const [blindBusy, setBlindBusy] = useState<boolean>(false);
  const pickBlind = async () => {
    if (!blindFor) return;
    setBlindBusy(true);
    setError(await pick(seriesId, null, blindFor.playerId));
    setBlindBusy(false);
  };
  const pick = usePickHero(leagueId);
  const [chosen, setChosen] = useState<Record<number, number>>({});
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const choiceOf = (h: (typeof hands)[number]) => chosen[h.playerId] ?? h.data!.pickedHeroId ?? null;
  // The footer acts on the hand that has an unsaved choice (normally your only one).
  const pending = hands.find((h) => choiceOf(h) !== null && choiceOf(h) !== (h.data!.pickedHeroId ?? null)) ?? hands.find((h) => h.data!.pickedHeroId == null);
  const pendingHero = pending ? boot.heroes.find((x) => x.id === choiceOf(pending)) ?? null : null;
  const lock = async () => {
    if (!pending || !pendingHero) return;
    setBusy(true);
    setError(null);
    const e = await pick(seriesId, pendingHero.id, pending.playerId);
    setBusy(false);
    setError(e);
    if (!e) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top + space.xs, paddingBottom: insets.bottom + space.lg }]}>
      <View style={styles.top}>
        <IconButton icon={ChevronLeft} label="Back" onPress={onBack} />
        <View style={styles.flex}>
          <View style={styles.titleRow}>
            <Text variant="heading" numberOfLines={1} style={styles.noShrink}>
              Pick your hero
            </Text>
            <RoleIcon size={18} strokeWidth={iconStroke} color={roleLine(fill)} />
          </View>
          {label && (
            <Text variant="label" muted numberOfLines={1}>
              {`${label} · ${roleName}`}
            </Text>
          )}
        </View>
      </View>

      <ScrollView style={styles.flex} contentContainerStyle={styles.content}>
        {/* Who has picked: never what. */}
        <View style={styles.board}>
          <Side name={nameOf(player1Id)} picked={picked1} />
          <Text fixed style={styles.vs}>
            VS
          </Text>
          <Side name={nameOf(player2Id)} picked={picked2} />
        </View>

        {hands.map((h) => (
          <Hand
            key={h.playerId}
            boot={boot}
            forOther={h.playerId !== me?.id}
            name={nameOf(h.playerId)}
            heroIds={h.data!.heroIds}
            chosen={choiceOf(h)}
            pickedHeroId={h.data!.pickedHeroId ?? null}
            waitingFor={h.data!.opponentPicked ? null : nameOf(h.playerId === player1Id ? player2Id : player1Id)}
            onChoose={(id) => setChosen((c) => ({ ...c, [h.playerId]: id }))}
          />
        ))}

        {blindFor && (
          <View style={styles.hand}>
            <Text variant="label" muted>
              {`${nameOf(blindFor.playerId)} has no login, and you play them.`}
            </Text>
            <Button title={`Let Arena pick for ${nameOf(blindFor.playerId)}`} kind="quiet" busy={blindBusy} onPress={() => void pickBlind()} />
          </View>
        )}

        {hands.length === 0 && !blindFor && (
          <Text muted style={styles.center}>
            Both players pick their hero. The match opens once they have.
          </Text>
        )}
      </ScrollView>
      {pending && (
        <View style={styles.footer}>
          {error && <Text color={colors.danger}>{error}</Text>}
          <Button title={pendingHero ? `Lock in ${pendingHero.name}` : 'Pick one'} disabled={!pendingHero} busy={busy} onPress={lock} />
        </View>
      )}
    </View>
  );
}

function Side({ name, picked }: { name: string; picked: boolean }) {
  return (
    <View style={styles.side} accessible accessibilityLabel={`${name}, ${picked ? 'picked' : 'not picked yet'}`}>
      <View style={[styles.sideDot, picked ? styles.sideDotOn : styles.sideDotOff]}>
        {picked ? <Check size={18} strokeWidth={3} color={colors.onAccent} /> : <Hourglass size={16} strokeWidth={iconStroke} color={colors.textMuted} />}
      </View>
      <Text fixed style={styles.sideName} numberOfLines={1}>
        {name}
      </Text>
      <Text variant="small" muted>
        {picked ? 'Picked' : 'Not yet'}
      </Text>
    </View>
  );
}

function Hand({
  boot,
  forOther,
  name,
  heroIds,
  chosen,
  pickedHeroId,
  waitingFor,
  onChoose,
}: {
  boot: MlbbBootstrap;
  forOther: boolean;
  name: string;
  heroIds: number[];
  chosen: number | null;
  pickedHeroId: number | null;
  waitingFor: string | null;
  onChoose: (id: number) => void;
}) {
  const { width } = useWindowDimensions();
  const heroes = heroIds.map((id) => boot.heroes.find((h) => h.id === id)).filter((h): h is Hero => !!h);
  const size = Math.min(132, Math.floor((width - space.edge * 2 - space.sm * 2) / 3) - space.sm * 2);
  const picked = heroes.find((h) => h.id === pickedHeroId) ?? null;

  return (
    <View style={styles.hand}>
      <Text variant="label" muted>
        {forOther ? `${name}'s three (no login, you pick)` : 'Your three. Only you see them.'}
      </Text>
      <View style={styles.cards}>
        {heroes.map((hero) => {
          const look = boot.roles.find((r) => r.name === hero.primaryRole);
          const on = hero.id === chosen;
          return (
            <Pressable
              key={hero.id}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={hero.name}
              onPress={() => {
                onChoose(hero.id);
                Haptics.selectionAsync().catch(() => undefined);
              }}
              style={({ pressed }) => [styles.card, on && styles.cardOn, pressed && styles.pressed]}>
              <HeroTile name={hero.name} fill={roleFill(hero.primaryRole, look?.color)} icon={look?.icon} size={size} portraitId={hero.hasPortrait ? hero.id : null} />
              <Text variant="label" numberOfLines={1} style={styles.heroName}>
                {hero.name}
              </Text>
              {on && (
                <View style={styles.tick}>
                  <Check size={14} strokeWidth={3} color={colors.onAccent} />
                </View>
              )}
            </Pressable>
          );
        })}
      </View>
      {picked && chosen === pickedHeroId && (
        <Text muted style={styles.center}>
          {waitingFor ? `${picked.name} locked in. Waiting for ${waitingFor}.` : `${picked.name} locked in.`}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  top: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.sm },
  flex: { flex: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  noShrink: { flexShrink: 0 },
  content: { padding: space.edge, gap: space.section },
  board: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.lg, borderRadius: radius.surface, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  side: { flex: 1, alignItems: 'center', gap: space.xs },
  sideDot: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  sideDotOn: { backgroundColor: colors.accent },
  sideDotOff: { borderWidth: 1.5, borderColor: colors.border, borderStyle: 'dashed' },
  sideName: { fontFamily: fonts.display, fontSize: 28, lineHeight: 30, color: colors.text },
  vs: { fontFamily: fonts.display, fontSize: 30, color: colors.textMuted },
  hand: { gap: space.md },
  cards: { flexDirection: 'row', justifyContent: 'space-between', gap: space.sm },
  card: { flex: 1, alignItems: 'center', gap: space.sm, padding: space.sm, borderRadius: radius.surface, backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.border },
  cardOn: { borderColor: colors.accent },
  pressed: { opacity: 0.85 },
  heroName: { textAlign: 'center' },
  tick: { position: 'absolute', top: space.xs, right: space.xs, width: 22, height: 22, borderRadius: 11, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  center: { textAlign: 'center' },
  footer: { paddingHorizontal: space.edge, paddingTop: space.sm, gap: space.sm },
});
