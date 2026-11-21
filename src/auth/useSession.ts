import { useSyncExternalStore } from 'react';

import { sessionStatus, subscribeSession, type SessionStatus } from '@/auth/session';

/** 'loading' until secure-store has been read, then 'signedIn' or 'signedOut'. */
export function useSessionStatus(): SessionStatus {
  return useSyncExternalStore(subscribeSession, sessionStatus, sessionStatus);
}
