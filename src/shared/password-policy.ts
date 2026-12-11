// Vendored from bdh lib/password-policy.ts at faebcba: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

// The one password rule for every account (customers and admins), in the browser and on the server.
// Supabase Auth enforces the same minimum (`minimum_password_length` in supabase/config.toml and the
// production Auth settings).

export const MIN_PASSWORD_LENGTH = 8;

/** "New password must be at least 8 characters long." */
export const passwordTooShort = (subject = 'Password') => `${subject} must be at least ${MIN_PASSWORD_LENGTH} characters long`;
