import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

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

/**
 * Animated borders (owner 2026-12-18; made in tools/borders, served with the website from /borders): an
 * image BORDER_BOX times the face's width, laid over it. `<id>.webp` moves, `<id>.png` is its still for
 * small faces and Reduce Motion; `<id>-inner.*` fills the circle behind initials when there's no photo.
 */
export const BORDER_BOX = 1.36;
/** Faces this big and bigger move; lists of small faces stay still (battery). */
const MOVES_FROM = 64;
/** One more each time a border's pictures change, or phones keep the old ones. */
const BORDERS_VERSION = 2;
const BORDERS =
  Platform.OS === 'web' ? '/borders' : API_URL.endsWith('/api') ? `${API_URL.slice(0, -4)}/borders` : 'https://arena.abdaalrana.com/borders';
export const borderImage = (id: string, moving: boolean, inner = false) =>
  `${BORDERS}/${id}${inner ? '-inner' : ''}.${moving ? 'webp' : 'png'}?v=${BORDERS_VERSION}`;

/** A title's frame: its drawn ornament and colour, and its border image when it has one. */
export interface Frame {
  ornament: string;
  colour: string;
  border?: string | null;
}

/**
 * A border on its own (the Change border list): the frame around its own inner picture, nobody's face
 * in it, so a list of them reads as things to wear instead of the same photo again and again.
 */
export function BorderSwatch({ frame, size }: { frame: Frame; size: number }) {
  const [failed, setFailed] = useState<boolean>(false);
  const border = frame.border && !failed ? frame.border : null;
  const inner = border ? Math.round(size / BORDER_BOX) : Math.round(size * 0.7);
  return (
    <View style={{ width: size, height: size }} accessible={false}>
      <View style={[styles.face, styles.hole, { width: inner, height: inner, borderRadius: inner / 2, left: (size - inner) / 2, top: (size - inner) / 2 }]}>
        {border && <Image source={borderImage(border, false, true)} style={styles.fill} contentFit="cover" cachePolicy="disk" />}
      </View>
      {border ? (
        <Image source={borderImage(border, false)} style={StyleSheet.absoluteFill} contentFit="contain" cachePolicy="disk" onError={() => setFailed(true)} />
      ) : (
        <TitleFrame ornament={frame.ornament} colour={frame.colour} size={size} />
      )}
    </View>
  );
}

/** A player's photo for signed-in users (PLAN.md 9.3d); null for guests or players without one. */
export function usePhoto(userId: number, version: number | null | undefined) {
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
export function Face({ userId, name, size, crowned }: {
  userId: number;
  name: string;
  size: number;
  crowned?: boolean;
}) {
  const { current } = useLeague();
  const core = useLeagueCore(current?.id ?? null);
  const member = core.data?.members.find((m) => m.userId === userId);
  const source = usePhoto(userId, member?.photo);
  const [failed, setFailed] = useState<boolean>(false);
  const [noBorder, setNoBorder] = useState<string | null>(null);
  const calm = useReducedMotion();
  const frame = member?.frame ?? null;
  // The border image, unless it couldn't be loaded (then the drawn frame, as before borders).
  const wanted = frame?.border ?? null;
  const border = wanted && wanted !== noBorder && size >= 28 ? wanted : null;
  const moving = !calm && size >= MOVES_FROM;
  const ornaments = !border && !!frame && size >= ORNAMENT_FROM;
  // The photo sits inside the frame: the border's clear circle, 70% of the box with ornaments, else inside a thin ring.
  const ring = border ? 0 : frame && !ornaments ? 2 : crowned ? 2 : 1;
  const inner = border ? Math.round(size / BORDER_BOX) : ornaments ? Math.round(size * 0.7) : size - ring * 2;
  const ringColour = frame ? FRAME_COLOURS[frameColour(frame.colour)].mid : crowned ? colors.winner : colors.track;
  const photo = source && !failed;

  return (
    <View style={{ width: size, height: size }} accessible={false}>
      <View
        style={[
          styles.face,
          { width: inner, height: inner, borderRadius: inner / 2, left: (size - inner) / 2, top: (size - inner) / 2 },
          !ornaments && !border && { borderWidth: ring, borderColor: ringColour },
        ]}>
        {photo ? (
          <Image source={source} style={styles.fill} contentFit="cover" cachePolicy="disk" onError={() => setFailed(true)} />
        ) : (
          <>
            {/* No photo: the border paints the circle behind the initials too. */}
            {border && <Image source={borderImage(border, moving, true)} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="disk" autoplay={moving} />}
            {/* The initials in the app's tall poster letters (owner 2026-12-19: the heavy round ones looked ugly). */}
            <Text fixed style={[styles.initials, border && styles.onBorder, { fontSize: Math.round(inner * 0.46), lineHeight: Math.round(inner * 0.46), paddingTop: Math.round(inner * 0.045) }]}>
              {initialsOf(name)}
            </Text>
          </>
        )}
      </View>
      {border && (
        <Image source={borderImage(border, moving)} style={StyleSheet.absoluteFill} contentFit="contain" cachePolicy="disk" autoplay={moving}
          onError={() => setNoBorder(border)} pointerEvents="none" />
      )}
      {ornaments && frame && <TitleFrame ornament={frame.ornament} colour={frame.colour} size={size} />}
    </View>
  );
}

const styles = StyleSheet.create({
  face: { position: 'absolute', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: colors.surfaceRaised },
  fill: { width: '100%', height: '100%' },
  hole: { backgroundColor: colors.bg },
  initials: { fontFamily: fonts.display, color: colors.text, letterSpacing: 1, textAlign: 'center', includeFontPadding: false },
  // Over a border's inner picture (dark in every theme): white, with a soft shadow to stand off it.
  onBorder: { color: '#F9FAFB', textShadowColor: 'rgba(0,0,0,0.55)', textShadowRadius: 4, textShadowOffset: { width: 0, height: 1 } },
});
