import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';

interface Ctx {
  /** Puts something over the whole app, above every screen; false if something is already there. */
  show: (node: ReactNode) => boolean;
  clear: () => void;
}

const StageContext = createContext<Ctx>({ show: () => false, clear: () => undefined });

/**
 * A layer above the navigator. What's on it keeps playing while the page under it changes, so a
 * transition can start on one screen and finish on the next (a match's smoke starts on the wheel and
 * parts on Face-off). Core doesn't know what it shows.
 */
export function StageProvider({ children }: { children: ReactNode }) {
  const [node, setNode] = useState<ReactNode>(null);
  const busy = useRef<boolean>(false);
  const show = useCallback((next: ReactNode) => {
    if (busy.current) return false;
    busy.current = true;
    setNode(next);
    return true;
  }, []);
  const clear = useCallback(() => {
    busy.current = false;
    setNode(null);
  }, []);
  const value = useMemo<Ctx>(() => ({ show, clear }), [show, clear]);
  return (
    <StageContext.Provider value={value}>
      {children}
      {node}
    </StageContext.Provider>
  );
}

export function useStage(): Ctx {
  return useContext(StageContext);
}
