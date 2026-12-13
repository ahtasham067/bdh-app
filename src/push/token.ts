// Expo push tokens (API_CONTRACT §2): what one looks like, and how it is written in logs. The token is
// never logged, reported or put in a crash report whole: only its first 4 characters, as the website
// does. The pattern and both functions are the website's (lib/server/push.ts at bdh fe0db65); that file
// is server-only, so it isn't vendored: keep these in step with it.

/** An Expo push token, as expo-notifications gives it. */
export const PUSH_TOKEN_PATTERN = /^Expo(nent)?PushToken\[[A-Za-z0-9_-]{1,200}\]$/;

export const validPushToken = (value: unknown): value is string => typeof value === 'string' && value.length <= 255 && PUSH_TOKEN_PATTERN.test(value);

/** A token for the logs: ExponentPushToken[abcd…], never the whole token. */
export function maskedPushToken(token: unknown): string {
  const match = typeof token === 'string' ? /^(Expo(?:nent)?PushToken)\[([^\]]*)/.exec(token) : null;
  return match ? `${match[1]}[${match[2].slice(0, 4)}…]` : '(not a push token)';
}

/** Text with every push token in it masked, URL-encoded ones too (DELETE /api/push/devices/<token>). */
export function withoutPushTokens(text: string): string {
  return text
    .replace(/Expo(?:nent)?PushToken\[[^\]\s"]*\]?/g, (token) => maskedPushToken(token))
    .replace(/Expo(?:nent)?PushToken%5B[^%\s"/?#]*(?:%5D)?/gi, (token) => maskedPushToken(decodeURIComponent(token.replace(/%5D$/i, ']'))));
}
