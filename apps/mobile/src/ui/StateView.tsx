import { CloudOff, type LucideIcon } from 'lucide-react-native';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { colors, space } from '@/src/theme/tokens';
import { EmptyState, type EmptyAction } from '@/src/ui/EmptyState';

interface Props {
  loading?: boolean;
  /** A whole-screen empty or error state; defaults to the "couldn't load" look. */
  icon?: LucideIcon;
  title?: string;
  message?: string;
  action?: EmptyAction;
}

/** A centred loading spinner, or a whole-screen empty / error state. */
export function StateView({ loading, icon, title, message, action }: Props) {
  if (loading) {
    return (
      <View style={styles.root}>
        <ActivityIndicator color={colors.textMuted} />
      </View>
    );
  }
  return <EmptyState fill icon={icon ?? CloudOff} title={title ?? message ?? ''} body={title ? message : undefined} action={action} />;
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.edge },
});
