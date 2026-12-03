// App versions (`1.2.0`, lib/app-version.ts's form) compared part by part, for the update prompts.
import { isAppVersion } from '@/lib/app-version';

/** -1, 0 or 1: whether `a` is older than, the same as, or newer than `b`; null when either isn't a version. */
export function compareVersions(a: string, b: string): -1 | 0 | 1 | null {
  if (!isAppVersion(a) || !isAppVersion(b)) return null;
  const left = a.split('.').map(Number);
  const right = b.split('.').map(Number);
  for (let at = 0; at < 3; at += 1) {
    if (left[at] !== right[at]) return left[at] < right[at] ? -1 : 1;
  }
  return 0;
}

/** Whether this build is older than `version` (a version the server names). */
export const isOlderThan = (build: string, version: string | null | undefined) => Boolean(version) && compareVersions(build, version as string) === -1;
