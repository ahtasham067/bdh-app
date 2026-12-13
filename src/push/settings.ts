// This phone's choices about order updates, on the device (MMKV, src/storage/kv.ts; nothing secret):
// - the switch in Account → Notifications (on until the customer turns it off);
// - the explainer after the first order (SCREENS_AND_FLOWS "Order confirmation"): due once an order is
//   placed, done once it was answered (Turn on, Not now or ✕), never shown again after that.
import { useSyncExternalStore } from 'react';

import { appStore } from '@/storage/kv';

const ENABLED = 'push.enabled';
const EXPLAINER = 'push.explainer';

export type ExplainerState = 'never' | 'due' | 'done';

const listeners = new Set<() => void>();
const announce = () => {
  for (const listener of listeners) listener();
};

export function subscribePushSettings(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The switch: on unless the customer turned it off. */
export function pushEnabled(): boolean {
  return appStore.getString(ENABLED) !== 'off';
}

export function setPushEnabled(on: boolean): void {
  appStore.set(ENABLED, on ? 'on' : 'off');
  announce();
}

export function explainerState(): ExplainerState {
  const value = appStore.getString(EXPLAINER);
  return value === 'due' || value === 'done' ? value : 'never';
}

/** An order was placed: the explainer is due, unless it was already answered. */
export function markExplainerDue(): void {
  if (explainerState() === 'done') return;
  appStore.set(EXPLAINER, 'due');
  announce();
}

export function markExplainerDone(): void {
  appStore.set(EXPLAINER, 'done');
  announce();
}

export function usePushEnabled(): boolean {
  return useSyncExternalStore(subscribePushSettings, pushEnabled, pushEnabled);
}

export function useExplainerState(): ExplainerState {
  return useSyncExternalStore(subscribePushSettings, explainerState, explainerState);
}

/** Tests only. */
export function __resetPushSettingsForTests(): void {
  appStore.remove(ENABLED);
  appStore.remove(EXPLAINER);
  listeners.clear();
}
