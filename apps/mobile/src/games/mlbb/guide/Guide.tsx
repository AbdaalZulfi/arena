import { BookOpen } from 'lucide-react-native';

import { FightScreen } from '@/src/games/mlbb/guide/FightScreen';
import { HeroGuideScreen } from '@/src/games/mlbb/guide/HeroGuideScreen';
import { HeroesScreen } from '@/src/games/mlbb/guide/HeroesScreen';
import { DifferencesScreen, EmblemsScreen, ItemsScreen, SpellsScreen, ThingScreen } from '@/src/games/mlbb/guide/ThingScreens';
import { GuideProvider, useGuide } from '@/src/games/mlbb/guide/useGuide';
import { StateView } from '@/src/ui/StateView';

/**
 * The MLBB guide (PLAN.md 8.9), opened from Play's header: /guide is the heroes, then hero/:id,
 * hero/:id/against/:enemy, items, emblems, spells, differences (admins) and thing/:key. One loader for all of them, so a page opens at once from the one before.
 */
export function Guide({ leagueId, path, params }: { leagueId: number; path: string[]; params: Record<string, string | undefined> }) {
  const { guide, signedOut, loading, failed, retry } = useGuide(leagueId);
  if (signedOut) return <StateView icon={BookOpen} title="Sign in to read about heroes" />;
  if (loading) return <StateView loading />;
  if (failed || !guide) return <StateView message="Couldn't load the heroes." action={{ label: 'Try again', onPress: retry }} />;

  const [first, second, third, fourth] = path;
  let page = <HeroesScreen />;
  if (first === 'hero') {
    const entry = guide.entry(Number(second));
    const enemy = third === 'against' ? guide.entry(Number(fourth)) : undefined;
    if (entry && enemy && enemy !== entry) page = <FightScreen key={`${entry.hero.id}-${enemy.hero.id}`} entry={entry} enemy={enemy} />;
    else page = entry ? <HeroGuideScreen key={entry.hero.id} entry={entry} open={params.thing} /> : <StateView icon={BookOpen} title="No details for this hero yet" />;
  } else if (first === 'items') page = <ItemsScreen />;
  else if (first === 'emblems') page = <EmblemsScreen />;
  else if (first === 'spells') page = <SpellsScreen />;
  else if (first === 'differences') page = <DifferencesScreen />;
  else if (first === 'thing') {
    const thing = guide.thing(second ?? '');
    page = thing ? <ThingScreen key={thing.key} thing={thing} /> : <StateView icon={BookOpen} title="Nothing by that name" />;
  }
  return <GuideProvider guide={guide}>{page}</GuideProvider>;
}
