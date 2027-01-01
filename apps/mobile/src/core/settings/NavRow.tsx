import { ChevronRight, type LucideIcon } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';

import { colors, iconSize, iconStroke } from '@/src/theme/tokens';
import { IconPlate } from '@/src/ui/IconPlate';
import { Row } from '@/src/ui/List';
import { Text } from '@/src/ui/Text';

/** A settings row that opens something (a sheet, a panel, a page): icon, title, a line under it or a value, chevron. */
export function NavRow({
  icon: Icon,
  title,
  summary,
  value,
  label,
  divider,
  onPress,
}: {
  icon: LucideIcon;
  title: string;
  summary?: string;
  value?: string;
  label?: string;
  divider?: boolean;
  onPress: () => void;
}) {
  return (
    <Row divider={divider} onPress={onPress} label={label ?? (summary ? `${title}, ${summary}` : title)}>
      <IconPlate icon={Icon} />
      <View style={styles.flex}>
        <Text numberOfLines={1}>{title}</Text>
        {summary ? (
          <Text variant="small" muted numberOfLines={1}>
            {summary}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text muted numeric>
          {value}
        </Text>
      ) : null}
      <ChevronRight size={iconSize.sm} strokeWidth={iconStroke} color={colors.textMuted} />
    </Row>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
});
