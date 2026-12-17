import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { ChartNoAxesColumnIncreasing, Check, ChevronDown, ChevronLeft, ChevronRight, Clock, Crown, Dices, Repeat, Shuffle, type LucideIcon } from 'lucide-react-native';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { apiMessage } from '@/src/core/apiError';
import { useLeague } from '@/src/core/league/LeagueProvider';
import { useApi } from '@/src/core/session/SessionProvider';
import { useLeagueCore } from '@/src/core/settings/useLeagueCore';
import { when } from '@/src/core/tournaments/api';
import { gameModules } from '@/src/games/registry';
import { useLayout } from '@/src/theme/layout';
import { colors, fonts, iconSize, iconStroke, radius, space } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { IconButton } from '@/src/ui/IconButton';
import { Group, Row } from '@/src/ui/List';
import { Sheet } from '@/src/ui/Sheet';
import { Text } from '@/src/ui/Text';
import { useToast } from '@/src/ui/Toast';

interface Choice {
  label: string;
  at: () => Date;
}

/** Today at hh:00, or tomorrow when that has passed. */
function nextAt(hour: number, daysAhead = 0): Date {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  d.setHours(hour, 0, 0, 0);
  if (daysAhead === 0 && d.getTime() <= Date.now()) d.setDate(d.getDate() + 1);
  return d;
}

const FORMATS: { label: string; value: string | null; icon: LucideIcon; help: string }[] = [
  { label: 'Surprise', value: null, icon: Shuffle, help: 'Arena picks the format too.' },
  { label: 'Round robin', value: 'round_robin', icon: Repeat, help: 'Everyone plays everyone; most wins takes it.' },
  { label: 'The Climb', value: 'climb', icon: ChartNoAxesColumnIncreasing, help: 'Seeds first, then climb the ladder to seed 1.' },
];

const CHOICES: Choice[] = [
  { label: 'In an hour', at: () => new Date(Date.now() + 60 * 60 * 1000) },
  { label: 'Tonight, 22:00', at: () => nextAt(22) },
  { label: 'Tomorrow, 20:00', at: () => nextAt(20, 1) },
  { label: 'In 3 days', at: () => nextAt(20, 3) },
  { label: 'In a week', at: () => nextAt(20, 7) },
];

/**
 * Announce a tournament (admin, PLAN.md 8.7), as a page: the format, when entries close and the
 * module's extras (MLBB: bans). The title is drawn by the server and shown once it's announced.
 * Tablets and desktops (PLAN.md 8, 2026-12-17): the formats as tall cards with a picture each, entries
 * close and the bans side by side under them, Announce on the right of the footer.
 */
export function NewTournamentScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const api = useApi();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { current } = useLeague();
  const closeSheet = useRef<BottomSheetModal>(null);
  const [choice, setChoice] = useState<number>(2);
  const [format, setFormat] = useState<string | null>(null);
  const [setup, setSetup] = useState<number[]>([]);
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const moduleSetup = current ? gameModules[current.gameId]?.tournamentSetup : undefined;
  const joinBy = useMemo<Date>(() => CHOICES[choice]!.at(), [choice]);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/events'));
  const { wide, desktop, pageWidth, gutter } = useLayout();
  const core = useLeagueCore(current?.id ?? null);

  const announce = async () => {
    if (!current) return;
    setBusy(true);
    setError(null);
    const { data, error: e, response } = await api.POST('/v1/leagues/{leagueId}/tournaments', {
      params: { path: { leagueId: current.id } },
      body: { joinBy: CHOICES[choice]!.at().toISOString(), format },
    });
    if (!response.ok || !data) {
      setBusy(false);
      return setError(apiMessage(e, "Couldn't announce the tournament."));
    }
    if (moduleSetup && setup.length > 0) {
      const failed = await moduleSetup.save(api, current.id, data.id, setup);
      if (failed) toast.show({ message: `Announced, but the bans didn't save: ${failed}` });
    }
    setBusy(false);
    await queryClient.invalidateQueries({ queryKey: ['tournaments', current.id] });
    toast.show({ message: `You're playing for ${data.title}.` });
    router.replace(`/tournaments/${data.id}`);
  };

  const closeSheetView = (
    <Sheet ref={closeSheet} title="Entries close">
      <Group inSheet>
        {CHOICES.map((c, i) => (
          <Row
            key={c.label}
            divider={i > 0}
            label={c.label}
            onPress={() => {
              setChoice(i);
              closeSheet.current?.dismiss();
            }}>
            <Text style={styles.flex}>{c.label}</Text>
            {choice === i && <Check size={iconSize.md} strokeWidth={iconStroke} color={colors.text} />}
          </Row>
        ))}
      </Group>
    </Sheet>
  );

  if (wide) {
    // As wide as a tab's page would be, centred: this is a stack page, outside the side panel.
    const pageW = pageWidth - gutter * 2;
    const Avatar = current ? gameModules[current.gameId]?.ProfileAvatar : undefined;
    const three = (core.data?.members ?? []).filter((m) => m.active).slice(0, 3);
    return (
      <View style={styles.root}>
        <ScrollView contentContainerStyle={{ paddingTop: insets.top + 20, paddingBottom: insets.bottom + 48 }}>
          <View style={[styles.page, { width: pageW }]}>
            <View style={styles.topWide}>
              <IconButton icon={ChevronLeft} label="Back" onPress={back} />
              <Text variant="title" accessibilityRole="header">New tournament</Text>
            </View>

            <View style={styles.cards} accessibilityRole="radiogroup">
              {FORMATS.map((f) => {
                const on = format === f.value;
                const tint = on ? colors.text : colors.textMuted;
                return (
                  <Pressable key={f.label} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${f.label}. ${f.help}`}
                    onPress={() => setFormat(f.value)}
                    style={({ pressed }) => [styles.card, { height: desktop ? 330 : 280 }, on && styles.cardOn, pressed && styles.pressed]}>
                    <View style={styles.art}>
                      {f.value === null ? (
                        <Dices size={desktop ? 130 : 110} strokeWidth={1} color={tint} />
                      ) : f.value === 'round_robin' ? (
                        <Triangle faces={three.map((m) => (Avatar && current ? <Avatar leagueId={current.id} userId={m.userId} name={m.name} size={40} /> : null))} />
                      ) : (
                        <Steps />
                      )}
                    </View>
                    <Text fixed style={styles.cardName} color={tint} numberOfLines={1}>
                      {f.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.pair}>
              <View style={styles.half}>
                <Text variant="label" muted>Entries close</Text>
                <Pressable accessibilityRole="button" accessibilityLabel={`Entries close ${CHOICES[choice]!.label}, change`}
                  onPress={() => closeSheet.current?.present()} style={({ pressed }) => [styles.input, pressed && styles.pressed]}>
                  <Clock size={iconSize.md} strokeWidth={iconStroke} color={colors.textMuted} />
                  <Text style={styles.flex} numberOfLines={1}>{when(joinBy.toISOString())}</Text>
                  <ChevronDown size={iconSize.sm} strokeWidth={iconStroke} color={colors.textMuted} />
                </Pressable>
              </View>
              <View style={styles.half}>
                {moduleSetup && current && <moduleSetup.Picker leagueId={current.id} value={setup} onChange={setSetup} />}
              </View>
            </View>

            <View style={styles.footWide}>
              {error && <Text color={colors.danger} style={styles.flex}>{error}</Text>}
              <View style={styles.announce}>
                <Button title="Announce" busy={busy} onPress={announce} disabled={!current} />
              </View>
            </View>
          </View>
        </ScrollView>
        {closeSheetView}
      </View>
    );
  }

  return (
    <View style={[styles.root, { paddingTop: insets.top + space.sm }]}>
      <View style={styles.top}>
        <IconButton icon={ChevronLeft} label="Back" onPress={back} />
      </View>
      <ScrollView style={styles.flex} contentContainerStyle={styles.content}>
        <View style={styles.head}>
          <Text variant="title">New tournament</Text>
          <Text muted>Arena draws the title when you announce.</Text>
        </View>

        <View style={styles.section}>
          <Text variant="label" muted>
            Format
          </Text>
          <View style={styles.tiles} accessibilityRole="radiogroup">
            {FORMATS.map((f) => {
              const on = format === f.value;
              const Icon = f.icon;
              return (
                <Pressable
                  key={f.label}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={`${f.label}. ${f.help}`}
                  onPress={() => setFormat(f.value)}
                  style={({ pressed }) => [styles.tile, on && styles.tileOn, pressed && styles.pressed]}>
                  <Icon size={iconSize.lg} strokeWidth={iconStroke} color={on ? colors.text : colors.textMuted} />
                  <Text variant="label" color={on ? colors.text : colors.textMuted} numberOfLines={1}>
                    {f.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Text variant="small" muted numberOfLines={1}>
            {FORMATS.find((f) => f.value === format)!.help}
          </Text>
        </View>

        <Group>
          <Row onPress={() => closeSheet.current?.present()} label={`Entries close ${CHOICES[choice]!.label}, change`}>
            <Text style={styles.flex}>Entries close</Text>
            <Text muted>{when(joinBy.toISOString())}</Text>
            <ChevronRight size={iconSize.sm} strokeWidth={iconStroke} color={colors.textMuted} />
          </Row>
        </Group>

        {moduleSetup && current && <moduleSetup.Picker leagueId={current.id} value={setup} onChange={setSetup} />}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + space.lg }]}>
        {error && <Text color={colors.danger}>{error}</Text>}
        <Button title="Announce" busy={busy} onPress={announce} disabled={!current} />
      </View>

      {closeSheetView}
    </View>
  );
}

/** Round robin's picture: three of the league's faces on a dashed triangle (everyone plays everyone). */
function Triangle({ faces }: { faces: ReactNode[] }) {
  const at = [[70, 22], [22, 108], [118, 108]] as const;
  const k = 180 / 140;
  return (
    <View style={{ width: 180, height: 170 }}>
      <Svg width={180} height={170} viewBox="0 0 140 132">
        <Path d="M70 22 22 108H118Z" fill="none" stroke={colors.textMuted} strokeWidth={2} strokeDasharray={[3, 4]} />
      </Svg>
      {at.map(([x, y], i) => (
        <View key={i} style={[styles.vertex, { left: x * k - 26, top: y * k - 26 }]}>
          {faces[i] ?? <View style={styles.faceStub} />}
        </View>
      ))}
    </View>
  );
}

/** The Climb's picture: three steps up to a crown, the top one edged in the winner's amber. */
function Steps() {
  return (
    <View style={{ width: 190, height: 180 }}>
      <View style={styles.stepsCrown}>
        <Crown size={46} strokeWidth={1.5} color={colors.winner} fill={colors.winner} />
      </View>
      <Svg width={190} height={180} viewBox="0 0 180 170">
        {([[46, 88, 44], [28, 124, 82], [8, 164, 120]] as const).map(([x, w, y], i) => (
          <Path key={i} d={`M${x} ${y}h${w}v32h-${w}Z`} fill={colors.surfaceRaised} />
        ))}
        {([[46, 88, 44], [28, 124, 82], [8, 164, 120]] as const).map(([x, w, y], i) => (
          <Rect key={`e${i}`} x={x} y={y} width={w} height={3} fill={i === 0 ? colors.winner : colors.textMuted} />
        ))}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  top: { paddingHorizontal: space.sm, minHeight: space.touch },
  content: { paddingHorizontal: space.edge, gap: space.section, paddingBottom: space.section },
  footer: { paddingHorizontal: space.edge, paddingTop: space.md, gap: space.sm, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.bg },
  head: { gap: space.xs },
  section: { gap: space.sm },
  flex: { flex: 1 },
  tiles: { flexDirection: 'row', gap: space.sm },
  tile: {
    flex: 1,
    alignItems: 'center',
    gap: space.sm,
    paddingVertical: space.lg,
    borderRadius: radius.surface,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  tileOn: { borderColor: colors.text, backgroundColor: colors.surfaceRaised },
  pressed: { opacity: 0.85 },
  page: { alignSelf: 'center', gap: 32 },
  topWide: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginLeft: -10 },
  cards: { flexDirection: 'row', gap: space.lg },
  card: { flex: 1, borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, overflow: 'hidden', alignItems: 'center' },
  cardOn: { borderWidth: 2, borderColor: colors.text, backgroundColor: colors.surface },
  art: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 70, alignItems: 'center', justifyContent: 'center' },
  cardName: { position: 'absolute', left: 0, right: 0, bottom: 22, textAlign: 'center', fontFamily: fonts.display, fontSize: 34, lineHeight: 38, letterSpacing: 0.4 },
  vertex: { position: 'absolute', width: 52, height: 52, alignItems: 'center', justifyContent: 'center' },
  faceStub: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surfaceRaised },
  stepsCrown: { position: 'absolute', left: 0, right: 0, top: -6, alignItems: 'center' },
  pair: { flexDirection: 'row', gap: 32 },
  half: { flex: 1, gap: space.sm },
  input: { flexDirection: 'row', alignItems: 'center', gap: space.md, height: 56, paddingHorizontal: space.lg, borderRadius: radius.control, backgroundColor: colors.surfaceRaised },
  footWide: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: space.lg, paddingTop: 20, borderTopWidth: 1, borderTopColor: colors.border },
  announce: { width: 280 },
});
