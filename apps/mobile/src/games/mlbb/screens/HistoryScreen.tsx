import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useRouter } from 'expo-router';
import { CloudOff, History as HistoryIcon, ListFilter } from 'lucide-react-native';

import { useLeagueRefresh } from '@/src/core/league/useLeagueRefresh';
import { useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, SectionList, StyleSheet, View, useWindowDimensions } from 'react-native';

import { seasonLabel } from '@/src/core/league/SeasonPicker';
import { useHeaderSlot } from '@/src/core/shell/HeaderSlot';
import { useSession } from '@/src/core/session/SessionProvider';
import { useMlbbBootstrap, useSeasonMatches, type MlbbBootstrap, type MlbbMatch } from '@/src/games/mlbb/api';
import { HeroTile } from '@/src/games/mlbb/heroes/HeroTile';
import { EditMatchSheet } from '@/src/games/mlbb/history/EditMatchSheet';
import { FilterPanel } from '@/src/games/mlbb/history/FilterPanel';
import { MatchDetail } from '@/src/games/mlbb/history/MatchDetail';
import { ActiveChip, applyFilter, filterCount, HistoryFilterSheet, NO_FILTER, withoutPlayer, type HistoryFilter } from '@/src/games/mlbb/history/HistoryFilter';
import { usePendingSaves } from '@/src/games/mlbb/saves';
import type { ModuleScreenProps } from '@/src/games/registry';
import { PANEL_MIN, useLayout } from '@/src/theme/layout';
import { useUiScale } from '@/src/theme/scale';
import { colors, fonts, iconSize, iconStroke, radius, space } from '@/src/theme/tokens';
import { IconButton } from '@/src/ui/IconButton';
import { SidePanel } from '@/src/ui/SidePanel';
import { roleFill } from '@/src/ui/roleIcons';
import { EmptyState } from '@/src/ui/EmptyState';
import { StateView } from '@/src/ui/StateView';
import { Text } from '@/src/ui/Text';
import type { PressState } from '@/src/ui/pressState';

interface Section {
  title: string;
  data: MlbbMatch[];
}

/** Seeded matches have no real date: their group has no heading (user decision 2026-12-11). */
const SEEDED = '';
const dayFormat = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
const timeFormat = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });

function dayTitle(date: Date, now: Date): string {
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diff = Math.round((day(now) - day(date)) / 86_400_000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  return dayFormat.format(date);
}

/**
 * Newest first, grouped by the local day the match was saved. Seeded matches (matches.csv has no
 * dates) sit in a group with no heading and no time, rather than showing the import time as if it were real.
 */
function group(matches: MlbbMatch[]): Section[] {
  const now = new Date();
  const sections: Section[] = [];
  for (const m of [...matches].sort((a, b) => b.matchNo - a.matchNo)) {
    const title = m.source === 'seed' ? SEEDED : dayTitle(new Date(m.createdAt), now);
    const last = sections[sections.length - 1];
    if (last?.title === title) last.data.push(m);
    else sections.push({ title, data: [m] });
  }
  return sections;
}

/**
 * MLBB History (PLAN.md 8.5): newest first, grouped by day, filtered by players, the round's role or a
 * hero (header filter button; active filters as chips), and by season, first in the filters. Admins tap a row to edit or delete it.
 * Queued offline saves sit at the top.
 *
 * Tablets and desktops (PLAN.md 8, user decision 2026-12-17): the list and the selected match side by
 * side (a row tap selects it; the admin's edit and delete are its icon buttons), and on a desktop the
 * filters always in view on the left instead of behind the filter button.
 */
export function HistoryScreen({ leagueId }: ModuleScreenProps) {
  const boot = useMlbbBootstrap(leagueId);
  const refresh = useLeagueRefresh(leagueId, 'mlbb');
  const router = useRouter();
  const { me } = useSession();
  const pending = usePendingSaves(leagueId);
  const [seasonId, setSeasonId] = useState<number | null>(null);
  const [filter, setFilter] = useState<HistoryFilter>(NO_FILTER);
  const filterSheet = useRef<BottomSheetModal>(null);
  const [editing, setEditing] = useState<{ match: MlbbMatch; confirmDelete: boolean } | null>(null);
  const sheet = useRef<BottomSheetModal>(null);
  const { wide, desktop, gutter } = useLayout();
  const { width } = useWindowDimensions();
  const slim = width < PANEL_MIN;
  // The match beside the list on big screens: the newest until one is picked, and the newest again
  // when a filter leaves the picked one out.
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [filtering, setFiltering] = useState<boolean>(false);

  const selectedSeason = seasonId ?? boot.data?.core.season?.id ?? null;
  const season = useSeasonMatches(leagueId, boot.data, selectedSeason);
  const isAdmin = me?.role === 'ADMIN';
  const viewingCurrent = selectedSeason === boot.data?.core.season?.id;

  const sections = useMemo<Section[]>(() => {
    const data = boot.data;
    if (!data || !season.matches) return [];
    return group(applyFilter(season.matches, filter));
  }, [boot.data, season.matches, filter]);
  const active = filterCount(filter);
  const shownCount = sections.reduce((n, sec) => n + sec.data.length, 0);

  // The season's name and the filters' button live in the shared header; the season is picked in the filters.
  useHeaderSlot(
    {
      subtitle: boot.data ? seasonLabel(boot.data.core.seasons, selectedSeason) : null,
      actions: (
        <>
          {/* The filters are behind this button everywhere: a sheet on phones, a panel from the side on
              tablets and desktops (owner 2026-12-19: the page is the list and the match, nothing else). */}
          <View>
            <IconButton icon={ListFilter} label={active ? `Filter matches, ${active} on` : 'Filter matches'} onPress={() => (wide ? setFiltering(true) : filterSheet.current?.present())} />
            {active > 0 && <View style={styles.filterDot} pointerEvents="none" />}
          </View>
        </>
      ),
    },
    [selectedSeason, active, boot.data?.core.seasons.length, wide],
  );

  if (boot.isPending) return <StateView loading />;
  if (!boot.data) return <StateView title="Couldn't load the league" message="Check your connection." action={{ label: 'Try again', onPress: () => void boot.refetch() }} />;
  const data = boot.data;
  const nameOf = (id: number) => data.core.members.find((m) => m.userId === id)?.name ?? '?';

  const openSheet = (match: MlbbMatch, confirmDelete: boolean) => {
    setEditing({ match, confirmDelete });
    sheet.current?.present();
  };

  const shown = sections.flatMap((sec) => sec.data);
  const selected = wide ? (shown.find((m) => m.id === selectedId) ?? shown[0] ?? null) : null;

  const list = (
    <SectionList
      sections={sections}
      keyExtractor={(m) => String(m.id)}
      contentContainerStyle={[styles.root, wide && styles.rootWide, sections.length === 0 && styles.grow]}
      stickySectionHeadersEnabled={false}
      keyboardShouldPersistTaps="handled"
      refreshControl={refresh}
      ListHeaderComponent={
        <View style={[styles.header, wide && styles.flush]}>
          {active > 0 && !desktop && (
            <View style={styles.activeRow}>
              {filter.players.map((id) => (
                <ActiveChip key={id} label={nameOf(id)} onRemove={() => setFilter(withoutPlayer(filter, id))} />
              ))}
              {filter.result && (
                <ActiveChip
                  label={filter.players.length === 1 ? (filter.result.won ? 'Won' : 'Lost') : `${nameOf(filter.result.playerId)} ${filter.result.won ? 'won' : 'lost'}`}
                  onRemove={() => setFilter({ ...filter, result: null })}
                />
              )}
              {filter.role && <ActiveChip label={filter.role} onRemove={() => setFilter({ ...filter, role: null })} />}
              {filter.heroId !== null && (
                <ActiveChip label={data.heroes.find((h) => h.id === filter.heroId)?.name ?? 'Hero'} onRemove={() => setFilter({ ...filter, heroId: null })} />
              )}
            </View>
          )}
          {viewingCurrent && pending.length > 0 && (
            <>
              <View style={styles.offline}>
                <CloudOff size={iconSize.sm} strokeWidth={iconStroke} color={colors.textMuted} />
                <Text variant="label" muted>
                  {pending.some((p) => p.error) ? 'A match could not be saved.' : 'Offline: matches will sync.'}
                </Text>
              </View>
              {pending.map((p) => (
                <MatchLine
                  key={p.key}
                  boot={data}
                  label="Unsent match"
                  tournament={p.body.seriesId != null}
                  status={p.error ? 'Not saved' : 'Waiting'}
                  note={p.error?.message ?? null}
                  match={{ ...p.body, character1Id: p.body.character1Id ?? null, character2Id: p.body.character2Id ?? null }}
                  nameOf={nameOf}
                  wide={wide}
                  roomy={desktop && !slim}
                />
              ))}
            </>
          )}
        </View>
      }
      renderSectionHeader={({ section }) =>
        section.title === SEEDED ? null : (
        <View style={[styles.dayRow, wide && styles.flush]} accessibilityRole="header">
          <Text variant="label" muted style={styles.flex}>
            {section.title}
          </Text>
          <Text variant="small" muted numeric>
            {section.data.length} {section.data.length === 1 ? 'match' : 'matches'}
          </Text>
        </View>
      )
      }
      renderItem={({ item: m }) => {
        const line = (
          <MatchLine
            boot={data}
            label={`Match ${m.matchNo}`}
            tournament={m.tournamentId != null}
            time={m.source === 'seed' ? undefined : timeFormat.format(new Date(m.createdAt))}
            match={m}
            nameOf={nameOf}
            actions={
              isAdmin
                ? [
                    { name: 'edit', label: 'Edit match' },
                    { name: 'delete', label: 'Delete match' },
                  ]
                : undefined
            }
            onAction={(name) => openSheet(m, name === 'delete')}
            wide={wide}
            roomy={desktop && !slim}
            selected={selected?.id === m.id}
          />
        );
        // Big screens: a tap shows the match beside the list, for everyone.
        if (wide) {
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: selected?.id === m.id }}
              accessibilityHint="Shows the match beside the list"
              onPress={() => setSelectedId(m.id)}
              style={({ pressed, hovered }: PressState) => (pressed || hovered) && selected?.id !== m.id && styles.rowHover}>
              {line}
            </Pressable>
          );
        }
        if (!isAdmin) return line;
        // Tap a row to edit it (delete is in the sheet's header).
        return (
          <Pressable
            accessibilityRole="button"
            accessibilityHint="Opens the match to edit or delete it"
            onPress={() => openSheet(m, false)}
            style={({ pressed }) => pressed && styles.rowPressed}>
            {line}
          </Pressable>
        );
      }}
      ListEmptyComponent={
        season.loading ? (
          <StateView loading />
        ) : (
          <View style={styles.empty}>
            {active > 0 ? (
              <EmptyState fill icon={ListFilter} title="No matches for these filters" body="Try fewer filters." action={{ label: 'Clear filters', onPress: () => setFilter(NO_FILTER) }} />
            ) : (
              <EmptyState fill actionLargeOnly icon={HistoryIcon} title="No matches this season yet" body="Saved matches show up here." action={{ label: 'Go to the dice', onPress: () => router.navigate('/') }} />
            )}
          </View>
        )
      }
    />
  );

  return (
    <>
      {wide ? (
        <View style={[styles.columns, { paddingHorizontal: gutter, gap: desktop ? 32 : 24 }]}>
          <View style={styles.flex}>{list}</View>
          {/* The selected match stays in view while the list scrolls. */}
          <ScrollView style={styles.flex} contentContainerStyle={styles.sideTop}>
            {selected && season.matches && (
              <MatchDetail
                key={selected.id}
                boot={data}
                match={selected}
                season={season.matches}
                nameOf={nameOf}
                height={desktop ? 360 : 320}
                onOptions={isAdmin ? () => openSheet(selected, false) : undefined}
              />
            )}
          </ScrollView>
        </View>
      ) : (
        list
      )}
      <HistoryFilterSheet ref={filterSheet} boot={data} filter={filter} onChange={setFilter} count={shownCount} seasonId={selectedSeason} onSeason={setSeasonId} />
      <SidePanel open={wide && filtering} title={shownCount === 1 ? '1 match' : `${shownCount} matches`} onClose={() => setFiltering(false)}>
        <FilterPanel boot={data} filter={filter} onChange={setFilter} seasonId={selectedSeason} onSeason={setSeasonId} />
      </SidePanel>
      <EditMatchSheet
        ref={sheet}
        leagueId={leagueId}
        boot={data}
        match={editing?.match ?? null}
        confirmDelete={editing?.confirmDelete ?? false}
      />
    </>
  );
}

interface LineMatch {
  player1Id: number;
  player2Id: number;
  winnerId: number;
  score1: number;
  score2: number;
  role?: string | null;
  character1Id?: number | null;
  character2Id?: number | null;
}

interface LineProps {
  boot: MlbbBootstrap;
  /** For screen readers: "Match 46" (no match number on screen). */
  label: string;
  match: LineMatch;
  nameOf: (id: number) => string;
  /** Played for a tournament: said above the score, where other games say their round's role. */
  tournament?: boolean;
  /** Under the score: the time a match was saved, or "Waiting" / "Not saved" for queued ones. */
  time?: string;
  status?: string;
  note?: string | null;
  actions?: { name: string; label: string }[];
  onAction?: (name: string) => void;
  /** Tablets and desktops: bigger faces, the score in Bebas, and the selected row raised. */
  wide?: boolean;
  /** A full desktop's list column has room for 44 px faces; tablets and 960-1279 px keep 36. */
  roomy?: boolean;
  selected?: boolean;
}

/**
 * One History row as a scoreboard (PLAN.md 8.5): each player with their hero beside them, the score
 * in a fixed centre column so scores line up down the list, the winner amber with the crown and the
 * loser muted. Above the score: Tournament, or the round's role (owner 2027-01-02). The role is also the coloured edge (read out, and filterable). Small screens drop the avatars.
 */
function MatchLine({ boot, label, match: m, tournament, nameOf, time, status, note, actions, onAction, wide, roomy, selected }: LineProps) {
  const scale = useUiScale();
  const compact = scale < 0.9 && !wide;
  const role = boot.roles.find((r) => r.name === m.role);
  const edge = role ? roleFill(role.name, role.color) : colors.border;
  const p1Won = m.winnerId === m.player1Id;
  const heroOf = (id: number | null | undefined) => boot.heroes.find((h) => h.id === id) ?? null;
  const h1 = heroOf(m.character1Id);
  const h2 = heroOf(m.character2Id);
  const summary = [
    label,
    tournament ? 'Tournament' : null,
    m.role ? `${m.role} round` : null,
    `${nameOf(m.player1Id)}${h1 ? ` as ${h1.name}` : ''} ${m.score1}, ${nameOf(m.player2Id)}${h2 ? ` as ${h2.name}` : ''} ${m.score2}`,
    `${nameOf(m.winnerId)} won`,
    status,
    note,
  ]
    .filter(Boolean)
    .join('. ');
  const tile = roomy ? 44 : 36;
  const score = wide ? styles.scoreWide : styles.score;
  const kind = tournament ? 'Tournament' : m.role;
  return (
    <View
      style={[styles.row, compact && styles.rowCompact, wide && styles.rowWide, selected && styles.rowSelected]}
      accessible
      accessibilityLabel={summary}
      accessibilityActions={actions}
      onAccessibilityAction={(e) => onAction?.(e.nativeEvent.actionName)}>
      {/* The round's role, as a coloured edge (also read out, and filterable). */}
      <View style={[styles.edge, wide && styles.edgeWide, { backgroundColor: edge }]} />
      <Side boot={boot} name={nameOf(m.player1Id)} hero={h1} won={p1Won} tile={tile} compact={compact} />
      <View style={[styles.center, (compact || (wide && !roomy)) && styles.centerCompact]}>
        {!!kind && (
          <Text variant="small" numberOfLines={1} style={styles.kind} color={tournament ? colors.text : colors.textMuted}>
            {kind}
          </Text>
        )}
        <Text numeric style={score}>
          <Text numeric style={score} color={p1Won ? colors.winner : colors.textMuted}>
            {m.score1}
          </Text>
          <Text numeric style={score} color={colors.track}>
            {wide ? '–' : ' – '}
          </Text>
          <Text numeric style={score} color={!p1Won ? colors.winner : colors.textMuted}>
            {m.score2}
          </Text>
        </Text>
        {(status || time) && (
          <Text variant="small" muted numeric numberOfLines={1} color={status === 'Not saved' ? colors.danger : undefined}>
            {status ?? time}
          </Text>
        )}
      </View>
      <Side boot={boot} name={nameOf(m.player2Id)} hero={h2} won={!p1Won} tile={tile} compact={compact} right />
    </View>
  );
}

function Side({
  boot,
  name,
  hero,
  won,
  tile,
  compact,
  right,
}: {
  boot: MlbbBootstrap;
  name: string;
  hero: MlbbBootstrap['heroes'][number] | null;
  won: boolean;
  tile: number;
  compact: boolean;
  right?: boolean;
}) {
  const heroRole = hero ? boot.roles.find((r) => r.name === hero.primaryRole) : undefined;
  return (
    <View style={[styles.side, right && styles.sideRight]}>
      {!compact &&
        (hero ? (
          <HeroTile round name={hero.name} fill={roleFill(hero.primaryRole, heroRole?.color)} icon={heroRole?.icon} size={tile} portraitId={hero.hasPortrait ? hero.id : null} />
        ) : (
          <View style={[styles.noHero, { width: tile, height: tile, borderRadius: tile / 2 }]} />
        ))}
      <View style={[styles.flex, right && styles.alignEnd]}>
        <Text numberOfLines={1} style={won ? styles.winnerName : styles.loserName} color={won ? colors.winner : colors.textMuted}>
          {won && right ? '♛ ' : ''}
          {name}
          {won && !right ? ' ♛' : ''}
        </Text>
        <Text variant="small" muted numberOfLines={1}>
          {hero?.name ?? 'No hero'}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  rowPressed: { opacity: 0.7 },
  root: { paddingBottom: space.section },
  // Room between the rows and the scrollbar.
  rootWide: { paddingTop: 0, paddingRight: space.sm },
  flush: { paddingHorizontal: 0, marginBottom: 0 },
  columns: { flex: 1, flexDirection: 'row', alignItems: 'stretch', width: '100%', maxWidth: 1360, alignSelf: 'center' },
  sideTop: { paddingTop: space.lg, paddingBottom: space.section },
  rowWide: { minHeight: 68, paddingLeft: space.md + 4, paddingRight: space.md, borderBottomWidth: 0, marginTop: 2, borderRadius: 2 },
  rowSelected: { backgroundColor: colors.surface },
  edgeWide: { top: 0, bottom: 0, width: 4, borderRadius: 0 },
  rowHover: { opacity: 0.85 },
  scoreWide: { fontFamily: fonts.display, fontSize: 30, lineHeight: 34 },
  grow: { flexGrow: 1 },
  header: { paddingHorizontal: space.edge, gap: space.xs, marginBottom: space.sm },
  titleRow: { flexDirection: 'row', alignItems: 'center', marginRight: -space.sm },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: space.touch,
    paddingHorizontal: space.md,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  searchInput: { flex: 1, color: colors.text, fontFamily: fonts.regular, fontSize: 16, minHeight: space.touch, outlineWidth: 0 },
  offline: { flexDirection: 'row', alignItems: 'center', gap: space.xs, marginTop: space.sm },
  day: { paddingHorizontal: space.edge, paddingTop: space.lg, paddingBottom: space.xs },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 64,
    gap: space.sm,
    paddingLeft: space.edge,
    paddingRight: space.edge,
    paddingVertical: space.sm,
    backgroundColor: colors.bg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  rowCompact: { minHeight: 52, paddingLeft: space.md, paddingRight: space.md, gap: space.xs },
  side: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm, minWidth: 0 },
  sideRight: { flexDirection: 'row-reverse' },
  alignEnd: { alignItems: 'flex-end' },
  noHero: { borderWidth: 1, borderStyle: 'dashed', borderColor: colors.track },
  winnerName: { fontFamily: fonts.bold },
  loserName: { fontFamily: fonts.medium },
  edge: { position: 'absolute', left: 0, top: space.sm, bottom: space.sm, width: 3, borderTopRightRadius: 2, borderBottomRightRadius: 2 },
  center: { width: 76, alignItems: 'center' },
  centerCompact: { width: 60 },
  // Wider than the score's column, so "Tournament" is never cut.
  kind: { width: 84, maxWidth: 84, textAlign: 'center' },
  activeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, paddingTop: space.sm },
  filterDot: { position: 'absolute', top: 9, right: 9, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.winner },
  score: { fontFamily: fonts.extraBold, fontSize: 18, lineHeight: 22 },
  dayRow: { flexDirection: 'row', alignItems: 'baseline', paddingHorizontal: space.edge, paddingTop: space.lg, paddingBottom: space.xs },
  empty: { flex: 1 },
  flex: { flex: 1 },
});
