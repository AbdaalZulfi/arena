import { StatusBar } from 'expo-status-bar';
import { Download, Share2, X, type LucideIcon } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type Svg from 'react-native-svg';

import { preparePicture, sharePicture, type Picture } from '@/src/core/share/sharePicture';
import { useMlbbBootstrap, type MlbbBootstrap } from '@/src/games/mlbb/api';
import { POSTER, posterFile, posterShapes, posterSpec, type PosterSpec } from '@/src/games/mlbb/season/poster';
import { useInk, useSeason, type SeasonView } from '@/src/games/mlbb/season/useSeason';
import { useLayout } from '@/src/theme/layout';
import { colors, iconSize, radius, space } from '@/src/theme/tokens';
import { INK, toSvg, type InkGrid } from '@/src/ui/press/press';
import { Print } from '@/src/ui/press/Print';
import { PressButton } from '@/src/ui/press/PressButton';
import { StateView } from '@/src/ui/StateView';
import { IconButton } from '@/src/ui/IconButton';
import { Text } from '@/src/ui/Text';
import { useToast } from '@/src/ui/Toast';
import type { PressState } from '@/src/ui/pressState';

/** Matches before a new season has anything to show off; until then the poster is last season's. */
const ENOUGH = 3;

/** The season a poster shows: this one (null), or the last that ended while they're under ENOUGH matches into this one. */
function posterSeason(boot: MlbbBootstrap | undefined, userId: number): number | null {
  const played = boot?.matches.filter((m) => m.player1Id === userId || m.player2Id === userId).length ?? ENOUGH;
  const last = boot?.core.seasons.find((s) => s.endedAt);
  return played < ENOUGH && last ? last.id : null;
}

/**
 * The poster's shapes, redrawn only when what it says or the face changes: the season view is a new
 * object on every live update, its words mostly aren't.
 */
function usePosterShapes(spec: PosterSpec | null, grid: InkGrid | null) {
  const key = spec ? JSON.stringify(spec) : null;
  return useMemo(() => (key ? posterShapes(JSON.parse(key) as PosterSpec, grid) : []), [key, grid]);
}

/** A poster to share: what it says, the hero printed on it, its file name and what a screen reader says. */
export interface Poster {
  spec: PosterSpec;
  hero: number | null;
  file: string;
  label: string;
}

/** A season's poster. */
export const seasonPoster = (view: SeasonView): Poster => ({
  spec: posterSpec(view),
  hero: view.posterHero,
  file: posterFile(view),
  label: `${view.name}'s ${view.season.name} poster`,
});

/** The actions column beside the poster on a desktop. */
const ACTIONS = 280;

/** A player's poster on its own page, with Share (opened from the profile). */
export function SeasonPoster({ leagueId, userId, onClose }: { leagueId: number; userId: number; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  // Big screens: the close button sits in the corner and the poster takes the full height.
  const { wide } = useLayout();
  const { height } = useWindowDimensions();
  const boot = useMlbbBootstrap(leagueId).data;
  const season = useSeason(leagueId, posterSeason(boot, userId), userId);
  return (
    <View style={[styles.page, !season.view && styles.plain, { paddingTop: insets.top + space.xs, paddingBottom: insets.bottom + space.lg }]}>
      {/* The sheet is dark in every theme. */}
      {season.view && <StatusBar style="light" />}
      <View style={wide ? styles.closeWide : styles.top}>
        <IconButton icon={X} label="Close" onPress={onClose} color={season.view ? INK.paper : colors.text} />
      </View>
      {season.view ? (
        <PosterWithShare poster={seasonPoster(season.view)} maxHeight={height - insets.top - insets.bottom - (wide ? 80 : 160)} />
      ) : season.loading ? (
        <StateView loading />
      ) : (
        <StateView message="Couldn't load the season." action={{ label: 'Close', onPress: onClose }} />
      )}
    </View>
  );
}

/**
 * The poster small, for the profile beside Settings on a desktop (PLAN.md 8, user decision
 * 2026-12-17); the profile opens /poster to share it. The same drawing as the poster page.
 */
export function SeasonPosterPreview({ leagueId, userId, width }: { leagueId: number; userId: number; width: number }) {
  const boot = useMlbbBootstrap(leagueId).data;
  const { view } = useSeason(leagueId, posterSeason(boot, userId), userId);
  const { grid, settled } = useInk(view?.posterHero ?? null);
  const shapes = usePosterShapes(view ? posterSpec(view) : null, grid);
  // Nothing to show (no season, or not drawn yet): no empty sheet on the profile.
  if (!view || !settled) return null;
  return (
    <View style={[styles.poster, { width, height: (width * POSTER.height) / POSTER.width }]}>
      <Print key={grid ? 'ink' : 'type'} box={POSTER} shapes={shapes} sheet label={`${view.name}'s ${view.season.name} poster`} />
    </View>
  );
}

/** The poster as big as it fits, and the button that shares it as a picture. */
export function PosterWithShare({ poster, maxHeight, press = true }: { poster: Poster; maxHeight: number; press?: boolean }) {
  const toast = useToast();
  const { width } = useWindowDimensions();
  const { wide, desktop } = useLayout();
  const svg = useRef<Svg>(null);
  const { grid, settled } = useInk(poster.hero);
  const [busy, setBusy] = useState<boolean>(false);
  const shapes = usePosterShapes(poster.spec, grid);
  const file = poster.file;
  const picture = useMemo<Picture>(
    () => ({
      svg: toSvg(POSTER.width, POSTER.height, shapes),
      ...POSTER,
      name: file,
      capture: () => new Promise((resolve) => svg.current!.toDataURL(resolve, { ...POSTER })),
    }),
    [shapes, file],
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

  const save = useCallback(async () => {
    try {
      await downloadPicture(picture);
    } catch {
      toast.show({ message: "Couldn't save the poster. Try again." });
    }
  }, [picture, toast]);

  // Tablets and desktops (PLAN.md 8, user decision 2026-12-17): the poster at full height, Share and
  // Save beside it on a desktop, under it on a tablet. The picture itself doesn't change.
  if (wide) {
    const actions = desktop ? 0 : 52 * 2 + 12 + 28;
    const room = desktop ? width - ACTIONS - 56 - 96 : width - 96;
    const pw = Math.max(200, Math.min(room, ((maxHeight - actions) * POSTER.width) / POSTER.height));
    return (
      <View style={[styles.wrap, desktop ? styles.beside : styles.below]}>
        <View style={[styles.poster, { width: pw, height: (pw * POSTER.height) / POSTER.width }]}>
          {settled && <Print key={grid ? 'ink' : 'type'} ref={svg} box={POSTER} shapes={shapes} sheet press={press} label={poster.label} />}
        </View>
        <View style={styles.actions}>
          <PosterAction icon={Share2} title="Share" filled onPress={share} busy={busy} disabled={!settled} />
          {Platform.OS === 'web' && <PosterAction icon={Download} title="Save" onPress={save} disabled={!settled} />}
        </View>
      </View>
    );
  }

  const w = Math.min(width - space.edge * 2, (maxHeight * POSTER.width) / POSTER.height, 460);
  return (
    <View style={styles.wrap}>
      <View style={[styles.poster, { width: w, height: (w * POSTER.height) / POSTER.width }]}>
        {settled && <Print key={grid ? 'ink' : 'type'} ref={svg} box={POSTER} shapes={shapes} sheet press={press} label={poster.label} />}
      </View>
      <View style={[styles.action, { width: w }]}>
        <PressButton title="Share" onPress={share} busy={busy} disabled={!settled} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: INK.sheet },
  plain: { backgroundColor: colors.bg },
  top: { alignItems: 'flex-end', paddingHorizontal: space.sm },
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.lg },
  poster: { borderRadius: radius.control, overflow: 'hidden', backgroundColor: INK.sheet, borderWidth: 1, borderColor: INK.edge },
  action: { zIndex: 1 },
  beside: { flexDirection: 'row', gap: 56 },
  below: { gap: 28 },
  actions: { width: ACTIONS, gap: 12 },
  closeWide: { position: 'absolute', right: space.lg, top: space.md, zIndex: 2 },
});

/** Share (filled) and Save (outlined) beside the poster on big screens, in the print's colours. */
function PosterAction({ icon: Icon, title, filled, onPress, busy, disabled }: { icon: LucideIcon; title: string; filled?: boolean; onPress: () => void; busy?: boolean; disabled?: boolean }) {
  const ink = filled ? INK.sheet : INK.paper;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ busy, disabled }}
      disabled={busy || disabled}
      onPress={onPress}
      style={({ pressed, hovered }: PressState) => [actionStyles.root, filled ? actionStyles.filled : actionStyles.outline, (pressed || hovered || disabled) && actionStyles.dim]}>
      {busy ? (
        <ActivityIndicator color={ink} />
      ) : (
        <>
          <Icon size={iconSize.sm} strokeWidth={2} color={ink} />
          <Text variant="subheading" color={ink}>
            {title}
          </Text>
        </>
      )}
    </Pressable>
  );
}

/**
 * Save picture (web): the poster as a PNG download, also where the browser could share it. Drawn the
 * way sharePicture draws it (the SVG onto a canvas), so it's the same picture.
 */
async function downloadPicture(picture: Picture): Promise<void> {
  if (typeof document === 'undefined') return;
  const url = URL.createObjectURL(new Blob([picture.svg], { type: 'image/svg+xml' }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = picture.width;
    canvas.height = picture.height;
    canvas.getContext('2d')!.drawImage(image, 0, 0, picture.width, picture.height);
    const png = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('No picture'))), 'image/png'));
    const link = document.createElement('a');
    link.href = URL.createObjectURL(png);
    link.download = `${picture.name}.png`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  } finally {
    URL.revokeObjectURL(url);
  }
}

const actionStyles = StyleSheet.create({
  root: { minHeight: 52, borderRadius: radius.surface, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm, paddingHorizontal: space.lg },
  filled: { backgroundColor: INK.paper },
  outline: { borderWidth: 1, borderColor: INK.loss },
  dim: { opacity: 0.8 },
});
