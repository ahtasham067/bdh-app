// Pull to refresh (NON_FUNCTIONAL "Pull to refresh forces a refetch"): the spinner shows for a pull only,
// not while the app refetches by itself (coming to the front, a push about the order, stale data shown on
// opening). Offline, the refetch waits for the connection and the spinner doesn't stay.
import { useState } from 'react';

export function usePullToRefresh(query: { isRefetching: boolean; refetch: () => Promise<unknown> }) {
  const [pulled, setPulled] = useState(false);
  return {
    refreshing: pulled && query.isRefetching,
    onRefresh: () => {
      setPulled(true);
      void query.refetch().finally(() => setPulled(false));
    },
  };
}
