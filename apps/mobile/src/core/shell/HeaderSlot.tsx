import { useFocusEffect } from 'expo-router';
import { createContext, useCallback, useContext, useState, type DependencyList, type ReactNode } from 'react';

export interface HeaderSlotValue {
  /** One muted line under the league name (Play: "Season 2 · 0 matches"). */
  subtitle?: string | null;
  /** Icon buttons on the right of the header (Play: spin setup). */
  actions?: ReactNode;
  /**
   * The screen is a dark stage that runs under the header and the tab bar (Play's dice table, owner
   * 2026-12-31): both sit on it, see-through, in the stage's pale colours whatever the theme.
   */
  stage?: boolean;
  /** The stage has the whole screen for a moment (a roll): the header, the tab bar and what's on now step out. */
  hidden?: boolean;
  /** Whose slot this is: the tab the screen that filled it is in (its name, "index" for Play). Set by useHeaderSlot. */
  owner?: string;
}

/** The stage's colours: pale on the night, whatever the theme. */
export const STAGE_INK = { pale: '#F9FAFB', grey: '#9CA3AF' } as const;

type Setter = (slot: HeaderSlotValue | null) => void;

// Two contexts: screens only write (the setter never changes, so they never render again for it), and
// only the header reads what's in the slot.
const SlotContext = createContext<HeaderSlotValue | null>(null);
const SetterContext = createContext<Setter>(() => undefined);
/**
 * Which tab a screen is in, said by the tab itself (ModuleScreen). A screen can't tell from the address in
 * view: for a moment after another screen has been on top, that is still the other screen's.
 */
export const SlotOwnerContext = createContext<string | undefined>(undefined);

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
  // The tab this screen is in, so its stage never colours another tab's header for the frame in which they change places.
  const owner = useContext(SlotOwnerContext);
  useFocusEffect(
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useCallback(() => {
      set({ ...slot, owner });
      return () => set(null);
    }, deps),
  );
}
