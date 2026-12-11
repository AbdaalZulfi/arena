import {
  form,
  formatKd,
  formatWinPct,
  headToHeadPairs,
  hotStreak,
  leader,
  mostPickedHeroes,
  seasonBestStreak,
  signatureHero,
  standings,
  winRateByRole,
  type StatsMatch,
} from '@arena/shared';
import { Flame } from 'lucide-react-native';
import { useMemo, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { SeasonPicker } from '@/src/core/league/SeasonPicker';
import { useMlbbBootstrap, useSeasonMatches } from '@/src/games/mlbb/api';
import { HeroTile } from '@/src/games/mlbb/heroes/HeroTile';
import type { ModuleScreenProps } from '@/src/games/registry';
import { colors, fonts, iconSize, iconStroke, radius, roleLine, series, space } from '@/src/theme/tokens';
import { roleFill, roleIcon } from '@/src/ui/roleIcons';
import { StateView } from '@/src/ui/StateView';
import { Text } from '@/src/ui/Text';
import { useToast } from '@/src/ui/Toast';

/** A streak of one win isn't a streak. */
const MIN_STREAK = 2;

/**
 * MLBB Stats (PLAN.md 8.4), a calm read of one season: standings with form, hot streak, head to
 * head, win % by role and most picked heroes. Text stays text / textMuted; series colours only on
 * marks. Tapping a mark shows its exact numbers. Nothing animates, so Reduce Motion has nothing to stop.
 */
export function StatsScreen({ leagueId }: ModuleScreenProps) {
  const boot = useMlbbBootstrap(leagueId);
  const toast = useToast();
  const [seasonId, setSeasonId] = useState<number | null>(null);
  const selectedSeason = seasonId ?? boot.data?.core.season?.id ?? null;
  const season = useSeasonMatches(leagueId, boot.data, selectedSeason);

  const stats = useMemo(() => {
    const data = boot.data;
    if (!data || !season.matches) return null;
    const matches: StatsMatch[] = season.matches.map((m) => ({
      ...m,
      role: m.role ?? null,
      character1Id: m.character1Id ?? null,
      character2Id: m.character2Id ?? null,
    }));
    const members = [...data.core.members].filter((m) => m.active).sort((a, b) => a.sortOrder - b.sortOrder);
    const ids = members.map((m) => m.userId);
    const heroNames = new Map(data.heroes.map((h) => [h.id, h.name]));
    const rows = standings(matches, ids);
    return {
      matches,
      members,
      ids,
      heroNames,
      rows,
      top: leader(rows),
      hot: hotStreak(matches, ids),
      best: seasonBestStreak(matches, ids),
      pairs: headToHeadPairs(matches, ids).filter((p) => p.played > 0),
      byRole: new Map(ids.map((id) => [id, winRateByRole(matches, id)])),
      heroes: mostPickedHeroes(matches, heroNames, 8),
    };
  }, [boot.data, season.matches]);

  if (boot.isPending) return <StateView loading />;
  if (!boot.data) return <StateView message="Couldn't load the league." />;
  const data = boot.data;
  const nameOf = (id: number) => data.core.members.find((m) => m.userId === id)?.name ?? '?';
  const colourOf = (id: number) => series[Math.max(0, stats?.ids.indexOf(id) ?? 0) % series.length]!;
  const tell = (message: string) => toast.show({ message });

  return (
    <ScrollView contentContainerStyle={styles.root}>
      <View>
        <Text variant="title">Stats</Text>
        <SeasonPicker seasons={data.core.seasons} selectedId={selectedSeason ?? 0} onSelect={setSeasonId} />
      </View>

      {!stats ? (
        <StateView loading />
      ) : stats.matches.length === 0 ? (
        <Text muted>No matches this season yet.</Text>
      ) : (
        <>
          <Section title="Standings">
            {stats.rows.map((r, i) => {
              const strip = form(stats.matches, r.userId, 10);
              const sig = signatureHero(stats.matches, r.userId, stats.heroNames);
              const isLeader = stats.top?.userId === r.userId;
              const extra = [sig ? `Plays ${stats.heroNames.get(sig.characterId)} most` : null, r.played ? `K/D ${formatKd(r.kills, r.deaths)}` : null]
                .filter(Boolean)
                .join(' · ');
              return (
                <View key={r.userId} style={[styles.standing, i > 0 && styles.divider]}>
                  <Text variant="subheading" numeric muted style={styles.rank}>
                    {i + 1}
                  </Text>
                  <View style={styles.flex}>
                    <View style={styles.line}>
                      <Text variant="subheading" style={styles.flex} numberOfLines={1}>
                        {nameOf(r.userId)}
                        {isLeader ? <Text color={colors.winner}> ♛</Text> : null}
                      </Text>
                      <Text numeric>
                        {r.wins}–{r.losses}
                      </Text>
                      <Text numeric muted style={styles.pct}>
                        {formatWinPct(r.wins, r.played)}
                      </Text>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`${nameOf(r.userId)}'s last ${strip.length}: ${strip.filter((x) => x === 'W').length} wins, ${strip.filter((x) => x === 'L').length} losses`}
                      onPress={() =>
                        tell(`${nameOf(r.userId)}, last ${strip.length}: ${strip.join(' ')} (oldest first).`)
                      }
                      style={styles.form}>
                      {Array.from({ length: 10 }, (_, k) => {
                        const res = strip[k];
                        return (
                          <View
                            key={k}
                            style={[styles.formCell, res === 'W' ? styles.formWin : res === 'L' ? styles.formLoss : styles.formEmpty]}
                          />
                        );
                      })}
                    </Pressable>
                    {extra ? (
                      <Text variant="small" muted numberOfLines={1}>
                        {extra}
                      </Text>
                    ) : null}
                  </View>
                </View>
              );
            })}
          </Section>

          {stats.hot && stats.hot.count >= MIN_STREAK && (
            <Section title="Hot streak">
              <View style={styles.pad}>
                <View style={styles.line}>
                  <Flame size={iconSize.md} strokeWidth={iconStroke} color={colors.winner} />
                  <Text variant="subheading" style={styles.flex}>
                    {nameOf(stats.hot.userId)} has won {stats.hot.count} in a row
                  </Text>
                </View>
                {stats.best && (
                  <Text variant="small" muted>
                    Season best: {nameOf(stats.best.userId)}, {stats.best.count} wins
                  </Text>
                )}
              </View>
            </Section>
          )}

          {stats.pairs.length > 0 && (
            <Section title="Head to head">
              {stats.pairs.map((p, i) => (
                <Pressable
                  key={`${p.aId}-${p.bId}`}
                  accessibilityRole="button"
                  accessibilityLabel={`${nameOf(p.aId)} ${p.aWins}, ${nameOf(p.bId)} ${p.bWins}, ${p.played} matches`}
                  onPress={() =>
                    tell(`${nameOf(p.aId)} ${p.aWins}–${p.bWins} ${nameOf(p.bId)} over ${p.played} matches.`)
                  }
                  style={[styles.pad, i > 0 && styles.divider]}>
                  <View style={styles.line}>
                    <Text style={styles.flex} numberOfLines={1}>
                      {nameOf(p.aId)}
                    </Text>
                    <Text numeric style={styles.bold}>
                      {p.aWins}
                    </Text>
                    <Text muted>–</Text>
                    <Text numeric style={styles.bold}>
                      {p.bWins}
                    </Text>
                    <Text style={[styles.flex, styles.right]} numberOfLines={1}>
                      {nameOf(p.bId)}
                    </Text>
                  </View>
                  <View style={styles.split}>
                    <View style={{ flex: p.aWins, backgroundColor: colourOf(p.aId) }} />
                    <View style={{ flex: p.bWins, backgroundColor: colourOf(p.bId) }} />
                  </View>
                </Pressable>
              ))}
            </Section>
          )}

          <Section title="Win % by role">
            <View style={[styles.grid, styles.gridHead]}>
              <View style={styles.roleCol} />
              {stats.members.map((m) => (
                <View key={m.userId} style={styles.cellCol}>
                  <View style={[styles.dot, { backgroundColor: colourOf(m.userId) }]} />
                  <Text variant="small" muted numberOfLines={1}>
                    {m.name}
                  </Text>
                </View>
              ))}
            </View>
            {data.roles
              .filter((r) => r.active)
              .map((role) => {
                const Icon = roleIcon(role.icon);
                return (
                  <View key={role.id} style={[styles.grid, styles.divider]}>
                    <View style={[styles.roleCol, styles.line]}>
                      <Icon size={iconSize.sm} strokeWidth={iconStroke} color={roleLine(roleFill(role.name, role.color))} />
                      <Text variant="label" numberOfLines={1} style={styles.flex}>
                        {role.name}
                      </Text>
                    </View>
                    {stats.members.map((m) => {
                      const rec = stats.byRole.get(m.userId)?.get(role.name);
                      if (!rec || rec.played === 0) return <View key={m.userId} style={styles.cellCol} />;
                      const rate = rec.wins / rec.played;
                      return (
                        <Pressable
                          key={m.userId}
                          accessibilityRole="button"
                          accessibilityLabel={`${m.name}, ${role.name}: ${rec.wins} wins in ${rec.played}`}
                          onPress={() => tell(`${m.name} as ${role.name}: ${rec.wins} of ${rec.played} won.`)}
                          style={[styles.cellCol, styles.cell, { backgroundColor: `rgba(251,191,36,${(0.04 + rate * 0.3).toFixed(2)})` }]}>
                          <Text variant="label" numeric>
                            {Math.round(rate * 100)}%
                          </Text>
                          <Text variant="small" numeric muted>
                            ({rec.played})
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                );
              })}
          </Section>

          {stats.heroes.length > 0 && (
            <Section title="Most picked heroes">
              {stats.heroes.map((h, i) => {
                const hero = data.heroes.find((x) => x.id === h.characterId);
                const role = data.roles.find((r) => r.name === hero?.primaryRole);
                const max = stats.heroes[0]!.picks;
                const name = hero?.name ?? '?';
                return (
                  <Pressable
                    key={h.characterId}
                    accessibilityRole="button"
                    accessibilityLabel={`${name}: ${h.picks} picks, ${h.wins} wins`}
                    onPress={() => tell(`${name}: ${h.picks} picks, ${h.wins} won, ${h.picks - h.wins} lost.`)}
                    style={[styles.heroRow, i > 0 && styles.divider]}>
                    <HeroTile name={name} fill={roleFill(hero?.primaryRole ?? '', role?.color)} icon={role?.icon} size={32} />
                    <View style={styles.flex}>
                      <View style={styles.line}>
                        <Text variant="label" style={styles.flex} numberOfLines={1}>
                          {name}
                        </Text>
                        <Text variant="small" numeric muted>
                          {h.picks} {h.picks === 1 ? 'pick' : 'picks'}
                        </Text>
                      </View>
                      <View style={styles.barTrack}>
                        <View style={[styles.bar, { width: `${(h.picks / max) * 100}%` }]}>
                          <View style={{ flex: h.wins, backgroundColor: colors.winner }} />
                          <View style={{ flex: h.picks - h.wins, backgroundColor: colors.track }} />
                        </View>
                      </View>
                    </View>
                  </Pressable>
                );
              })}
            </Section>
          )}
        </>
      )}
    </ScrollView>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="label" muted accessibilityRole="header">
        {title}
      </Text>
      <View style={styles.card}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { padding: space.edge, paddingBottom: space.section, gap: space.lg },
  section: { gap: space.sm },
  card: { backgroundColor: colors.surface, borderRadius: radius.surface, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  pad: { padding: space.lg, gap: space.sm },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  flex: { flex: 1 },
  right: { textAlign: 'right' },
  bold: { fontFamily: fonts.bold },
  standing: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, padding: space.lg },
  rank: { width: 16 },
  pct: { width: 56, textAlign: 'right' },
  form: { flexDirection: 'row', gap: 3, paddingVertical: space.sm },
  formCell: { flex: 1, height: 6, borderRadius: 2 },
  formWin: { backgroundColor: colors.winner },
  formLoss: { backgroundColor: colors.track },
  formEmpty: { borderWidth: 1, borderColor: colors.border },
  split: { flexDirection: 'row', height: 4, borderRadius: 2, overflow: 'hidden', gap: 2 },
  grid: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.md, minHeight: 48, gap: space.xs },
  gridHead: { minHeight: 40 },
  roleCol: { width: 104 },
  cellCol: { flex: 1, alignItems: 'center', gap: 2 },
  cell: { paddingVertical: space.xs, borderRadius: radius.control },
  dot: { width: 6, height: 6, borderRadius: 3 },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.md },
  barTrack: { height: 6, marginTop: space.xs },
  bar: { flexDirection: 'row', height: 6, borderRadius: 3, overflow: 'hidden' },
});
