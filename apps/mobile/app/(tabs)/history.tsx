import { useSession } from '@/src/core/session/SessionProvider';
import { GuestNote } from '@/src/core/shell/GuestNote';
import { ModuleScreen } from '@/src/core/shell/ModuleScreen';
import { View } from 'react-native';

import { space } from '@/src/theme/tokens';

/** Every match: signed in only (owner 2026-12-18: guests get a taste, not everything). */
export default function HistoryTab() {
  const { me } = useSession();
  if (!me) {
    return (
      <View style={{ padding: space.edge }}>
        <GuestNote text="Sign in to see every match." />
      </View>
    );
  }
  return <ModuleScreen screen="History" />;
}
