import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, radius, space } from '@/src/theme/tokens';
import { Text } from '@/src/ui/Text';

interface ToastAction {
  label: string;
  onPress: () => void;
}

interface ToastInput {
  message: string;
  action?: ToastAction;
  /** ms; the Undo window is 10 s (PLAN.md 8.2). */
  duration?: number;
}

interface ToastContextValue {
  show: (toast: ToastInput) => void;
  hide: () => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

/**
 * One toast at a time, under the header, mounted at the root so it outlives screen changes. It sits
 * at the top so it never covers Spin or Save during the 10-second Undo window.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<(ToastInput & { id: number }) | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nextId = useRef<number>(0);

  const hide = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    setToast(null);
  }, []);

  const show = useCallback((input: ToastInput) => {
    if (timer.current) clearTimeout(timer.current);
    nextId.current += 1;
    setToast({ ...input, id: nextId.current });
    timer.current = setTimeout(() => setToast(null), input.duration ?? 4000);
  }, []);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const value = useMemo<ToastContextValue>(() => ({ show, hide }), [show, hide]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {toast && (
        <Animated.View
          key={toast.id}
          entering={FadeInUp.duration(180)}
          exiting={FadeOutUp.duration(180)}
          style={[styles.wrap, { top: insets.top + 56 }]}
          pointerEvents="box-none">
          <View style={styles.toast} accessibilityLiveRegion="polite" accessibilityRole="alert">
            <Text style={styles.flex}>{toast.message}</Text>
            {toast.action && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={toast.action.label}
                hitSlop={8}
                onPress={() => {
                  toast.action?.onPress();
                  hide();
                }}
                style={styles.action}>
                <Text variant="subheading">{toast.action.label}</Text>
              </Pressable>
            )}
          </View>
        </Animated.View>
      )}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const value = useContext(ToastContext);
  if (!value) throw new Error('useToast outside ToastProvider');
  return value;
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: space.edge, right: space.edge },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 52,
    paddingLeft: space.lg,
    paddingRight: space.sm,
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  action: { minHeight: space.touch, paddingHorizontal: space.md, justifyContent: 'center' },
  flex: { flex: 1 },
});
