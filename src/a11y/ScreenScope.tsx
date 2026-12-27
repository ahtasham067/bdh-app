// What a screen's announcements need to know (docs/plans/announcements.md): whether the screen is in
// view, and whether its first render is over. Both are read when an effect runs, not kept in state, so
// nothing re-renders when they change.
// - In view: the screen's own navigation says it is focused. A screen in a tab that isn't shown, or
//   under a pushed screen, is not. (Not expo-router's useIsFocused: it throws outside a navigator.)
// - Settled: false until this scope's passive effect has run. Children's effects run before their
//   parent's, so during the screen's first render every child sees false: what is there when the
//   screen first shows is read in place, not announced. (A layout effect would run too early.)
// - Outside a scope, both are true. On the phone a bottom sheet's content is drawn at the root layout
//   (@gorhom's portal), outside every screen: its messages are said when they appear, as a sheet only
//   opens over the screen in view. This relies on hidden screens running their effects (freezeOnBlur
//   is off, and Expo Router's Activity is opt-in): a message that changed while hidden is marked seen.
import { NavigationContext } from 'expo-router/react-navigation';
import { createContext, useContext, useEffect, useMemo, useRef, type ReactNode } from 'react';

export interface ScreenState {
  inView: () => boolean;
  settled: () => boolean;
}

const OUTSIDE: ScreenState = { inView: () => true, settled: () => true };
const ScreenContext = createContext<ScreenState>(OUTSIDE);

export function ScreenScope({ children }: { children: ReactNode }) {
  const navigation = useContext(NavigationContext);
  const settled = useRef(false);
  const state = useMemo<ScreenState>(() => ({ inView: () => navigation?.isFocused() ?? true, settled: () => settled.current }), [navigation]);
  useEffect(() => {
    settled.current = true;
  }, []);
  return <ScreenContext.Provider value={state}>{children}</ScreenContext.Provider>;
}

export function useScreenState(): ScreenState {
  return useContext(ScreenContext);
}
