import { StyleSheet, View } from 'react-native';

import { Face } from '@/src/core/faces/Face';
import { useLeague } from '@/src/core/league/LeagueProvider';
import { useSession } from '@/src/core/session/SessionProvider';
import { Collection, type Prize } from '@/src/core/shell/Collection';
import { useTags, useWearTag, useWorn } from '@/src/core/tags/api';
import { Emblem, INK } from '@/src/core/tags/Tag';
import { Worn } from '@/src/core/tags/Worn';
import { fonts } from '@/src/theme/tokens';
import { StateView } from '@/src/ui/StateView';
import { Text } from '@/src/ui/Text';

/** Every tag, the hardest first. The one you wear stands after your name all over the app; tap it again to take it off. */
export function TagsScreen() {
  const { me } = useSession();
  const { current } = useLeague();
  const tags = useTags(current?.id ?? null);
  const wearTag = useWearTag(current?.id ?? null);
  const worn = useWorn(me?.id);
  if (!me) return <StateView message="Sign in to wear a tag." />;
  if (!tags.data) {
    return tags.isError
      ? <StateView message="Couldn't load the tags." action={{ label: 'Try again', onPress: () => void tags.refetch() }} />
      : <StateView loading />;
  }
  const prizes = tags.data.map((t): Prize => {
    const have = t.bests.find((b) => b.userId === me.id)?.best ?? 0, on = worn?.key === t.key;
    return {
      key: t.key,
      name: t.name,
      group: { name: t.rarity, colour: INK[t.rarity] },
      picture: (size) => <Emblem tag={t.key} size={size} />,
      how: t.how,
      best: t.need > 1 && have > 0 ? `Your best: ${have}` : undefined,
      mine: have >= t.need,
      on,
      wear: () => wearTag(on ? null : t.key),
    };
  });
  const preview = (
    <View style={styles.me}>
      <Face userId={me.id} name={me.name} size={52} />
      <Worn userId={me.id} size={40}><Text fixed numberOfLines={1} style={styles.name}>{me.name}</Text></Worn>
    </View>
  );
  return <Collection title="Tags" preview={preview} prizes={prizes} />;
}

const styles = StyleSheet.create({
  me: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  name: { fontFamily: fonts.display, fontSize: 36, lineHeight: 38, paddingTop: 3, letterSpacing: 0.5 },
});
