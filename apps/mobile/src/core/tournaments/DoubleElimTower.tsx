import { ordinal } from '@arena/shared';
import { ChevronRight } from 'lucide-react-native';
import { Fragment } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';

import { seriesLabel, signed, type Series, type TableRow, type Tournament } from '@/src/core/tournaments/api';
import { Poster, POSTER_H, type FaceOf } from '@/src/core/tournaments/Poster';
import type { RoleLook } from '@/src/core/tournaments/RoundsView';
import { Flowing, Sky, Throne, THRONE_H, useFlow, WonLine } from '@/src/core/tournaments/Throne';
import { colors, fonts, iconStroke, radius, space } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

/** From the throne down to the grand final: the line up, with who's coming on it. */
const TO_THRONE = 56;
/** Above every other poster: room for who's coming. */
const BAND = 44;
const SECTION_H = 40;
const CAMP_H = 158;

/** Where a side of a knockout series comes from. */
type Feed = { seed: number } | { won: Series } | { lost: Series };

/** The knockout's series by what they are (matches TournamentEngine.generateDoubleElimination). */
interface Shape {
  grand?: Series;
  upperFinal?: Series;
  /** One with three seeds, two with four. */
  semis: Series[];
  lowerFinal?: Series;
  /** Lower round 1: only with four seeds. */
  lowerFirst: Series[];
}

function shapeOf(t: Tournament): Shape {
  const of = (stage: string) => t.series.filter((s) => s.stage === stage).sort((a, b) => a.round - b.round || a.slot - b.slot);
  const upper = of('upper');
  const lower = of('lower');
  return {
    grand: of('grand')[0],
    upperFinal: upper[upper.length - 1],
    semis: upper.slice(0, -1),
    lowerFinal: lower[lower.length - 1],
    lowerFirst: lower.slice(0, -1),
  };
}

/**
 * Who goes where (TournamentEngine.progressDoubleElimination): 4 seeds: semis 1v4 and 2v3, their winners
 * meet in the upper final and their losers in lower round 1; the upper final's loser meets that winner in
 * the lower final. 3 seeds: semi 2v3, upper final 1 v the semi winner, lower final the two who lost.
 * The grand final: upper final winner v lower final winner.
 */
function feedsOf({ grand, upperFinal: uf, semis, lowerFinal: lf, lowerFirst }: Shape): Map<number, [Feed, Feed]> {
  const feeds = new Map<number, [Feed, Feed]>();
  if (!grand || !uf || !lf) return feeds;
  const [s1, s2] = semis;
  const l1 = lowerFirst[0];
  if (s1 && s2 && l1) {
    feeds.set(s1.id, [{ seed: 1 }, { seed: 4 }]);
    feeds.set(s2.id, [{ seed: 2 }, { seed: 3 }]);
    feeds.set(uf.id, [{ won: s1 }, { won: s2 }]);
    feeds.set(l1.id, [{ lost: s1 }, { lost: s2 }]);
    feeds.set(lf.id, [{ lost: uf }, { won: l1 }]);
  } else if (s1) {
    feeds.set(s1.id, [{ seed: 2 }, { seed: 3 }]);
    feeds.set(uf.id, [{ seed: 1 }, { won: s1 }]);
    feeds.set(lf.id, [{ lost: s1 }, { lost: uf }]);
  }
  feeds.set(grand.id, [{ won: uf }, { won: lf }]);
  return feeds;
}

/**
 * Double elimination as a tower (user decision 2026-12-17, like The Climb): the throne, the grand final
 * under it, the upper bracket (its final over its semis), the lower bracket (its final over round 1), and
 * the group stage's table at the bottom, which seeds it all. Over a poster still waiting for a player:
 * who's coming, by name when it can say (whoever holds that seed right now, or the two who could win
 * through), else where from ("Upper final loser"). It all follows the results.
 */
export function DoubleElimTower({ tournament: t, rows, leagueId, nameOf, scoreLabel, roles, face: Face, live, myId, onMatch, onTable, width: column }: {
  tournament: Tournament;
  /** The group stage's table, first to last. */
  rows: TableRow[];
  leagueId: number;
  nameOf: (id: number | null | undefined) => string;
  scoreLabel: string;
  roles: RoleLook[];
  face?: FaceOf;
  /** Series being played right now. */
  live: number[];
  myId: number | null;
  /** Opens a finished match. */
  onMatch?: (s: Series) => void;
  onTable: () => void;
  /** How wide to draw it (tablets and desktops: its column); phones: the window less its edges. */
  width?: number;
}) {
  const screen = useWindowDimensions().width;
  const W = column ?? screen - space.edge * 2;
  const { flow, still } = useFlow();
  const champion = t.championUserId;

  const shape = shapeOf(t);
  const feeds = feedsOf(shape);
  const group = t.series.filter((s) => s.stage === 'group');
  const played = group.filter((s) => s.winnerId != null).length;
  const started = played > 0;
  const seeded = group.length > 0 && played === group.length;
  const seeds = shape.semis.length > 1 ? 4 : 3;
  const name = (s: Series) => seriesLabel(t, s);

  // Who's coming, by name when it can say.
  const holder = (n: number) => (started && !seeded ? rows[n - 1]?.userId : undefined);
  const named = (id: number | null | undefined, f: Feed): string | null => {
    if (id != null) return nameOf(id);
    const h = 'seed' in f ? holder(f.seed) : undefined;
    return h != null ? nameOf(h) : null;
  };
  const coming = (f: Feed): string => {
    if ('seed' in f) {
      const h = holder(f.seed);
      return h != null ? `${nameOf(h)} (${ordinal(f.seed)} now)` : `${ordinal(f.seed)} place`;
    }
    if ('lost' in f) return `${name(f.lost)} loser`;
    const x = f.won;
    const from = feeds.get(x.id);
    const [a, b] = from ? [named(x.player1Id, from[0]), named(x.player2Id, from[1])] : [null, null];
    return a && b ? `${a} or ${b}` : `${name(x)} winner`;
  };
  const caption = (s: Series): string | null => {
    const f = feeds.get(s.id);
    if (!f || (s.player1Id != null && s.player2Id != null)) return null;
    const side = (id: number | null | undefined, feed: Feed) => (id != null ? nameOf(id) : coming(feed));
    return `${side(s.player1Id, f[0])} vs ${side(s.player2Id, f[1])}`;
  };

  // From the top: throne, grand final, upper bracket, lower bracket, group stage.
  const posters: { s: Series; top: number; band: number }[] = [];
  const sections: { title: string; note: string; top: number }[] = [];
  let y = THRONE_H + TO_THRONE;
  const grandTop = y;
  if (shape.grand) {
    posters.push({ s: shape.grand, top: y, band: TO_THRONE });
    y += POSTER_H;
  }
  const brackets = [
    { title: 'Upper bracket', note: 'Lose and you drop to the lower bracket', list: [shape.upperFinal, ...shape.semis] },
    { title: 'Lower bracket', note: "Lose again and you're out", list: [shape.lowerFinal, ...shape.lowerFirst] },
  ];
  for (const b of brackets) {
    const list = b.list.filter((s): s is Series => s !== undefined);
    if (list.length === 0) continue;
    sections.push({ title: b.title, note: b.note, top: y });
    y += SECTION_H;
    for (const s of list) {
      y += BAND;
      posters.push({ s, top: y, band: BAND });
      y += POSTER_H;
    }
  }
  const hasCamp = group.length > 0;
  const campTop = y + BAND;
  const height = hasCamp ? campTop + CAMP_H : y;
  const campers = rows.slice(0, seeds);
  const spine = shape.grand ? `M${W / 2} ${grandTop} V${THRONE_H - 6}` : null;
  const anyPlayed = t.series.some((s) => s.winnerId != null);

  return (
    <View style={{ height }}>
      <Sky width={W} height={height} won={!!champion}>
        {spine && (champion
          ? <WonLine d={spine} flow={flow} delay={still ? null : 250} />
          : <Flowing d={spine} flow={flow} color={colors.text} width={2.5} />)}
      </Sky>

      <Throne t={t} leagueId={leagueId} nameOf={nameOf} face={Face} note={anyPlayed ? undefined : "Lose two series and you're out."} />

      {sections.map((x) => (
        <View key={x.title} accessibilityRole="header" style={[styles.section, { top: x.top }]}>
          <Text variant="label">{x.title}</Text>
          <Text variant="small" muted numberOfLines={1} style={styles.flex}>{x.note}</Text>
        </View>
      ))}

      {posters.map(({ s, top, band }) => {
        const text = caption(s);
        return (
          <Fragment key={s.id}>
            {text && (
              <View style={[styles.band, { top: top - band, height: band }]}>
                <Text variant="small" style={styles.coming} numberOfLines={1}>{text}</Text>
              </View>
            )}
            <View style={[styles.at, { top }]}>
              <Poster t={t} series={s} width={W} leagueId={leagueId} nameOf={nameOf} scoreLabel={scoreLabel} roles={roles} face={Face} live={live.includes(s.id)}
                onPress={onMatch && s.winnerId != null ? () => onMatch(s) : undefined} />
            </View>
          </Fragment>
        );
      })}

      {hasCamp && (
        <Pressable accessibilityRole="button" accessibilityLabel={`Group stage, ${played} of ${group.length} played. See the table`}
          onPress={onTable} style={({ pressed }) => [styles.camp, { top: campTop, width: W }, !seeded && t.status === 'live' && styles.campNow, pressed && styles.pressed]}>
          <View style={styles.campers}>
            {campers.map((c, i) => (
              <View key={c.userId} style={styles.camper}>
                <View>
                  {Face && <View style={[styles.ring, c.userId === myId && styles.ringMine]}><Face leagueId={leagueId} userId={c.userId} name={nameOf(c.userId)} size={48} /></View>}
                  {started && <View style={styles.place}><Text fixed style={styles.placeNo}>{i + 1}</Text></View>}
                </View>
                <Text fixed style={styles.camperName} numberOfLines={1}>{nameOf(c.userId)}</Text>
                <Text variant="small" muted numeric>{`${c.wins}–${c.losses}${started ? ` · ${signed(c.scored - c.conceded)}` : ''}`}</Text>
              </View>
            ))}
          </View>
          <View style={styles.campFoot}>
            <Text variant="label">Group stage</Text>
            <Text variant="small" muted numberOfLines={1} style={styles.flex}>
              {`${played} of ${group.length} played${rows.length > seeds ? ` · top ${seeds} go through` : ''}`}
            </Text>
            <Text variant="small" muted>Table</Text>
            <ChevronRight size={16} strokeWidth={iconStroke} color={colors.textMuted} />
          </View>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  at: { position: 'absolute', left: 0 },
  flex: { flex: 1, minWidth: 0 },
  section: { position: 'absolute', left: 0, right: 0, height: SECTION_H, flexDirection: 'row', alignItems: 'flex-end', gap: space.sm, paddingBottom: 2 },
  band: { position: 'absolute', left: 0, right: 0, alignItems: 'center', justifyContent: 'center' },
  coming: { maxWidth: '100%', paddingHorizontal: space.md, paddingVertical: 4, borderRadius: radius.control, overflow: 'hidden', backgroundColor: colors.surfaceRaised },
  camp: { position: 'absolute', left: 0, height: CAMP_H, borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, overflow: 'hidden' },
  campNow: { borderColor: colors.text },
  pressed: { backgroundColor: colors.surfaceRaised },
  campers: { flex: 1, flexDirection: 'row', paddingTop: space.md },
  camper: { flex: 1, minWidth: 0, alignItems: 'center' },
  ring: { borderRadius: 26, borderWidth: 2, borderColor: 'transparent' },
  ringMine: { borderColor: colors.textMuted },
  camperName: { maxWidth: '100%', paddingHorizontal: space.xs, fontFamily: fonts.display, fontSize: 20, lineHeight: 24, letterSpacing: 0.4, color: colors.text },
  place: { position: 'absolute', right: -6, bottom: -2, width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.surface, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  placeNo: { fontFamily: fonts.display, fontSize: 14, lineHeight: 17, color: colors.onAccent },
  campFoot: { flexDirection: 'row', alignItems: 'center', gap: space.sm, height: 40, paddingHorizontal: space.md, borderTopWidth: 1, borderTopColor: colors.border },
});
