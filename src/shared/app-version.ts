// Vendored from bdh lib/app-version.ts at faebcba: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

/** An app version as the stores and the mobile app's `X-App-Version` header carry it: `1.2.0`. */
export function isAppVersion(value: string): boolean {
  return /^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(value);
}
