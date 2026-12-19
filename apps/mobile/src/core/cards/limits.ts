import { CalendarDays, Crown, Flag, Flame, Trophy, type LucideIcon } from 'lucide-react-native';

/**
 * How often a card can be played (its cooldown in the deck), as a small icon for lists of cards (owner
 * 2026-12-19: the "Once per tournament" words crowd a row; an icon says it, the card itself still spells
 * it out). `label`: what the icon means, for a screen reader.
 */
const LIMITS: Record<string, { icon: LucideIcon; label: string }> = {
  tournament: { icon: Trophy, label: 'Once per tournament' },
  season: { icon: CalendarDays, label: 'Once per season' },
  week: { icon: CalendarDays, label: 'Once a week' },
  final: { icon: Flag, label: 'In a final' },
  title_fight: { icon: Crown, label: 'Every title fight' },
  once: { icon: Flame, label: 'Used up when you play it' },
};

export const limitOf = (cooldown: string) => LIMITS[cooldown] ?? null;

/** A card's text without its last sentence about how often it can be played: the icon says that. */
export const withoutLimit = (description: string) =>
  description.replace(/\s*(Once (per|a) [a-z ]+|Every title fight|Used up when you play it)\.\s*$/i, '');
