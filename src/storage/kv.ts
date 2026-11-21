// Key-value storage on the device: MMKV (react-native-mmkv), or memory while MMKV can't start.
// - Nothing here may crash the app: when Nitro isn't ready (seen on some development-build cold
//   starts), values live in memory, the failure is reported once, and MMKV is tried again when the app
//   comes back to the foreground, shortly after start, and on writes.
// - Once MMKV opens, what was written meanwhile is merged into it (per key: a merge function, or the
//   stored value wins, or memory when nothing was stored), and subscribers hear about it.
// Secrets never go here (expo-secure-store only, src/auth/session.ts).
import { AppState } from 'react-native';

import { reportError } from '@/observability/sentry';
import { nitroReady } from '@/storage/nitro';

export interface KeyValueStore {
  getString(key: string): string | undefined;
  set(key: string, value: string): void;
  remove(key: string): void;
}

export type StorageStatus = { kind: 'mmkv' } | { kind: 'memory'; reason: string };

/** Combines what MMKV held with what was written to memory meanwhile. */
export type MergeValue = (stored: string | undefined, memory: string) => string;

export interface DeviceStore extends KeyValueStore {
  readonly id: string;
  status(): StorageStatus;
  /** Tries MMKV again; true when it is open. */
  retry(): boolean;
  /** How a key is merged when MMKV opens late. */
  setMerge(key: string, merge: MergeValue): void;
  /** Called when MMKV opened late (the values may have changed). */
  subscribe(listener: () => void): () => void;
}

interface MmkvLike {
  getString(key: string): string | undefined;
  set(key: string, value: string): void;
  remove(key: string): boolean;
}

export interface StoreDeps {
  nitroReady: () => boolean;
  load: () => { createMMKV: (config: { id: string }) => MmkvLike };
}

const defaultDeps: StoreDeps = {
  nitroReady,
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded only once Nitro is ready (see above)
  load: () => require('react-native-mmkv') as typeof import('react-native-mmkv'),
};

const RETRY_ON_WRITE_MS = 5000;
const RETRY_AFTER_START_MS = 2000;
const stores: DeviceStore[] = [];
let foregroundWatch = false;

function watchForeground(): void {
  if (foregroundWatch) return;
  foregroundWatch = true;
  AppState.addEventListener('change', (state) => {
    if (state === 'active') for (const store of stores) store.retry();
  });
}

export function createStore(id: string, deps: StoreDeps = defaultDeps): DeviceStore {
  let mmkv: MmkvLike | null = null;
  let reason = 'not opened yet';
  let reported = false;
  let lastAttempt = 0;
  const memory = new Map<string, string>();
  const merges = new Map<string, MergeValue>();
  const listeners = new Set<() => void>();

  function open(): boolean {
    if (mmkv) return true;
    lastAttempt = Date.now();
    try {
      if (!deps.nitroReady()) {
        reason = 'Nitro (the native layer MMKV runs on) is not ready yet.';
        return false;
      }
      const instance = deps.load().createMMKV({ id });
      for (const [key, value] of memory) {
        const stored = instance.getString(key);
        const merge = merges.get(key);
        instance.set(key, merge ? merge(stored, value) : (stored ?? value));
      }
      const late = memory.size > 0 || reported;
      memory.clear();
      mmkv = instance;
      if (__DEV__) console.log(`Saved data (${id}): MMKV ready${late ? ' (opened late)' : ''}.`);
      if (late) for (const listener of listeners) listener();
      return true;
    } catch (error) {
      const cause = error instanceof Error && error.cause instanceof Error ? error.cause.message : undefined;
      reason = cause ?? (error instanceof Error ? error.message : String(error));
      if (!reported) {
        reported = true;
        console.error(`Saved data (${id}) is in memory for now: MMKV could not start.`, error, cause ? `\nCause: ${cause}` : '');
        reportError(error, `storage-${id}`);
      }
      return false;
    }
  }

  function retryOnWrite(): void {
    if (!mmkv && Date.now() - lastAttempt > RETRY_ON_WRITE_MS) open();
  }

  const store: DeviceStore = {
    id,
    getString: (key) => (mmkv ? mmkv.getString(key) : memory.get(key)),
    set: (key, value) => {
      retryOnWrite();
      if (mmkv) mmkv.set(key, value);
      else memory.set(key, value);
    },
    remove: (key) => {
      retryOnWrite();
      if (mmkv) mmkv.remove(key);
      else memory.delete(key);
    },
    status: () => (mmkv ? { kind: 'mmkv' } : { kind: 'memory', reason }),
    retry: open,
    setMerge: (key, merge) => {
      merges.set(key, merge);
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };

  if (!open()) {
    if (!reported && __DEV__) console.warn(`Saved data (${id}) is in memory for now: ${reason}`);
    setTimeout(() => store.retry(), RETRY_AFTER_START_MS);
  }
  stores.push(store);
  watchForeground();
  return store;
}

/** The app's own data: the cart, the wishlist and small preferences (keys as on the website). */
export const appStore = createStore('bdh');

/** MMKV for every store, or the first reason one of them is in memory. */
export function storageStatus(): StorageStatus {
  return stores.map((store) => store.status()).find((status) => status.kind === 'memory') ?? { kind: 'mmkv' };
}
