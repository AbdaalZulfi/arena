import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { CloudOff, Pencil, Search, Trash2, X } from 'lucide-react-native';
import { useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { SectionList, StyleSheet, TextInput, View } from 'react-native';
import Swipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';

import { SeasonPicker } from '@/src/core/league/SeasonPicker';
import { useSession } from '@/src/core/session/SessionProvider';
import { useMlbbBootstrap, useSeasonMatches, type MlbbBootstrap, type MlbbMatch } from '@/src/games/mlbb/api';
import { EditMatchSheet } from '@/src/games/mlbb/history/EditMatchSheet';
import { usePendingSaves } from '@/src/games/mlbb/saves';
import type { ModuleScreenProps } from '@/src/games/registry';
import { colors, fonts, iconSize, iconStroke, radius, roleLine, space } from '@/src/theme/tokens';
import { IconButton } from '@/src/ui/IconButton';
import { roleFill, roleIcon } from '@/src/ui/roleIcons';
import { StateView } from '@/src/ui/StateView';
import { Text } from '@/src/ui/Text';

interface Section {
  title: string;
  data: MlbbMatch[];
}

const SEEDED = 'Before Arena';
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
 * dates) go under "Before Arena" with no time rather than showing the import time as if it were real.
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
 * MLBB History (PLAN.md 8.5): newest first, grouped by day, search by player, hero, role or "#46",
 * season picker. Admins swipe a row for edit and delete. Queued offline saves sit at the top.
 */
export function HistoryScreen({ leagueId }: ModuleScreenProps) {
  const boot = useMlbbBootstrap(leagueId);
  const { me } = useSession();
  const pending = usePendingSaves(leagueId);
  const [seasonId, setSeasonId] = useState<number | null>(null);
  const [searching, setSearching] = useState<boolean>(false);
  const [query, setQuery] = useState<string>('');
  const [editing, setEditing] = useState<{ match: MlbbMatch; confirmDelete: boolean } | null>(null);
  const sheet = useRef<BottomSheetModal>(null);
  const openRow = useRef<SwipeableMethods | null>(null);

  const selectedSeason = seasonId ?? boot.data?.core.season?.id ?? null;
  const season = useSeasonMatches(leagueId, boot.data, selectedSeason);
  const isAdmin = me?.role === 'ADMIN';
  const viewingCurrent = selectedSeason === boot.data?.core.season?.id;

  const sections = useMemo<Section[]>(() => {
    const data = boot.data;
    if (!data || !season.matches) return [];
    const q = query.trim().toLowerCase().replace(/^#/, '');
    if (!q) return group(season.matches);
    const name = (id: number) => data.core.members.find((m) => m.userId === id)?.name ?? '';
    const hero = (id: number | null | undefined) => data.heroes.find((h) => h.id === id)?.name ?? '';
    return group(
      season.matches.filter((m) =>
        [String(m.matchNo), name(m.player1Id), name(m.player2Id), hero(m.character1Id), hero(m.character2Id), m.role ?? '']
          .some((field) => (/^\d+$/.test(q) ? field === q : field.toLowerCase().includes(q))),
      ),
    );
  }, [boot.data, season.matches, query]);

  if (boot.isPending) return <StateView loading />;
  if (!boot.data) return <StateView message="Couldn't load the league." />;
  const data = boot.data;
  const nameOf = (id: number) => data.core.members.find((m) => m.userId === id)?.name ?? '?';

  const openSheet = (match: MlbbMatch, confirmDelete: boolean) => {
    openRow.current?.close();
    setEditing({ match, confirmDelete });
    sheet.current?.present();
  };

  const closeSearch = () => {
    setSearching(false);
    setQuery('');
  };

  return (
    <>
      <SectionList
        sections={sections}
        keyExtractor={(m) => String(m.id)}
        contentContainerStyle={styles.root}
        stickySectionHeadersEnabled={false}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.titleRow}>
              <Text variant="title" style={styles.flex}>
                History
              </Text>
              <IconButton
                icon={searching ? X : Search}
                label={searching ? 'Close search' : 'Search matches'}
                onPress={searching ? closeSearch : () => setSearching(true)}
              />
            </View>
            <SeasonPicker seasons={data.core.seasons} selectedId={selectedSeason ?? 0} onSelect={setSeasonId} />
            {searching && (
              <View style={styles.search}>
                <Search size={iconSize.sm} strokeWidth={iconStroke} color={colors.textMuted} />
                <TextInput
                  autoFocus
                  value={query}
                  onChangeText={setQuery}
                  placeholder="Player, hero, role or #46"
                  placeholderTextColor={colors.textMuted}
                  autoCorrect={false}
                  autoCapitalize="none"
                  returnKeyType="search"
                  accessibilityLabel="Search matches"
                  style={styles.searchInput}
                />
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
                    label={p.error ? 'Not saved' : 'Waiting'}
                    note={p.error?.message ?? null}
                    match={{ ...p.body, character1Id: p.body.character1Id ?? null, character2Id: p.body.character2Id ?? null }}
                    nameOf={nameOf}
                  />
                ))}
              </>
            )}
          </View>
        }
        renderSectionHeader={({ section }) => (
          <Text variant="label" muted style={styles.day}>
            {section.title}
          </Text>
        )}
        renderItem={({ item: m }) => {
          const line = (
            <MatchLine
              boot={data}
              label={`#${m.matchNo}`}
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
            />
          );
          if (!isAdmin) return line;
          return (
            <SwipeRow openRow={openRow} matchNo={m.matchNo} onEdit={() => openSheet(m, false)} onDelete={() => openSheet(m, true)}>
              {line}
            </SwipeRow>
          );
        }}
        ListEmptyComponent={
          season.loading ? (
            <StateView loading />
          ) : (
            <View style={styles.empty}>
              <Text muted>{query ? `No matches for "${query.trim()}".` : 'No matches this season yet.'}</Text>
            </View>
          )
        }
      />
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

interface SwipeRowProps {
  openRow: RefObject<SwipeableMethods | null>;
  matchNo: number;
  onEdit: () => void;
  onDelete: () => void;
  children: ReactNode;
}

/** Admin row: swipe left for pencil and trash. Opening one row closes the one that was open. */
function SwipeRow({ openRow, matchNo, onEdit, onDelete, children }: SwipeRowProps) {
  const self = useRef<SwipeableMethods>(null);
  return (
    <Swipeable
      ref={self}
      friction={2}
      rightThreshold={40}
      overshootRight={false}
      onSwipeableWillOpen={() => {
        if (openRow.current && openRow.current !== self.current) openRow.current.close();
        openRow.current = self.current;
      }}
      renderRightActions={() => (
        <View style={styles.actions}>
          <IconButton icon={Pencil} label={`Edit match ${matchNo}`} onPress={onEdit} />
          <IconButton icon={Trash2} label={`Delete match ${matchNo}`} color={colors.danger} onPress={onDelete} />
        </View>
      )}>
      {children}
    </Swipeable>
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
  label: string;
  match: LineMatch;
  nameOf: (id: number) => string;
  time?: string;
  note?: string | null;
  actions?: { name: string; label: string }[];
  onAction?: (name: string) => void;
}

/** One History row: "#46", role icon, "Abdaal ♛ 2–0 Rauf" with the heroes under it, and the time. */
function MatchLine({ boot, label, match: m, nameOf, time, note, actions, onAction }: LineProps) {
  const role = boot.roles.find((r) => r.name === m.role);
  const Icon = roleIcon(role?.icon);
  const p1Won = m.winnerId === m.player1Id;
  const hero = (id: number | null | undefined) => boot.heroes.find((h) => h.id === id)?.name;
  const h1 = hero(m.character1Id);
  const h2 = hero(m.character2Id);
  const summary = `${label}, ${m.role ? `${m.role} round, ` : ''}${nameOf(m.player1Id)}${h1 ? ` as ${h1}` : ''} ${m.score1}, ${nameOf(m.player2Id)}${h2 ? ` as ${h2}` : ''} ${m.score2}. ${nameOf(m.winnerId)} won.`;
  return (
    <View
      style={styles.row}
      accessible
      accessibilityLabel={summary}
      accessibilityActions={actions}
      onAccessibilityAction={(e) => onAction?.(e.nativeEvent.actionName)}>
      <View style={styles.no}>
        <Text variant="small" numeric muted>
          {label}
        </Text>
        {role ? (
          <Icon size={iconSize.sm} strokeWidth={iconStroke} color={roleLine(roleFill(role.name, role.color))} />
        ) : (
          <View style={styles.iconSpace} />
        )}
      </View>
      <View style={styles.flex}>
        <Text numeric numberOfLines={1}>
          <Text color={p1Won ? colors.winner : undefined} style={p1Won ? styles.won : undefined}>
            {nameOf(m.player1Id)}
            {p1Won ? ' ♛' : ''}
          </Text>
          {`  ${m.score1}–${m.score2}  `}
          <Text color={!p1Won ? colors.winner : undefined} style={!p1Won ? styles.won : undefined}>
            {nameOf(m.player2Id)}
            {!p1Won ? ' ♛' : ''}
          </Text>
        </Text>
        <Text variant="small" muted numberOfLines={1}>
          {note ?? (h1 || h2 ? `${h1 ?? '?'} vs ${h2 ?? '?'}` : 'No heroes recorded')}
        </Text>
      </View>
      {time && (
        <Text variant="small" numeric muted>
          {time}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { paddingBottom: space.section },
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
    minHeight: 60,
    gap: space.md,
    paddingHorizontal: space.edge,
    backgroundColor: colors.bg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  no: { width: 64, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  iconSpace: { width: iconSize.sm },
  won: { fontFamily: fonts.bold },
  actions: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.sm, backgroundColor: colors.surface },
  empty: { paddingHorizontal: space.edge, paddingTop: space.lg },
  flex: { flex: 1 },
});
