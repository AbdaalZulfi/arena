import { StatusBar } from 'expo-status-bar';
import { X } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type Svg from 'react-native-svg';

import { preparePicture, sharePicture, type Picture } from '@/src/core/share/sharePicture';
import { useMlbbBootstrap } from '@/src/games/mlbb/api';
import { POSTER, posterFile, posterShapes } from '@/src/games/mlbb/season/poster';
import { useInk, useSeason, type SeasonView } from '@/src/games/mlbb/season/useSeason';
import { colors, radius, space } from '@/src/theme/tokens';
import { INK, toSvg } from '@/src/ui/press/press';
import { Print } from '@/src/ui/press/Print';
import { PressButton } from '@/src/ui/press/PressButton';
import { StateView } from '@/src/ui/StateView';
import { IconButton } from '@/src/ui/IconButton';
import { useToast } from '@/src/ui/Toast';

/** Matches before a new season has anything to show off; until then the poster is last season's. */
const ENOUGH = 3;

/** A player's poster on its own page, with Share (opened from the profile). */
export function SeasonPoster({ leagueId, userId, onClose }: { leagueId: number; userId: number; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const boot = useMlbbBootstrap(leagueId).data;
  const played = boot?.matches.filter((m) => m.player1Id === userId || m.player2Id === userId).length ?? ENOUGH;
  const last = boot?.core.seasons.find((s) => s.endedAt);
  const season = useSeason(leagueId, played < ENOUGH && last ? last.id : null, userId);
  return (
    <View style={[styles.page, !season.view && styles.plain, { paddingTop: insets.top + space.xs, paddingBottom: insets.bottom + space.lg }]}>
      {/* The sheet is dark in every theme. */}
      {season.view && <StatusBar style="light" />}
      <View style={styles.top}>
        <IconButton icon={X} label="Close" onPress={onClose} color={season.view ? INK.paper : colors.text} />
      </View>
      {season.view ? (
        <PosterWithShare view={season.view} maxHeight={height - insets.top - insets.bottom - 160} />
      ) : season.loading ? (
        <StateView loading />
      ) : (
        <StateView message="Couldn't load the season." action={{ label: 'Close', onPress: onClose }} />
      )}
    </View>
  );
}

/** The poster as big as it fits, and the button that shares it as a picture. */
export function PosterWithShare({ view, maxHeight, press = true }: { view: SeasonView; maxHeight: number; press?: boolean }) {
  const toast = useToast();
  const { width } = useWindowDimensions();
  const svg = useRef<Svg>(null);
  const { grid, settled } = useInk(view.posterHero);
  const [busy, setBusy] = useState<boolean>(false);
  const shapes = useMemo(() => posterShapes(view, grid), [view, grid]);
  const picture = useMemo<Picture>(
    () => ({
      svg: toSvg(POSTER.width, POSTER.height, shapes),
      ...POSTER,
      name: posterFile(view),
      capture: () => new Promise((resolve) => svg.current!.toDataURL(resolve, { ...POSTER })),
    }),
    [shapes, view],
  );
  useEffect(() => {
    if (settled) preparePicture(picture);
  }, [settled, picture]);

  const share = useCallback(async () => {
    setBusy(true);
    try {
      const { saved } = await sharePicture(picture);
      if (saved) toast.show({ message: 'Poster saved to your downloads.' });
    } catch {
      toast.show({ message: "Couldn't share the poster. Try again." });
    } finally {
      setBusy(false);
    }
  }, [picture, toast]);

  const w = Math.min(width - space.edge * 2, (maxHeight * POSTER.width) / POSTER.height, 460);
  return (
    <View style={styles.wrap}>
      <View style={[styles.poster, { width: w, height: (w * POSTER.height) / POSTER.width }]}>
        {settled && <Print key={grid ? 'ink' : 'type'} ref={svg} box={POSTER} shapes={shapes} sheet press={press} label={`${view.name}'s ${view.season.name} poster`} />}
      </View>
      <View style={[styles.action, { width: w }]}>
        <PressButton title="Share poster" onPress={share} busy={busy} disabled={!settled} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: INK.sheet },
  plain: { backgroundColor: colors.bg },
  top: { alignItems: 'flex-end', paddingHorizontal: space.sm },
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.lg },
  poster: { borderRadius: radius.control, overflow: 'hidden', backgroundColor: INK.sheet, borderWidth: 1, borderColor: '#243044' },
  action: { zIndex: 1 },
});
