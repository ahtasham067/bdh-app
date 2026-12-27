// A loading sign that waits before it shows (NON_FUNCTIONAL "Lists": the next page's spinner "only if it
// takes > 300 ms"), so a quick answer shows none.
import { useEffect, useState } from 'react';

/** True once `on` has stayed true for `ms`; false as soon as it goes false. Each new `on` waits again. */
export function useDelayedFlag(on: boolean, ms: number): boolean {
  const [elapsed, setElapsed] = useState(false);
  useEffect(() => {
    if (!on) return;
    const timer = setTimeout(() => setElapsed(true), ms);
    return () => {
      clearTimeout(timer);
      setElapsed(false);
    };
  }, [on, ms]);
  return on && elapsed;
}
