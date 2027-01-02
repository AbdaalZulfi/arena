import { faceHero, type StatsMatch } from '@arena/shared';

import { Face } from '@/src/core/faces/Face';
import type { MlbbBootstrap } from '@/src/games/mlbb/api';

type Hero = MlbbBootstrap['heroes'][number];

/** The hero a player picked as their face (user decision 2026-12-12), or null for automatic. */
export function chosenHero(boot: MlbbBootstrap, userId: number): Hero | null {
  const heroId = boot.avatars.find((a) => a.userId === userId)?.heroId;
  return heroId ? (boot.heroes.find((h) => h.id === heroId) ?? null) : null;
}

/**
 * A player's face everywhere (PLAN.md 9.3d): the hero they picked, else the hero they've won with
 * most in these matches (faceHero), else none (their initials).
 */
export function faceOf(boot: MlbbBootstrap, matches: StatsMatch[], userId: number): Hero | null {
  return chosenHero(boot, userId) ?? seasonHeroOf(boot, matches, userId);
}

/**
 * A player's hero of the season in these matches (faceHero: won with most, ties by the role they win most
 * often in), whatever hero they picked as their face: the one behind the leader on Stats (owner 2026-12-19:
 * it follows the season by a fixed rule, never a pick or chance).
 */
export function seasonHeroOf(boot: MlbbBootstrap, matches: StatsMatch[], userId: number): Hero | null {
  const heroNames = new Map(boot.heroes.map((h) => [h.id, h.name]));
  const heroRoles = new Map(boot.heroes.map((h) => [h.id, h.secondaryRole ? [h.primaryRole, h.secondaryRole] : [h.primaryRole]]));
  const pick = faceHero(matches, userId, heroNames, heroRoles);
  return pick ? (boot.heroes.find((h) => h.id === pick.characterId) ?? null) : null;
}



/** A player's avatar on core screens (the profile card): their face this season. */
export function ProfileAvatar({ userId, name, size }: { leagueId: number; userId: number; name: string; size: number }) {
  return <Face userId={userId} name={name} size={size} />;
}
