import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useId } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { Worn } from '@/src/core/tags/Worn';
import { FORMAT_NAMES, headline, type Tournament } from '@/src/core/tournaments/api';
import { fitted, wonAgo } from '@/src/core/tournaments/TournamentCard';
import { ART, STAGE } from '@/src/core/tournaments/TypePicture';
import { gameModules } from '@/src/games/registry';
import { colors, fonts, radius, space } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

const HEIGHT = 76, FACE = 40, NAME = 30;
/** The wide picture, small enough that its object fills the left end; the words start after it. */
const ART_W = 196, ART_H = Math.round((ART_W * 860) / 1800), ART_LEFT = -12, WORDS = 122;
/** Where the picture starts to melt into the card, and where it's gone. */
const MELT = 86, GONE = 172;

/**
 * A tournament that's over, slim enough for a page of them (owner 2027-01-02, picked from three): its picture on the
 * left, who won it with the title and the day under their name, and their face. One that was called off keeps its
 * title, and nobody won it.
 */
export function PastTournament({ tournament: t, leagueId, gameId, nameOf, width: w }: {
  tournament: Tournament;
  leagueId: number;
  gameId: string | undefined;
  nameOf: (id: number | null | undefined) => string;
  width: number;
}) {
  const router = useRouter();
  // Gradient ids are page-wide on the web.
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const Avatar = gameId ? gameModules[gameId]?.ProfileAvatar : undefined;
  const champion = t.championUserId ?? null;
  const won = champion !== null;
  const name = won ? nameOf(champion) : headline(t, nameOf);
  const title = won ? (t.stake?.title ? 'Both titles' : t.title) : 'Nobody won it';
  const size = fitted([name], w - WORDS - space.md * 2 - (won ? FACE + space.md : 0), NAME);
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push(`/tournaments/${t.id}`)}
      accessibilityLabel={`${won ? `${name} won ${headline(t, nameOf)}` : `${name}, cancelled`}, ${FORMAT_NAMES[t.format] ?? t.format}. Open the tournament`}
      style={({ pressed }) => [styles.card, { width: w }, pressed && styles.pressed]}>
      <Image source={ART[t.format]?.wide} style={styles.art} contentFit="cover" />
      <Svg style={StyleSheet.absoluteFill} width={w} height={HEIGHT} pointerEvents="none">
        <Defs>
          <LinearGradient id={`p${uid}`} gradientUnits="userSpaceOnUse" x1={MELT} y1="0" x2={GONE} y2="0">
            <Stop offset="0" stopColor={STAGE} stopOpacity={0} />
            <Stop offset="1" stopColor={STAGE} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect x={MELT} width={w - MELT} height={HEIGHT} fill={`url(#p${uid})`} />
      </Svg>
      <View style={styles.row}>
        <View style={styles.flex}>
          <Worn userId={won ? champion : null} size={Math.round(size * 0.9)}><Text fixed numberOfLines={1} style={[styles.name, { fontSize: size }]}>{name}</Text></Worn>
          <Text variant="small" muted numberOfLines={1}>{`${title} · ${won ? wonAgo(t.endedAt ?? t.createdAt).replace('Won ', '') : 'Cancelled'}`}</Text>
        </View>
        {won && Avatar && <Avatar leagueId={leagueId} userId={champion} name={name} size={FACE} />}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { height: HEIGHT, borderRadius: radius.control, borderWidth: 1, borderColor: colors.border, backgroundColor: STAGE, overflow: 'hidden' },
  pressed: { opacity: 0.8 },
  art: { position: 'absolute', left: ART_LEFT, top: (HEIGHT - ART_H) / 2, width: ART_W, height: ART_H },
  row: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingLeft: WORDS, paddingRight: space.md },
  flex: { flex: 1 },
  name: { fontFamily: fonts.display, letterSpacing: 0.5, lineHeight: 32, color: colors.text },
});
