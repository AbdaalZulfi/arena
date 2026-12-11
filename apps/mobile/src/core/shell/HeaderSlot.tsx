import { useFocusEffect } from 'expo-router';
import { createContext, useCallback, useContext, useState, type DependencyList, type ReactNode } from 'react';

export interface HeaderSlotValue {
  /** One muted line under the league name (Play: "Season 2 · 0 matches"). */
  subtitle?: string | null;
  /** Icon buttons on the right of the header (Play: spin setup). */
  actions?: ReactNode;
}

interface Ctx {
  slot: HeaderSlotValue | null;
  set: (slot: HeaderSlotValue | null) => void;
}

const HeaderSlotContext = createContext<Ctx>({ slot: null, set: () => undefined });

/**
 * Lets the screen in view put a subtitle and actions in the shared header (PLAN.md 8), so modules
 * fill it without the core knowing about them. Cleared when the screen loses focus.
 */
export function HeaderSlotProvider({ children }: { children: ReactNode }) {
  const [slot, set] = useState<HeaderSlotValue | null>(null);
  return <HeaderSlotContext.Provider value={{ slot, set }}>{children}</HeaderSlotContext.Provider>;
}

export function useHeaderSlotValue(): HeaderSlotValue | null {
  return useContext(HeaderSlotContext).slot;
}

/** Fill the header while this screen is focused; `deps` say when the slot's content changes. */
export function useHeaderSlot(slot: HeaderSlotValue, deps: DependencyList) {
  const { set } = useContext(HeaderSlotContext);
  useFocusEffect(
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useCallback(() => {
      set(slot);
      return () => set(null);
    }, deps),
  );
}
