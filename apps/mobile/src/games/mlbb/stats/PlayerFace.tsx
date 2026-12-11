import { StyleSheet, View } from 'react-native';

import { useSession } from '@/src/core/session/SessionProvider';
import type { MlbbBootstrap } from '@/src/games/mlbb/api';
import { HeroTile } from '@/src/games/mlbb/heroes/HeroTile';
import { colors, fonts } from '@/src/theme/tokens';
import { roleFill } from '@/src/ui/roleIcons';
import { Text } from '@/src/ui/Text';

type Hero = MlbbBootstrap['heroes'][number];
type Role = MlbbBootstrap['roles'][number];

interface Props {
  /** The player's name: their initials when there's no portrait. */
  name: string;
  /** Their signature hero this season (signatureHero), or null. */
  hero: Hero | null;
  roles: Role[];
  size: number;
  /** The leader: amber ring. */
  crowned?: boolean;
}

export const initialsOf = (name: string) => {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words[0]![0]! + words[words.length - 1]![0]! : name.slice(0, 2)).toUpperCase();
};

/**
 * A player's face in Stats (PLAN.md 8.4): the portrait of the hero they've picked most this season
 * (signatureHero, ties to the role they play most), round. Guests can't load portraits, and a
 * player with no picks has no hero: both show the player's initials instead, so it never shows a
 * hero's initials as if they were the player's. The leader gets the amber ring.
 */
export function PlayerFace({ name, hero, roles, size, crowned }: Props) {
  const { me } = useSession();
  const ring = crowned ? 2 : 1;
  const inner = size - ring * 2;
  const withPortrait = !!me && !!hero?.hasPortrait;
  const role = hero ? roles.find((r) => r.name === hero.primaryRole) : undefined;
  return (
    <View
      style={[styles.ring, { width: size, height: size, borderRadius: size / 2, borderWidth: ring }, crowned && styles.crowned]}
      accessible={false}>
      {withPortrait && hero ? (
        <HeroTile name={name} fill={roleFill(hero.primaryRole, role?.color)} size={inner} portraitId={hero.id} round />
      ) : (
        <View style={[styles.initials, { width: inner, height: inner, borderRadius: inner / 2 }]}>
          <Text fixed style={[styles.text, { fontSize: Math.round(inner * 0.34) }]}>
            {initialsOf(name)}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  ring: { alignItems: 'center', justifyContent: 'center', borderColor: colors.track, overflow: 'hidden' },
  crowned: { borderColor: colors.winner },
  initials: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceRaised },
  text: { fontFamily: fonts.extraBold, color: colors.text, letterSpacing: 0.5 },
});
