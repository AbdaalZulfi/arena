import { useFocusEffect } from 'expo-router';
import { createContext, useCallback, useContext, useState, type DependencyList, type ReactNode } from 'react';

export interface HeaderSlotValue {
  /** One muted line under the league name (Play: "Season 2 · 0 matches"). */
  subtitle?: string | null;
  /** Icon buttons on the right of the header (Play: spin setup). */
  actions?: ReactNode;
}

type Setter = (slot: HeaderSlotValue | null) => void;

// Two contexts: screens only write (the setter never changes, so they never render again for it), and
// only the header reads what's in the slot.
const SlotContext = createContext<HeaderSlotValue | null>(null);
const SetterContext = createContext<Setter>(() => undefined);

/**
 * Lets the screen in view put a subtitle and actions in the shared header (PLAN.md 8), so modules
 * fill it without the core knowing about them. Cleared when the screen loses focus.
 */
export function HeaderSlotProvider({ children }: { children: ReactNode }) {
  const [slot, set] = useState<HeaderSlotValue | null>(null);
  return (
    <SetterContext.Provider value={set}>
      <SlotContext.Provider value={slot}>{children}</SlotContext.Provider>
    </SetterContext.Provider>
  );
}

export function useHeaderSlotValue(): HeaderSlotValue | null {
  return useContext(SlotContext);
}

/** Fill the header while this screen is focused; `deps` say when the slot's content changes. */
export function useHeaderSlot(slot: HeaderSlotValue, deps: DependencyList) {
  const set = useContext(SetterContext);
  useFocusEffect(
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useCallback(() => {
      set(slot);
      return () => set(null);
    }, deps),
  );
}
