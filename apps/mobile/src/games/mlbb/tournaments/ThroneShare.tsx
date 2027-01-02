import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Svg, { Circle, ClipPath, Defs, G, Image, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { outline } from '@/src/core/cards/outline';
import { BORDER_BOX, borderImage, initialsOf, usePhoto } from '@/src/core/faces/Face';
import { useLeague } from '@/src/core/league/LeagueProvider';
import { useLeagueCore } from '@/src/core/settings/useLeagueCore';
import { localPicture, type PictureSource } from '@/src/core/share/localPicture';
import { preparePicture, sharePicture, type Picture } from '@/src/core/share/sharePicture';
import { useWorn } from '@/src/core/tags/api';
import { EMBLEMS } from '@/src/core/tags/Tag';
import { fitted } from '@/src/core/tournaments/TournamentCard';
import { CROWN, FILM_ART, GOLD, type Person, SEAT } from '@/src/games/mlbb/tournaments/recapShots';
import { GREY, NIGHT, WHITE } from '@/src/games/mlbb/season/Film';
import { PressButton } from '@/src/ui/press/PressButton';
import { useToast } from '@/src/ui/Toast';

const W = 1080, H = 1920;
/** The scene is 1 wide and 2 tall: on a 9 by 16 picture it loses a little at the top and the bottom. */
const TALL = W * 2, LIFT = (H - TALL) / 2;
const SEAT_X = W / 2, SEAT_Y = LIFT + TALL * SEAT, FACE = W * 0.33, CROWN_W = W * 0.3;

interface Placed { uri: string; x: number; y: number; w: number; h: number; round?: boolean; photo?: boolean }
interface Line { d: string; ink: string }

/**
 * Share on the last shot (owner 2027-01-02: the throne is what you share, not the "carried by" poster): the
 * champion on the throne as one 1080 x 1920 picture, drawn whole so it looks the same from a phone and a browser.
 */
export function ThroneShare({ person, title, how }: { person: Person; title: string; how: string }) {
  const toast = useToast();
  const { current } = useLeague();
  const member = useLeagueCore(current?.id ?? null).data?.members.find((m) => m.userId === person.id);
  const photo = usePhoto(person.id, member?.photo);
  const tag = useWorn(person.id);
  const border = member?.frame?.border ?? null;
  const svg = useRef<Svg>(null);
  const [pictures, setPictures] = useState<Placed[] | null>(null);
  const [drawn, setDrawn] = useState<number>(0);
  const [busy, setBusy] = useState<boolean>(false);

  const inner = border ? FACE / BORDER_BOX : FACE;
  const size = fitted([person.name], tag ? 720 : 900, 230), emblem = tag ? size * 0.72 : 0;
  const lines = useMemo<Line[]>(() => {
    const name = outline(person.name, size, { letterSpacing: size * 0.01 });
    const left = W / 2 - (name.width + (emblem ? emblem + 18 : 0)) / 2;
    return [
      { d: outline(person.name, size, { x: left, y: 1652, letterSpacing: size * 0.01 }).d, ink: GOLD },
      { d: outline(title, Math.min(88, fitted([title], 900, 88)), { x: W / 2, y: 1758, letterSpacing: 2, anchor: 'middle' }).d, ink: WHITE },
      { d: outline(how, 44, { x: W / 2, y: 1826, letterSpacing: 2, anchor: 'middle' }).d, ink: GREY },
    ];
  }, [person.name, title, how, size, emblem]);
  const nameWidth = useMemo(() => outline(person.name, size, { letterSpacing: size * 0.01 }).width, [person.name, size]);

  const photoKey = photo?.cacheKey ?? null;
  const waiting = member?.photo != null && !photo;
  useEffect(() => {
    if (!member || waiting) return;
    let live = true;
    const box = (c: number, s: number) => ({ x: SEAT_X - s / 2, y: c - s / 2, w: s, h: s });
    const wanted: [PictureSource, Omit<Placed, 'uri'>][] = [
      [FILM_ART.champion!, { x: 0, y: LIFT, w: W, h: TALL }],
      ...(photo ? [[photo, { ...box(SEAT_Y, inner), round: true, photo: true }] as [PictureSource, Omit<Placed, 'uri'>]] : border ? [[{ uri: borderImage(border, false, true) }, { ...box(SEAT_Y, inner), round: true }] as [PictureSource, Omit<Placed, 'uri'>]] : []),
      ...(border ? [[{ uri: borderImage(border, false) }, box(SEAT_Y, FACE)] as [PictureSource, Omit<Placed, 'uri'>]] : []),
      [CROWN, { x: SEAT_X - CROWN_W / 2, y: SEAT_Y - FACE / 2 - CROWN_W * 0.66, w: CROWN_W, h: CROWN_W * 0.8333 }],
      ...(tag ? [[EMBLEMS[tag.key]!, { x: W / 2 + (nameWidth - emblem + 18) / 2, y: 1652 - size * 0.35 - emblem / 2, w: emblem, h: emblem }] as [PictureSource, Omit<Placed, 'uri'>]] : []),
    ];
    setDrawn(0);
    // Everything but the throne itself may be missing (no signal): the picture goes without it.
    void Promise.all(wanted.map(([source, at], i) => localPicture(source).then((uri) => ({ uri, ...at }), (e: unknown) => {
      if (i === 0) throw e;
      return null;
    })))
      .then((all) => live && setPictures(all.filter((p) => p !== null)))
      .catch(() => live && setPictures(null));
    return () => {
      live = false;
    };
    // The photo's address is a new object every time; its key says when it's another photo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [member?.userId, waiting, photoKey, border, tag?.key, inner, size, emblem, nameWidth]);

  const initials = pictures?.some((p) => p.photo) ? null : outline(initialsOf(person.name), inner * 0.46, { x: SEAT_X, y: SEAT_Y + inner * 0.16, letterSpacing: 2, anchor: 'middle' }).d;
  const picture = useMemo<Picture | null>(() => pictures && {
    svg: asSvg(pictures, lines, initials, inner),
    width: W,
    height: H,
    name: ['arena', person.name, title].join('-').normalize('NFD').replace(/[^A-Za-z0-9]+/g, '-').toLowerCase(),
    capture: () => new Promise((resolve) => svg.current!.toDataURL(resolve, { width: W, height: H })),
  }, [pictures, lines, initials, inner, person.name, title]);
  const ready = !!picture && (Platform.OS === 'web' || drawn >= (pictures?.length ?? 0));
  useEffect(() => {
    if (picture) preparePicture(picture);
  }, [picture]);

  const share = useCallback(async () => {
    if (!picture) return;
    setBusy(true);
    try {
      const { saved } = await sharePicture(picture);
      if (saved) toast.show({ message: 'Picture saved to your downloads.' });
    } catch {
      toast.show({ message: "Couldn't share the picture. Try again." });
    } finally {
      setBusy(false);
    }
  }, [picture, toast]);

  return (
    <>
      {/* A phone takes the picture from a drawing on the screen: this one, too small and faint to see. */}
      {Platform.OS !== 'web' && pictures && (
        <View style={styles.hidden} pointerEvents="none" aria-hidden importantForAccessibility="no-hide-descendants">
          <Svg ref={svg} width="100%" height="100%" viewBox={`0 0 ${W} ${H}`}>
            <Defs>
              <ClipPath id="shareFace"><Circle cx={SEAT_X} cy={SEAT_Y} r={inner / 2} /></ClipPath>
              <LinearGradient id="shareFoot" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={NIGHT} stopOpacity={0} /><Stop offset="0.55" stopColor={NIGHT} stopOpacity={0.85} /><Stop offset="1" stopColor={NIGHT} stopOpacity={1} /></LinearGradient>
            </Defs>
            <Rect width={W} height={H} fill={NIGHT} />
            {pictures.map((p, i) => {
              const image = <Image key={p.uri} href={{ uri: p.uri }} x={p.x} y={p.y} width={p.w} height={p.h} preserveAspectRatio={p.round ? 'xMidYMid slice' : 'xMidYMid meet'} onLoad={() => setDrawn((n) => n + 1)} />;
              return (
                <G key={p.uri}>
                  {p.round ? <G clipPath="url(#shareFace)">{image}</G> : image}
                  {i === 0 && <Rect y={H * 0.68} width={W} height={H * 0.32} fill="url(#shareFoot)" />}
                  {i === 0 && <Circle cx={SEAT_X} cy={SEAT_Y} r={inner / 2} fill={PLATE} />}
                </G>
              );
            })}
            {initials && <Path d={initials} fill={WHITE} />}
            {lines.map((l) => <Path key={l.d} d={l.d} fill={l.ink} />)}
          </Svg>
        </View>
      )}
      <PressButton title="Share" onPress={share} busy={busy} disabled={!ready} />
    </>
  );
}

/** The circle behind initials with no border. */
const PLATE = '#2A3444';

/** The same picture written out, for a browser to turn into a PNG. */
function asSvg(pictures: Placed[], lines: Line[], initials: string | null, inner: number): string {
  const image = (p: Placed) => `<image href="${p.uri}" x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" preserveAspectRatio="xMidYMid ${p.round ? 'slice' : 'meet'}"${p.round ? ' clip-path="url(#f)"' : ''}/>`;
  const [scene, ...rest] = pictures;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs><clipPath id="f"><circle cx="${SEAT_X}" cy="${SEAT_Y}" r="${inner / 2}"/></clipPath><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${NIGHT}" stop-opacity="0"/><stop offset="0.55" stop-color="${NIGHT}" stop-opacity="0.85"/><stop offset="1" stop-color="${NIGHT}"/></linearGradient></defs>`
    + `<rect width="${W}" height="${H}" fill="${NIGHT}"/>${scene ? image(scene) : ''}<rect y="${H * 0.68}" width="${W}" height="${H * 0.32}" fill="url(#g)"/><circle cx="${SEAT_X}" cy="${SEAT_Y}" r="${inner / 2}" fill="${PLATE}"/>`
    + rest.map(image).join('') + (initials ? `<path d="${initials}" fill="${WHITE}"/>` : '') + lines.map((l) => `<path d="${l.d}" fill="${l.ink}"/>`).join('') + '</svg>';
}

const styles = StyleSheet.create({
  hidden: { position: 'absolute', left: 0, bottom: 0, width: 27, height: 48, opacity: 0.011 },
});
