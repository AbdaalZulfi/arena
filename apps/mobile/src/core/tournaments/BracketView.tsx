import { useRouter } from 'expo-router';
import { Crown, Play } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { playable, table, type Series, type Tournament } from '@/src/core/tournaments/api';
import { colors, fonts, iconStroke, radius, roleLine, space } from '@/src/theme/tokens';
import { roleFill, roleIcon } from '@/src/ui/roleIcons';
import { Text } from '@/src/ui/Text';

export interface RoleLook {
  name: string;
  color?: string | null;
  icon?: string | null;
}

interface Props {
  tournament: Tournament;
  leagueId: number;
  nameOf: (id: number | null | undefined) => string;
  roles: RoleLook[];
  /** Who may press Play on a series: its two players and the admin. */
  myId: number | null;
  isAdmin: boolean;
}

/**
 * The bracket (PLAN.md 8.7). Round robin: the table and each round's games, then a decider if the
 * top two finish level. The Climb: the qualifier table and games, then the ladder drawn from the
 * bottom rung up to the crown. Every playable series has a Play button that opens Face-off.
 */
export function BracketView({ tournament: t, leagueId, nameOf, roles, myId, isAdmin }: Props) {
  const climb = t.format === 'climb';
  const groupStage = climb ? 'qualifier' : 'round_robin';
  const groupSeries = t.series.filter((s) => s.stage === groupStage);
  const rounds = [...new Set(groupSeries.map((s) => s.round))];
  const rungs = t.series.filter((s) => s.stage === 'climb');
  const decider = t.series.find((s) => s.stage === 'decider');
  const rows = table(t, [groupStage]);
  const props = { t, leagueId, nameOf, roles, myId, isAdmin };

  return (
    <View style={styles.root}>
      {climb && rungs.length > 0 && (
        <View style={styles.section}>
          <Text variant="label" muted>
            The Climb · best of 3 each
          </Text>
          <View style={styles.crownRow}>
            <Crown size={20} strokeWidth={iconStroke} color={t.championUserId ? colors.winner : colors.textMuted} />
            <Text variant="label" color={t.championUserId ? colors.winner : colors.textMuted}>
              {t.championUserId ? `♛ ${nameOf(t.championUserId)}` : 'The crown'}
            </Text>
          </View>
          {[...rungs].reverse().map((s, i) => (
            <SeriesCard
              key={s.id}
              series={s}
              heading={i === 0 ? (rungs.length === 1 ? 'The final' : `Rung ${rungs.length} · the final`) : `Rung ${rungs.length - i}`}
              note={s.headStart2 > 0 ? 'Seed 1 waits here and starts 1–0 up.' : s.player1Id == null ? (i === rungs.length - 1 ? 'Waiting for the qualifier.' : 'Waiting for the rung below.') : undefined}
              {...props}
            />
          ))}
        </View>
      )}

      {decider && (
        <View style={styles.section}>
          <Text variant="label" muted>
            Decider · the top two finished level
          </Text>
          <SeriesCard series={decider} heading="One game for the title" {...props} />
        </View>
      )}

      {groupSeries.length > 0 && (
        <View style={styles.section}>
          <Text variant="label" muted>
            {climb ? 'Qualifier · sets the seeds' : 'Table'}
          </Text>
          <View style={styles.card}>
            {rows.map((r, i) => (
              <View key={r.userId} style={[styles.tableRow, i > 0 && styles.divider]} accessible accessibilityLabel={`${i + 1}, ${nameOf(r.userId)}, ${r.wins} wins, ${r.losses} losses`}>
                <Text fixed style={styles.pos}>
                  {i + 1}
                </Text>
                <Text style={styles.flex}>{nameOf(r.userId)}</Text>
                <Text numeric muted>{`${r.wins}–${r.losses}`}</Text>
              </View>
            ))}
          </View>
          {rounds.map((round) => {
            const games = groupSeries.filter((s) => s.round === round);
            return (
              <View key={round} style={styles.round}>
                <RoleHeading role={games[0]?.role ?? null} roles={roles} label={`Round ${round}`} />
                <View style={styles.card}>
                  {games.map((s, i) => (
                    <GameRow key={s.id} series={s} divider={i > 0} {...props} />
                  ))}
                </View>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

interface ItemProps {
  t: Tournament;
  leagueId: number;
  nameOf: (id: number | null | undefined) => string;
  roles: RoleLook[];
  myId: number | null;
  isAdmin: boolean;
}

function RoleHeading({ role, roles, label }: { role: string | null; roles: RoleLook[]; label: string }) {
  const look = roles.find((r) => r.name.toLowerCase() === role?.toLowerCase());
  const Icon = roleIcon(look?.icon);
  const fill = roleFill(role ?? '', look?.color);
  return (
    <View style={styles.roleHeading}>
      {role && (
        <View style={[styles.roleDot, { backgroundColor: fill }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Icon size={12} strokeWidth={2.5} color="#FFFFFF" />
        </View>
      )}
      <Text variant="small" color={role ? roleLine(fill) : colors.textMuted}>
        {role ? `${label} · ${role}` : label}
      </Text>
    </View>
  );
}

/** Opens Face-off for a series, with its players and role filled in. */
function usePlay(leagueId: number) {
  const router = useRouter();
  return (s: Series) =>
    router.push({
      pathname: '/face-off',
      params: { leagueId: String(leagueId), role: s.role ?? '', left: String(s.player1Id), right: String(s.player2Id), series: String(s.id) },
    });
}

function canPlay({ t, myId, isAdmin }: ItemProps, s: Series): boolean {
  return playable(t, s) && s.role != null && (isAdmin || (myId !== null && (s.player1Id === myId || s.player2Id === myId)));
}

/** One single-game series in a round: "A vs B", the winner, or Play. */
function GameRow({ series: s, divider, ...p }: ItemProps & { series: Series; divider: boolean }) {
  const play = usePlay(p.leagueId);
  const a = p.nameOf(s.player1Id);
  const b = p.nameOf(s.player2Id);
  const result = s.winnerId != null ? `${p.nameOf(s.winnerId)} won` : null;
  return (
    <View style={[styles.game, divider && styles.divider]}>
      <Text style={styles.flex} numberOfLines={1}>
        <Text style={s.winnerId === s.player1Id ? styles.won : undefined}>{a}</Text>
        <Text muted>{'  vs  '}</Text>
        <Text style={s.winnerId === s.player2Id ? styles.won : undefined}>{b}</Text>
      </Text>
      {result ? (
        <Text variant="small" muted>
          {result}
        </Text>
      ) : canPlay(p, s) ? (
        <PlayButton label={`Play ${a} vs ${b}`} onPress={() => play(s)} />
      ) : null}
    </View>
  );
}

/** A best-of series (a ladder rung or the decider), with both players' wins. */
function SeriesCard({ series: s, heading, note, ...p }: ItemProps & { series: Series; heading: string; note?: string }) {
  const play = usePlay(p.leagueId);
  const side = (id: number | null | undefined, wins: number) => (
    <View style={styles.side}>
      <Text style={[styles.flex, s.winnerId != null && s.winnerId === id ? styles.won : undefined]} muted={id == null} numberOfLines={1}>
        {id == null ? 'To be decided' : p.nameOf(id)}
      </Text>
      <Text fixed style={styles.wins}>
        {id == null ? '' : String(wins)}
      </Text>
    </View>
  );
  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <Text variant="label" style={styles.flex}>
          {heading}
        </Text>
        <RoleHeading role={s.role ?? null} roles={p.roles} label={s.winsNeeded > 1 ? `First to ${s.winsNeeded}` : 'One game'} />
      </View>
      <View style={styles.sides}>
        {side(s.player1Id, s.wins1)}
        {side(s.player2Id, s.wins2)}
      </View>
      {(note || canPlay(p, s)) && (
        <View style={styles.cardFoot}>
          {note ? (
            <Text variant="small" muted style={styles.flex}>
              {note}
            </Text>
          ) : (
            <View style={styles.flex} />
          )}
          {canPlay(p, s) && <PlayButton label={`Play ${heading}`} onPress={() => play(s)} />}
        </View>
      )}
    </View>
  );
}

function PlayButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6} style={({ pressed }) => [styles.play, pressed && styles.pressed]}>
      <Play size={14} strokeWidth={2.5} color={colors.onAccent} fill={colors.onAccent} />
      <Text variant="label" color={colors.onAccent}>
        Play
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.section },
  section: { gap: space.sm },
  round: { gap: space.xs, marginTop: space.sm },
  card: { backgroundColor: colors.surface, borderRadius: radius.surface, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  flex: { flex: 1 },
  tableRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 44, paddingHorizontal: space.lg },
  pos: { width: 16, fontFamily: fonts.display, fontSize: 22, color: colors.textMuted },
  game: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 48, paddingHorizontal: space.lg },
  won: { fontFamily: fonts.bold },
  roleHeading: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  roleDot: { width: 18, height: 18, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  crownRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.xs, paddingVertical: space.xs },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.lg, paddingTop: space.md },
  sides: { paddingHorizontal: space.lg, paddingVertical: space.sm, gap: space.xs },
  side: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 32 },
  wins: { fontFamily: fonts.display, fontSize: 26, color: colors.text, minWidth: 18, textAlign: 'right' },
  cardFoot: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.lg, paddingBottom: space.md },
  play: { flexDirection: 'row', alignItems: 'center', gap: space.xs, height: 32, paddingHorizontal: space.md, borderRadius: radius.full, backgroundColor: colors.accent },
  pressed: { opacity: 0.8 },
});
