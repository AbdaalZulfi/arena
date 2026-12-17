import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { API_URL } from '@/src/core/config';
import { TitleFrame, FRAME_COLOURS, frameColour } from '@/src/core/faces/TitleFrame';
import { useLeague } from '@/src/core/league/LeagueProvider';
import { useSession } from '@/src/core/session/SessionProvider';
import { useLeagueCore } from '@/src/core/settings/useLeagueCore';
import { colors, fonts } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

export const initialsOf = (name: string) => {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words[0]![0]! + words[words.length - 1]![0]! : name.slice(0, 2)).toUpperCase();
};

/** Ornaments only from this size; smaller faces show the frame as a ring in its colour. */
const ORNAMENT_FROM = 40;

/** A player's photo for signed-in users (PLAN.md 9.3d); null for guests or players without one. */
function usePhoto(userId: number, version: number | null | undefined) {
  const { session, me } = useSession();
  const [token, setToken] = useState<string | null>(null);
  useEffect(() => {
    if (!me || version == null) return;
    let live = true;
    void session.accessToken().then((t) => live && setToken(t));
    return () => {
      live = false;
    };
  }, [me, version, session]);
  if (!me || version == null || !token) return null;
  return {
    uri: `${API_URL}/v1/photos/${userId}?v=${version}`,
    headers: { Authorization: `Bearer ${token}` },
    cacheKey: `photo-${userId}-${version}`,
  };
}

/**
 * A player's face everywhere (user decision 2026-12-17: no hero faces): their own photo, else their
 * initials, inside the frame of the title they wear. crowned: the amber ring of the leader, when they
 * wear no frame.
 */
export function Face({ userId, name, size, crowned }: { userId: number; name: string; size: number; crowned?: boolean }) {
  const { current } = useLeague();
  const core = useLeagueCore(current?.id ?? null);
  const member = core.data?.members.find((m) => m.userId === userId);
  const source = usePhoto(userId, member?.photo);
  const [failed, setFailed] = useState<boolean>(false);
  const frame = member?.frame ?? null;
  const ornaments = !!frame && size >= ORNAMENT_FROM;
  // The photo sits inside the frame: 70% of the box with ornaments, else inside a thin ring.
  const ring = frame && !ornaments ? 2 : crowned ? 2 : 1;
  const inner = ornaments ? Math.round(size * 0.7) : size - ring * 2;
  const ringColour = frame ? FRAME_COLOURS[frameColour(frame.colour)].mid : crowned ? colors.winner : colors.track;
  const photo = source && !failed;

  return (
    <View style={{ width: size, height: size }} accessible={false}>
      <View
        style={[
          styles.face,
          { width: inner, height: inner, borderRadius: inner / 2, left: (size - inner) / 2, top: (size - inner) / 2 },
          !ornaments && { borderWidth: ring, borderColor: ringColour },
        ]}>
        {photo ? (
          <Image source={source} style={styles.fill} contentFit="cover" cachePolicy="disk" onError={() => setFailed(true)} />
        ) : (
          <Text fixed style={[styles.initials, { fontSize: Math.round(inner * 0.34) }]}>
            {initialsOf(name)}
          </Text>
        )}
      </View>
      {ornaments && frame && <TitleFrame ornament={frame.ornament} colour={frame.colour} size={size} />}
    </View>
  );
}

const styles = StyleSheet.create({
  face: { position: 'absolute', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: colors.surfaceRaised },
  fill: { width: '100%', height: '100%' },
  initials: { fontFamily: fonts.extraBold, color: colors.text, letterSpacing: 0.5 },
});
