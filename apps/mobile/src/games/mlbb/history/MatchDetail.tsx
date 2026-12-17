import { Image } from 'expo-image';
import { useState, useId } from 'react';
import { Pencil, Trash2 } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import type { MlbbBootstrap, MlbbMatch } from '@/src/games/mlbb/api';
import { initials } from '@/src/games/mlbb/heroes/HeroTile';
import { HeroArt } from '@/src/games/mlbb/HeroArt';
import { usePortrait } from '@/src/games/mlbb/heroes/usePortrait';
import { colors, fonts, iconStroke, radius, roleLine, space } from '@/src/theme/tokens';
import { IconButton } from '@/src/ui/IconButton';
import { roleFill, roleIcon } from '@/src/ui/roleIcons';
import { Text } from '@/src/ui/Text';

type Hero = MlbbBootstrap['heroes'][number];

interface Props {
  boot: MlbbBootstrap;
  match: MlbbMatch;
  /** The season's matches, unfiltered: the two players' head-to-head. */
  season: MlbbMatch[];
  nameOf: (id: number) => string;
  /** The top's height: 320 on a desktop, 280 on a tablet. */
  height: number;
  /** Admin: today's swipe actions, as icon buttons (the edit sheet and delete confirm stay as they are). */
  onEdit?: () => void;
  onDelete?: () => void;
}

/**
 * The selected match beside History's list on tablets and desktops (PLAN.md 8, "a list's detail
 * opens beside it"): both heroes big side by side with the kills in Bebas (the winner's amber, the
 * loser's greyed), then the heroes, the round, the two players' head-to-head this season and the
 * match number.
 */
export function MatchDetail({ boot, match: m, season, nameOf, height, onEdit, onDelete }: Props) {
  const heroOf = (id: number | null | undefined) => boot.heroes.find((h) => h.id === id) ?? null;
  const h1 = heroOf(m.character1Id);
  const h2 = heroOf(m.character2Id);
  const role = boot.roles.find((r) => r.name === m.role);
  const RoleIcon = roleIcon(role?.icon);
  const p1Won = m.winnerId === m.player1Id;

  // Their head-to-head this season, leader first: "13–3 to Rauf", or "4–4" when level.
  const between = season.filter(
    (x) => (x.player1Id === m.player1Id && x.player2Id === m.player2Id) || (x.player1Id === m.player2Id && x.player2Id === m.player1Id),
  );
  const wins1 = between.filter((x) => x.winnerId === m.player1Id).length;
  const wins2 = between.length - wins1;
  const headToHead =
    wins1 === wins2 ? `${wins1}–${wins2}` : `${Math.max(wins1, wins2)}–${Math.min(wins1, wins2)} to ${nameOf(wins1 > wins2 ? m.player1Id : m.player2Id)}`;

  const rows: { label: string; value: React.ReactNode; read: string }[] = [
    { label: 'Heroes', value: `${h1?.name ?? 'No hero'} and ${h2?.name ?? 'no hero'}`, read: `${h1?.name ?? 'No hero'} and ${h2?.name ?? 'no hero'}` },
    {
      label: 'Round',
      value: m.role ? (
        <View style={styles.role}>
          <RoleIcon size={18} strokeWidth={iconStroke} color={roleLine(roleFill(m.role, role?.color))} />
          <Text>{m.role}</Text>
        </View>
      ) : (
        'Any'
      ),
      read: m.role ?? 'Any',
    },
    { label: 'This season', value: headToHead, read: headToHead },
  ];

  return (
    <View style={styles.card} accessibilityLabel={`Match ${m.matchNo}`}>
      <View style={[styles.top, { height }]}>
        <Half boot={boot} name={nameOf(m.player1Id)} hero={h1} kills={m.score1} won={p1Won} height={height} />
        <Half boot={boot} name={nameOf(m.player2Id)} hero={h2} kills={m.score2} won={!p1Won} height={height} right />
      </View>
      <View style={styles.body}>
        {rows.map((r) => (
          <View key={r.label} style={styles.row} accessible accessibilityLabel={`${r.label}: ${r.read}`}>
            <Text muted style={styles.flex}>
              {r.label}
            </Text>
            {typeof r.value === 'string' ? (
              <Text numeric numberOfLines={1} style={styles.value}>
                {r.value}
              </Text>
            ) : (
              r.value
            )}
          </View>
        ))}
        {(onEdit || onDelete) && (
          <View style={styles.actions}>
            {onEdit && <IconButton icon={Pencil} label="Edit match" onPress={onEdit} />}
            {onDelete && <IconButton icon={Trash2} label="Delete match" onPress={onDelete} color={colors.danger} />}
          </View>
        )}
      </View>
    </View>
  );
}

/**
 * One player's half: their hero's portrait (greyed and darkened for the loser), fading into the page
 * at the bottom, their name and the kills. Guests get no portraits (PLAN.md 10): the half is the
 * hero's initials, faint, in its role's colour.
 */
function Half({ boot, name, hero, kills, won, height, right }: { boot: MlbbBootstrap; name: string; hero: Hero | null; kills: number; won: boolean; height: number; right?: boolean }) {
  const source = usePortrait(hero?.hasPortrait ? hero.id : null);
  const [w, setW] = useState<number>(0);
  const fill = hero ? roleFill(hero.primaryRole, boot.roles.find((r) => r.name === hero.primaryRole)?.color) : colors.surface;
  const id = `fade${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const big = height >= 300 ? 112 : 96;
  const portrait = source ? (
    <Image source={source} style={[StyleSheet.absoluteFill, !won && styles.lost]} contentFit="cover" contentPosition={{ top: '22%', left: '50%' }} cachePolicy="disk" accessibilityIgnoresInvertColors />
  ) : (
    <View style={[StyleSheet.absoluteFill, styles.plain]}>
      <Text fixed style={[styles.initials, { fontSize: big * 1.3, lineHeight: big * 1.3 }, !won && styles.lost]} color={hero ? roleLine(fill) : colors.track}>
        {hero ? initials(hero.name) : ''}
      </Text>
    </View>
  );
  return (
    <View style={styles.half} onLayout={(e) => setW(e.nativeEvent.layout.width)} accessible accessibilityLabel={`${name}${hero ? ` as ${hero.name}` : ''}, ${kills} kills${won ? ', won' : ''}`}>
      {hero?.hasArt && w > 0 ? (
        // The hero's 500 px painting, faded at its edges (user decision 2026-12-17); the portrait while it
        // loads and for guests, who never get the painting.
        <HeroArt hero={hero} width={w} height={height} centerY={0.3} hold={0.5} fallback={portrait} style={[StyleSheet.absoluteFill, !won && styles.lost]} />
      ) : (
        portrait
      )}
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 10 10">
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0.3" stopColor={colors.bg} stopOpacity={0} />
            <Stop offset="1" stopColor={colors.bg} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={10} height={10} fill={`url(#${id})`} />
      </Svg>
      <View style={[styles.kills, right && styles.killsRight]}>
        <Text fixed numberOfLines={1} style={styles.name}>
          {name}
          {won && <Text fixed style={styles.name} color={colors.winner}>{' ♛'}</Text>}
        </Text>
        <Text fixed numeric style={[styles.count, { fontSize: big, lineHeight: Math.round(big * 0.84) }]} color={won ? colors.winner : colors.textMuted}>
          {kills}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.surface, overflow: 'hidden' },
  top: { flexDirection: 'row' },
  half: { flex: 1, overflow: 'hidden' },
  // The loser's portrait in grey, a step darker.
  lost: { filter: 'grayscale(1) brightness(0.55)' } as object,
  plain: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, paddingBottom: '18%' },
  initials: { fontFamily: fonts.display, textAlign: 'center', opacity: 0.35 },
  kills: { position: 'absolute', left: 24, right: 24, bottom: 10 },
  killsRight: { alignItems: 'flex-end' },
  name: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 22 },
  count: { fontFamily: fonts.display, marginTop: 2 },
  body: { paddingHorizontal: 24, paddingTop: space.sm, paddingBottom: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 48, borderBottomWidth: 1, borderBottomColor: colors.border },
  value: { flexShrink: 1, textAlign: 'right' },
  role: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: space.xs, marginTop: space.md, marginRight: -space.md },
  flex: { flex: 1 },
});
