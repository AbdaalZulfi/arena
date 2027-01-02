import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { Image } from 'expo-image';
import { useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { useLeague } from '@/src/core/league/LeagueProvider';
import { Worn } from '@/src/core/tags/Worn';
import { month, type TitleHold, type Tournament } from '@/src/core/tournaments/api';
import { borderHue } from '@/src/core/tournaments/borderHues';
import { fitted } from '@/src/core/tournaments/TournamentCard';
import { PHONE_RATIO, STAGE } from '@/src/core/tournaments/TypePicture';
import { gameModules } from '@/src/games/registry';
import { colors, fonts, radius, space, themeName } from '@/src/theme/tokens';
import { Sheet } from '@/src/ui/Sheet';
import { Text } from '@/src/ui/Text';

interface Member {
  userId: number;
  name: string;
  active: boolean;
}

interface Props {
  members: Member[];
  holds: TitleHold[];
  tournaments: Tournament[];
  /**
   * Tablets and desktops (PLAN.md 8, 2026-12-17): how wide the hall is (a desktop's column), and split:
   * the throne on the left, the rafters beside it (tablets, under the tournament card).
   */
  width?: number;
  split?: boolean;
}

/** The hall is as wide as a phone, also on a big screen. */
const WALL = 560;
const SPLIT_GAP = 32;
/** The same hall twice: by night for the dark theme, by day for the light one (owner 2027-01-02). */
const day = themeName === 'light';
const PICTURES = day
  ? {
      throne: require('@/assets/hall/throne-day.webp') as number,
      empty: require('@/assets/hall/empty-day.webp') as number,
      rafters: require('@/assets/hall/rafters-day.webp') as number,
      cloth: require('@/assets/hall/cloth-day.webp') as number,
    }
  : {
      throne: require('@/assets/hall/throne.webp') as number,
      empty: require('@/assets/hall/empty.webp') as number,
      rafters: require('@/assets/hall/rafters.webp') as number,
      cloth: require('@/assets/hall/cloth.webp') as number,
    };

const and = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : (names[0] ?? ''));

/**
 * The Hall of Fame (owner 2027-01-02: "the top segment is showing man who's king, and below it we have the rafters"):
 * the throne with the King's crown on it, and under it every title as a banner in its own colour with its name and
 * who holds it (tap: everyone who ever did). Only titles: a season isn't an event, its champion is in Stats.
 * **There is a King only when one player has won more titles than everyone else** (owner 2026-12-19: "how
 * is somebody a king if he has one title and another player also has one?"): level at the top, the throne
 * is empty and unlit and it says who is level.
 */
export function HallOfFame({ members, holds, tournaments, width: fixed, split }: Props) {
  const { width: screen } = useWindowDimensions();
  const sheet = useRef<BottomSheetModal>(null);
  const [titleId, setTitleId] = useState<number | null>(null);
  const width = fixed ?? Math.min(screen - space.edge * 2, WALL);
  const held = holds.filter((h) => !h.until).sort((a, b) => Date.parse(b.since) - Date.parse(a.since));
  // Split: two columns with a gutter between.
  const column = split && held.length > 0 ? (width - SPLIT_GAP) / 2 : Math.min(width, WALL);
  const nameOf = (id: number | null | undefined) => members.find((m) => m.userId === id)?.name ?? 'A player';

  const wins = (id: number) => tournaments.filter((t) => t.status === 'finished' && t.championUserId === id).length;
  const players = members.filter((m) => m.active).map((m) => ({ ...m, wins: wins(m.userId) }));
  const most = Math.max(0, ...players.map((p) => p.wins));
  const top = players.filter((p) => p.wins === most);
  const king = most > 0 && top.length === 1 ? top[0]! : null;

  const open = (id: number) => {
    setTitleId(id);
    sheet.current?.present();
  };
  const lineage = holds.filter((h) => h.titleId === titleId).sort((a, b) => Date.parse(b.since) - Date.parse(a.since));

  return (
    <View style={[split ? styles.split : styles.hall, { width }]}>
      <Throne king={king} width={column} line={king ? 'The King' : most === 0 ? 'Win a tournament and the throne is yours.' : `${and(top.map((p) => p.name))} are level`} />
      {held.length > 0 && <Rafters held={held} nameOf={nameOf} width={column} onOpen={open} />}
      <Sheet ref={sheet} title={lineage[0]?.title ?? 'Title'}>
        <View>
          {lineage.map((h, i) => (
            <View key={h.since} style={[styles.past, i > 0 && styles.rule]} accessible>
              <View style={styles.flex}>
                <Text style={styles.bold} color={h.until ? colors.text : colors.winner}>{`${h.until ? '' : '♛ '}${nameOf(h.userId)}`}</Text>
                <Text variant="small" muted>{h.until ? (month(h.since) === month(h.until) ? month(h.since) : `${month(h.since)} to ${month(h.until)}`) : `Since ${month(h.since)}`}</Text>
              </View>
              {h.defences > 0 && <Text variant="label" muted>{`${h.defences} ${h.defences === 1 ? 'defence' : 'defences'}`}</Text>}
            </View>
          ))}
        </View>
      </Sheet>
    </View>
  );
}

function Face({ id, name, size }: { id: number; name: string; size: number }) {
  const { current } = useLeague();
  const Avatar = current ? gameModules[current.gameId]?.ProfileAvatar : undefined;
  return Avatar && current ? <Avatar leagueId={current.id} userId={id} name={name} size={size} /> : null;
}

/** The throne, with the crown on it while there is a King. */
function Throne({ king, line, width }: { king: { userId: number; name: string; wins: number } | null; line: string; width: number }) {
  const w = width - 2, h = Math.round(w * PHONE_RATIO);
  const headline = king?.name ?? 'No King';
  const room = w - space.lg * 2 - (king ? 56 + space.md : 0);
  const size = useMemo(() => fitted([headline], room, 48), [headline, room]);
  const titles = king ? `${king.wins} ${king.wins === 1 ? 'title' : 'titles'}` : null;
  return (
    <View style={[styles.card, { width }]} accessible accessibilityLabel={king ? `The King: ${king.name}, ${titles}` : `No King. ${line}`}>
      <View style={{ height: h }}>
        <Image source={king ? PICTURES.throne : PICTURES.empty} style={StyleSheet.absoluteFill} contentFit="cover" />
        <Svg style={StyleSheet.absoluteFill} width={w} height={h + 1}>
          <Defs><LinearGradient id="throneFade" x1="0" y1="0" x2="0" y2="1"><Stop offset="0.7" stopColor={STAGE} stopOpacity={0} /><Stop offset="0.99" stopColor={STAGE} stopOpacity={1} /></LinearGradient></Defs>
          <Rect width={w} height={h + 1} fill="url(#throneFade)" />
        </Svg>
      </View>
      {titles && <View style={styles.chip}><Text variant="small" color={colors.text}>{titles}</Text></View>}
      <View style={styles.foot}>
        {king && <Face id={king.userId} name={king.name} size={56} />}
        <View style={styles.flex}>
          <Worn userId={king?.userId} size={Math.round(size * 0.86)}><Text fixed numberOfLines={1} style={[styles.name, { fontSize: size, lineHeight: Math.round(size * 1.06) }]}>{headline}</Text></Worn>
          <Text variant="small" color={colors.textMuted}>{line}</Text>
        </View>
      </View>
    </View>
  );
}

/** Every title that is held, hanging from the rafters, the newest first. */
function Rafters({ held, nameOf, width, onOpen }: { held: TitleHold[]; nameOf: (id: number) => string; width: number; onOpen: (titleId: number) => void }) {
  const w = width - 2;
  return (
    <View style={[styles.card, { width }]}>
      <Image source={PICTURES.rafters} style={{ position: 'absolute', left: 0, top: -Math.round(w * 0.1), width: w, height: Math.round((w * 1900) / 1080) }} contentFit="fill" />
      <Svg style={{ position: 'absolute', left: 0, top: w * 1.3 }} width={w} height={w * 0.37}>
        <Defs><LinearGradient id="rafterFade" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={STAGE} stopOpacity={0} /><Stop offset="0.95" stopColor={STAGE} stopOpacity={1} /></LinearGradient></Defs>
        <Rect width={w} height={w * 0.37} fill="url(#rafterFade)" />
      </Svg>
      <View style={[styles.banners, { paddingTop: Math.round(w * 0.16) }]}>
        {held.map((h) => <View key={h.titleId} style={styles.cell}><Banner hold={h} name={nameOf(h.userId)} width={Math.floor(w / 3) - 5} onPress={() => onOpen(h.titleId)} /></View>)}
      </View>
    </View>
  );
}

// The banner's edge, on its picture's own 600 by 880, and the width its sizes are drawn for.
const EDGE = 'M79 62 V810 L300 711 L521 810 V62';
const DRAWN = 111;

/** One title: the cloth edged in its colour, its name (the last word on its own line), and who holds it. */
function Banner({ hold, name, width: w, onPress }: { hold: TitleHold; name: string; width: number; onPress: () => void }) {
  const hue = borderHue(hold.frame?.border);
  const h = Math.round(w * 1.62), k = w / DRAWN;
  const words = hold.title.replace(/ (?=\S+$)/, '\n');
  const size = useMemo(() => fitted(words.split('\n'), w * 0.68, (words.includes('\n') ? 16 : 20) * k), [words, w, k]);
  const id = `cloth${hold.titleId}`;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${hold.title}, held by ${name}. Everyone who held it`}
      style={({ pressed }) => [{ width: w, height: h }, pressed && styles.pressed]}>
      <Image source={PICTURES.cloth} style={StyleSheet.absoluteFill} contentFit="fill" />
      <Svg style={StyleSheet.absoluteFill} width={w} height={h} viewBox="0 0 600 880" preserveAspectRatio="none">
        <Defs><LinearGradient id={id} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={hue} stopOpacity={0.34} /><Stop offset="0.75" stopColor={hue} stopOpacity={0.04} /></LinearGradient></Defs>
        <Path d={`${EDGE} Z`} fill={`url(#${id})`} />
        <Path d={EDGE} fill="none" stroke={hue} strokeWidth={13} strokeLinejoin="miter" />
      </Svg>
      <View style={[styles.onCloth, { top: h * 0.12 }]}>
        <View style={{ height: 44 * k, justifyContent: 'center' }}>
          <Text fixed style={[styles.name, styles.centred, { fontSize: size, lineHeight: Math.round(size * 1.06) }]}>{words}</Text>
        </View>
        <View style={{ marginTop: 8 * k }}><Face id={hold.userId} name={name} size={Math.round(38 * k)} /></View>
        <Text fixed numberOfLines={1} style={[styles.holder, { fontSize: 12 * k, lineHeight: 16 * k, marginTop: 3 * k, maxWidth: w * 0.66 }]}>{name}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hall: { alignSelf: 'center', alignItems: 'center', gap: space.lg },
  split: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'center', gap: SPLIT_GAP },
  card: { borderRadius: radius.control, borderWidth: 1, borderColor: colors.border, backgroundColor: STAGE, overflow: 'hidden' },
  chip: { position: 'absolute', right: space.md, top: space.md, height: 26, paddingHorizontal: 10, borderRadius: 13, backgroundColor: colors.overlay, justifyContent: 'center' },
  foot: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingBottom: space.lg },
  name: { fontFamily: fonts.display, letterSpacing: 0.5, color: colors.text },
  centred: { textAlign: 'center' },
  banners: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', rowGap: space.md, paddingBottom: space.lg },
  cell: { width: '33.33%', alignItems: 'center' },
  onCloth: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  holder: { color: day ? colors.textMuted : '#C3CAD6', textAlign: 'center' },
  past: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 60 },
  rule: { borderTopWidth: 1, borderTopColor: colors.border },
  bold: { fontFamily: fonts.bold },
  pressed: { opacity: 0.6 },
  flex: { flex: 1 },
});
