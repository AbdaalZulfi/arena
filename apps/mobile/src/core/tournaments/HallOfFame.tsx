import { useRouter } from 'expo-router';
import { Crown, Flame, Skull, Trophy } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';

import { month, type TitleHold, type Tournament } from '@/src/core/tournaments/api';
import { gameModules } from '@/src/games/registry';
import { colors, fonts, iconStroke, radius, space } from '@/src/theme/tokens';
import { EmptyState } from '@/src/ui/EmptyState';
import { Text } from '@/src/ui/Text';

interface Member {
  userId: number;
  name: string;
  active: boolean;
}

interface Props {
  leagueId: number;
  gameId: string | undefined;
  members: Member[];
  holds: TitleHold[];
  tournaments: Tournament[];
}

interface Legend extends Member {
  wins: number;
  holding: number;
  defences: number;
  played: number;
  /** Titles this player lost, newest first: the title and who took it. */
  lost: { title: string; by: number }[];
}

/**
 * The Hall of Fame (user decisions 2026-12-14): it glorifies whoever holds the titles and roasts
 * everyone who doesn't, so they go and take them. The King (most titles won) on top, Royalty (every
 * other player holding a title now), every title as a plaque that names who got robbed, the Hall of
 * Shame for everyone holding nothing now (each with a jab from their record), and the champions.
 * Amber is only for winners.
 */
export function HallOfFame({ leagueId, gameId, members, holds, tournaments }: Props) {
  const router = useRouter();
  const Avatar = gameId ? gameModules[gameId]?.ProfileAvatar : undefined;
  const nameOf = (id: number | null | undefined) => members.find((m) => m.userId === id)?.name ?? 'A player';
  const finished = tournaments.filter((t) => t.status === 'finished');
  const current = holds.filter((h) => !h.until);

  const legends: Legend[] = members
    .filter((m) => m.active)
    .map((m) => ({
      ...m,
      wins: finished.filter((t) => t.championUserId === m.userId).length,
      holding: current.filter((h) => h.userId === m.userId).length,
      defences: holds.filter((h) => h.userId === m.userId).reduce((n, h) => n + h.defences, 0),
      played: finished.filter((t) => t.entries.some((e) => e.userId === m.userId)).length,
      lost: holds
        .filter((h) => h.userId === m.userId && h.until)
        .map((h) => ({ title: h.title, by: holds.find((n) => n.titleId === h.titleId && n.since === h.until && n.userId !== m.userId)?.userId ?? 0 }))
        .reverse(),
    }))
    .sort((a, b) => b.wins - a.wins || b.holding - a.holding || b.defences - a.defences || a.name.localeCompare(b.name));

  if (finished.length === 0) {
    return <EmptyState icon={Trophy} title="The hall is empty" body="Win a tournament and you're the first King." />;
  }

  const king = legends[0]?.wins ? legends[0] : null;
  const contenders = legends.filter((l) => l !== king && l.holding > 0);
  const shamed = legends.filter((l) => l !== king && l.holding === 0);
  const face = (id: number, size: number, dim = false) =>
    Avatar ? (
      <View style={dim && styles.dim}>
        <Avatar leagueId={leagueId} userId={id} name={nameOf(id)} size={size} />
      </View>
    ) : (
      <View style={[styles.stub, { width: size, height: size, borderRadius: size / 2 }, dim && styles.dim]} />
    );

  /**
   * A roast from the record (user decision 2026-12-14: the Hall of Shame is there to humiliate, so
   * people go and take a title). Picked by player so it stays the same between visits.
   */
  const roast = (l: Legend): string => {
    const pick = (lines: string[]) => lines[l.userId % lines.length]!;
    const lastLoss = l.lost[0];
    if (lastLoss && lastLoss.by) {
      const by = nameOf(lastLoss.by);
      return pick([`Dethroned by ${by}. Crying.`, `${by} took your crown.`, `Lost it to ${by}. Painful.`]);
    }
    if (l.wins > 0) return pick(['Used to be somebody.', 'Washed former champ.', 'Former champ, now nobody.']);
    if (l.played > 0) return pick([`${l.played} played, 0 crowns.`, 'Participation award winner.', 'Shows up, loses, goes home.']);
    return pick(['Zero titles. Zero excuses.', "Hasn't even tried. Coward.", 'Professional spectator.']);
  };
  return (
    <View style={styles.root}>
      <Text fixed style={styles.heroTitle} accessibilityRole="header">
        Hall of Fame
      </Text>

      {king && (
        <View style={styles.king} accessible accessibilityLabel={`The King: ${king.name}, ${king.wins} titles won, ${king.defences} defences`}>
          <Svg width="100%" height="100%" style={StyleSheet.absoluteFill} pointerEvents="none">
            <Defs>
              <RadialGradient id="kingGlow" cx="50%" cy="38%" r="60%">
                <Stop offset="0" stopColor="#FBBF24" stopOpacity={0.35} />
                <Stop offset="0.6" stopColor="#F59E0B" stopOpacity={0.08} />
                <Stop offset="1" stopColor="#F59E0B" stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Ellipse cx="50%" cy="38%" rx="60%" ry="55%" fill="url(#kingGlow)" />
          </Svg>
          <Text fixed style={styles.kingLabel}>
            THE KING
          </Text>
          <Crown size={34} strokeWidth={2} color={colors.winner} fill={colors.winner} />
          <View style={styles.kingRing}>{face(king.userId, 96)}</View>
          <Text fixed style={styles.kingName}>
            {king.name}
          </Text>
          <Text fixed style={styles.kingCrowns}>
            {'♛'.repeat(Math.min(king.wins, 6))}
          </Text>
          <View style={styles.kingStats}>
            <Stat value={king.wins} label={king.wins === 1 ? 'title' : 'titles'} />
            <Stat value={king.holding} label="held now" />
            <Stat value={king.defences} label={king.defences === 1 ? 'defence' : 'defences'} />
          </View>
          <Text variant="label" muted>
            Everyone else is chasing.
          </Text>
        </View>
      )}

      {contenders.length > 0 && (
        <View style={styles.section}>
          <View style={styles.shameHead}>
            <Crown size={16} strokeWidth={iconStroke} color={colors.winner} />
            <Text variant="label" color={colors.winner}>
              Royalty
            </Text>
          </View>
          <View style={styles.royals}>
            {contenders.map((l) => {
              const titles = current.filter((h) => h.userId === l.userId);
              return (
                <View key={l.userId} style={styles.royal} accessible
                  accessibilityLabel={`${l.name}, holds ${titles.map((h) => h.title).join(' and ')}${l.defences ? `, ${l.defences} defences` : ''}`}>
                  <View style={styles.royalGlow} pointerEvents="none" />
                  <View style={styles.royalRing}>{face(l.userId, 60)}</View>
                  <Text fixed style={styles.royalName} numberOfLines={1}>
                    {l.name}
                  </Text>
                  <Text fixed style={styles.royalCrowns}>
                    {'♛'.repeat(Math.max(1, Math.min(l.wins, 5)))}
                  </Text>
                  <Text variant="small" muted numberOfLines={2} style={styles.center}>
                    {titles.length === 1 ? `Holds ${titles[0]!.title}` : `Holds ${titles.length} titles`}
                  </Text>
                  {l.defences > 0 && (
                    <View style={styles.defencesSmall}>
                      <Flame size={12} strokeWidth={2.5} color={colors.winner} />
                      <Text variant="small" color={colors.winner}>{`${l.defences}`}</Text>
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        </View>
      )}

      {current.length > 0 && (
        <View style={styles.section}>
          <Text variant="label" muted>
            Titles held now
          </Text>
          {current.map((h) => {
            const before = holds.find((p) => p.titleId === h.titleId && p.until && p.userId !== h.userId);
            return (
              <View key={h.titleId} style={styles.plaque} accessible
                accessibilityLabel={`${h.title}, held by ${nameOf(h.userId)}${before ? `, taken from ${nameOf(before.userId)}` : ''}`}>
                <View style={styles.band} pointerEvents="none" />
                <View style={styles.plaqueTop}>
                  <View style={styles.crownBadge}>
                    <Crown size={14} strokeWidth={2.5} color={colors.onAccent} />
                  </View>
                  <Text variant="small" muted>{`Reigning since ${month(h.since)}`}</Text>
                  {h.defences > 0 && (
                    <View style={styles.defences}>
                      <Flame size={13} strokeWidth={2.5} color={colors.winner} />
                      <Text variant="small" color={colors.winner}>{`${h.defences} ${h.defences === 1 ? 'defence' : 'defences'}`}</Text>
                    </View>
                  )}
                </View>
                <Text fixed style={styles.plaqueTitle} numberOfLines={2}>
                  {h.title}
                </Text>
                <View style={styles.holder}>
                  <View style={styles.holderRing}>{face(h.userId, 44)}</View>
                  <View style={styles.flex}>
                    <Text fixed style={styles.holderName}>{`♛ ${nameOf(h.userId)}`}</Text>
                    <Text variant="small" muted>
                      {before ? `Took it from ${nameOf(before.userId)}.` : 'First to hold it. Come and take it.'}
                    </Text>
                  </View>
                </View>
              </View>
            );
          })}
        </View>
      )}

      {shamed.length > 0 && (
        <View style={styles.section}>
          <View style={styles.shameHead}>
            <Skull size={18} strokeWidth={2} color={colors.danger} />
            <Text fixed style={styles.shameTitle}>
              Hall of Shame
            </Text>
          </View>
          <View style={styles.shame}>
            {shamed.map((l, i) => (
              <View key={l.userId} style={[styles.shameRow, i > 0 && styles.divider]} accessible accessibilityLabel={`${l.name}, no crown. ${roast(l)}`}>
                <View>
                  {face(l.userId, 48, true)}
                  <View style={styles.skullBadge}>
                    <Skull size={12} strokeWidth={2.5} color="#FFFFFF" />
                  </View>
                </View>
                <View style={styles.flex}>
                  <Text fixed style={styles.shameName} numberOfLines={1}>
                    {l.name}
                  </Text>
                  <Text variant="small" muted numberOfLines={1}>
                    {roast(l)}
                  </Text>
                </View>
                <View style={styles.stamp}>
                  <Text fixed style={styles.stampText}>
                    NO CROWN
                  </Text>
                </View>
              </View>
            ))}
          </View>
        </View>
      )}

      <View style={styles.section}>
        <Text variant="label" muted>
          Champions
        </Text>
        <View style={styles.list}>
          {finished.map((t, i) => (
            <Pressable key={t.id} accessibilityRole="button" accessibilityLabel={`${t.title}, won by ${nameOf(t.championUserId)}`}
              onPress={() => router.push(`/tournaments/${t.id}`)} style={({ pressed }) => [styles.wallRow, i > 0 && styles.divider, pressed && styles.pressed]}>
              <View style={styles.trophy}>
                <Trophy size={16} strokeWidth={iconStroke} color={colors.winner} />
              </View>
              <View style={styles.flex}>
                <Text numberOfLines={1}>{t.title}</Text>
                <Text variant="small" muted>{`No. ${finished.length - i} · ${month(t.endedAt ?? t.createdAt)}`}</Text>
              </View>
              <Text variant="label" color={colors.winner}>{`♛ ${nameOf(t.championUserId)}`}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    </View>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <View style={styles.stat}>
      <Text fixed style={styles.statValue}>
        {value}
      </Text>
      <Text variant="small" muted>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.section },
  heroTitle: { fontFamily: fonts.display, fontSize: 56, lineHeight: 58, color: colors.text, letterSpacing: 1.5, textAlign: 'center' },
  king: {
    alignItems: 'center',
    gap: space.sm,
    paddingVertical: space.section,
    paddingHorizontal: space.lg,
    borderRadius: radius.surface,
    borderWidth: 1.5,
    borderColor: colors.winnerEdge,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  kingLabel: { fontFamily: fonts.display, fontSize: 18, lineHeight: 20, letterSpacing: 6, color: colors.winner },
  kingRing: { padding: 4, borderRadius: radius.full, borderWidth: 3, borderColor: colors.winnerEdge },
  kingName: { fontFamily: fonts.display, fontSize: 56, lineHeight: 56, color: colors.winner, letterSpacing: 1 },
  kingCrowns: { fontSize: 24, lineHeight: 28, letterSpacing: 4, color: colors.winner },
  kingStats: { flexDirection: 'row', alignSelf: 'stretch', marginTop: space.sm, paddingTop: space.md, borderTopWidth: 1, borderTopColor: colors.border },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  statValue: { fontFamily: fonts.display, fontSize: 34, lineHeight: 36, color: colors.text },
  stub: { backgroundColor: colors.surfaceRaised },
  dim: { opacity: 0.4 },
  section: { gap: space.sm },
  list: { backgroundColor: colors.surface, borderRadius: radius.surface, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56, paddingHorizontal: space.lg },
  plaque: {
    gap: space.md,
    padding: space.lg,
    paddingTop: space.lg + 6,
    borderRadius: radius.surface,
    borderWidth: 1.5,
    borderColor: colors.winnerEdge,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  band: { position: 'absolute', top: 0, left: 0, right: 0, height: 6, backgroundColor: colors.winnerEdge },
  plaqueTop: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  crownBadge: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.winnerEdge, alignItems: 'center', justifyContent: 'center' },
  defences: { flexDirection: 'row', alignItems: 'center', gap: 3, marginLeft: 'auto', paddingHorizontal: space.sm, paddingVertical: 3, borderRadius: radius.full, backgroundColor: colors.winnerTint },
  plaqueTitle: { fontFamily: fonts.display, fontSize: 44, lineHeight: 44, color: colors.text, letterSpacing: 0.5 },
  holder: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingTop: space.md, borderTopWidth: 1, borderTopColor: colors.border },
  holderRing: { padding: 2, borderRadius: radius.full, borderWidth: 2, borderColor: colors.winnerEdge },
  holderName: { fontFamily: fonts.display, fontSize: 26, lineHeight: 28, color: colors.winner, letterSpacing: 0.5 },
  shameHead: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  royals: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  royal: {
    flexBasis: '47%',
    flexGrow: 1,
    alignItems: 'center',
    gap: space.xs,
    paddingVertical: space.lg,
    paddingHorizontal: space.md,
    borderRadius: radius.surface,
    borderWidth: 1.5,
    borderColor: colors.winnerEdge,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  royalGlow: { position: 'absolute', top: 0, left: 0, right: 0, height: 56, backgroundColor: colors.winnerTint },
  royalRing: { padding: 3, borderRadius: radius.full, borderWidth: 2, borderColor: colors.winnerEdge },
  royalName: { fontFamily: fonts.display, fontSize: 30, lineHeight: 32, color: colors.winner, letterSpacing: 0.5 },
  royalCrowns: { fontSize: 16, lineHeight: 20, letterSpacing: 3, color: colors.winner },
  center: { textAlign: 'center' },
  defencesSmall: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: space.sm, paddingVertical: 2, borderRadius: radius.full, backgroundColor: colors.winnerTint },
  shameTitle: { fontFamily: fonts.display, fontSize: 26, lineHeight: 28, color: colors.danger, letterSpacing: 1 },
  shame: { backgroundColor: colors.surface, borderRadius: radius.surface, overflow: 'hidden' },
  shameRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 72, paddingHorizontal: space.lg },
  skullBadge: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.danger,
    borderWidth: 2,
    borderColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shameName: { fontFamily: fonts.display, fontSize: 26, lineHeight: 28, color: colors.textMuted },
  stamp: { paddingHorizontal: space.sm, paddingVertical: 3, borderRadius: radius.control, backgroundColor: colors.danger, transform: [{ rotate: '-6deg' }] },
  stampText: { fontFamily: fonts.display, fontSize: 14, lineHeight: 16, color: '#FFFFFF', letterSpacing: 1.5 },
  wallRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 60, paddingHorizontal: space.lg },
  trophy: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.winnerTint, alignItems: 'center', justifyContent: 'center' },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  pressed: { backgroundColor: colors.surfaceRaised },
  flex: { flex: 1 },
});
