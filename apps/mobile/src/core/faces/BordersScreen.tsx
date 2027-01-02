import { BorderSwatch, Face } from '@/src/core/faces/Face';
import { useBorders } from '@/src/core/faces/FaceActions';
import { useLeague } from '@/src/core/league/LeagueProvider';
import { useSession } from '@/src/core/session/SessionProvider';
import { useLeagueCore } from '@/src/core/settings/useLeagueCore';
import { Collection, type Prize } from '@/src/core/shell/Collection';
import { useTitleHolds } from '@/src/core/tournaments/api';
import { StateView } from '@/src/ui/StateView';

/** The borders: yours first, tapped to wear; then the rest of the league's, which say how to get them. */
export function BordersScreen() {
  const { me } = useSession();
  const { current } = useLeague();
  const core = useLeagueCore(current?.id ?? null);
  const holds = useTitleHolds(current?.id ?? null);
  const { borders, worn, wear } = useBorders(current?.id ?? null);
  if (!core.data || !holds.data) {
    return core.isError || holds.isError
      ? <StateView message="Couldn't load the borders." action={{ label: 'Try again', onPress: () => { void core.refetch(); void holds.refetch(); } }} />
      : <StateView loading />;
  }
  if (!me) return <StateView message="Sign in to wear a border." />;
  const nameOf = (id: number) => core.data.members.find((m) => m.userId === id)?.name ?? 'whoever holds it';
  const all: Omit<Prize, 'mine' | 'on' | 'wear'>[] = [
    { key: 'champion', name: borders.find((b) => b.key === 'champion')?.label ?? 'Season champion', picture: (size) => <BorderSwatch frame={CHAMPION} size={size} />, how: 'Win a season' },
    ...holds.data.filter((h) => h.until == null && h.frame).map((h) => ({
      key: `t${h.titleId}`, name: h.title, picture: (size: number) => <BorderSwatch frame={h.frame!} size={size} />, how: h.userId === me.id ? 'Yours while you hold the title' : `Win the title from ${nameOf(h.userId)}`,
    })),
  ];
  const prizes = all
    .map((x): Prize => {
      const mine = borders.find((b) => b.key === x.key);
      return { ...x, mine: !!mine, on: !!mine && mine.label === worn, wear: () => mine && wear(mine) };
    })
    .sort((a, b) => Number(b.mine) - Number(a.mine));
  return <Collection title="Borders" preview={<Face userId={me.id} name={me.name} size={132} />} prizes={prizes} />;
}

const CHAMPION = { ornament: 'laurel', colour: 'gold', border: 'royal' };
