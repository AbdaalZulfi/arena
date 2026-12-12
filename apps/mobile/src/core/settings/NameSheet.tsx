import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useEffect, useState, type RefObject } from 'react';

import { colors } from '@/src/theme/tokens';
import { Button } from '@/src/ui/Button';
import { Field } from '@/src/ui/Field';
import { Sheet } from '@/src/ui/Sheet';
import { Text } from '@/src/ui/Text';

interface Props {
  ref: RefObject<BottomSheetModal | null>;
  title: string;
  current: string;
  /** Saves the name; resolves to an error message, or null when it worked. */
  onSave: (name: string) => Promise<string | null>;
  /** Opened from another sheet: keep that one open underneath. */
  stack?: 'push' | 'switch';
}

/**
 * Change a display name (PLAN.md 3.1): your own from Settings, or anyone's as the admin. The name
 * is what everyone sees, guests included; usernames stay private. Rules (checked by the API too):
 * 1-40 letters, digits, spaces and .'_-, and nobody else may have it.
 */
export function NameSheet({ ref, title, current, onSave, stack }: Props) {
  const [name, setName] = useState<string>(current);
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setName(current);
    setError(null);
  }, [current]);

  const trimmed = name.trim();
  const save = async () => {
    if (trimmed === current) return ref.current?.dismiss();
    setBusy(true);
    setError(null);
    const problem = await onSave(trimmed);
    setBusy(false);
    if (problem) return setError(problem);
    ref.current?.dismiss();
  };

  return (
    <Sheet ref={ref} title={title} stack={stack} onDismiss={() => setName(current)}>
      <Field
        inSheet
        label="Name"
        value={name}
        onChangeText={setName}
        maxLength={40}
        autoCapitalize="words"
        autoCorrect={false}
        returnKeyType="done"
        onSubmitEditing={save}
      />
      <Text variant="small" muted>
        Everyone sees this name. Letters, digits, spaces and . &apos; _ -
      </Text>
      {error && <Text color={colors.danger}>{error}</Text>}
      <Button title="Save" onPress={save} busy={busy} disabled={trimmed.length === 0} />
    </Sheet>
  );
}
