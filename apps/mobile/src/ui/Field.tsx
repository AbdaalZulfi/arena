import { Eye, EyeOff } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { useScaled } from '@/src/theme/scale';
import { colors, fonts, radius, space } from '@/src/theme/tokens';
import { IconButton } from '@/src/ui/IconButton';
import { SheetTextInput } from '@/src/ui/SheetTextInput';
import { Text } from '@/src/ui/Text';

interface Props extends TextInputProps {
  label: string;
  /** Adds an eye icon button that shows or hides the text. */
  secret?: boolean;
  /** Inside a bottom sheet: moves the sheet with the keyboard on phones. */
  inSheet?: boolean;
}

export function Field({ label, secret, inSheet, style, onFocus, onBlur, ...rest }: Props) {
  const [hidden, setHidden] = useState<boolean>(true);
  const [focused, setFocused] = useState<boolean>(false);
  const Input = inSheet ? SheetTextInput : TextInput;
  const fontSize = useScaled(15);
  const minHeight = Math.max(44, useScaled(48));
  return (
    <View style={styles.root}>
      <Text variant="label" muted>
        {label}
      </Text>
      <View style={[styles.box, focused && styles.focused]}>
        <Input
          {...rest}
          accessibilityLabel={label}
          secureTextEntry={secret ? hidden : false}
          placeholderTextColor={colors.placeholder}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[styles.input, { fontSize, minHeight }, style]}
        />
        {secret && (
          <IconButton
            icon={hidden ? Eye : EyeOff}
            label={hidden ? 'Show password' : 'Hide password'}
            color={colors.textMuted}
            onPress={() => setHidden((h) => !h)}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.xs },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.border,
    paddingLeft: space.md,
  },
  focused: { borderColor: colors.text },
  // outlineStyle: no browser focus ring on web; the box's border shows focus instead.
  input: { flex: 1, minHeight: 48, color: colors.text, fontFamily: fonts.regular, fontSize: 15, outlineStyle: 'none' } as object,
});
