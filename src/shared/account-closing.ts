// Vendored from bdh lib/account-closing.ts at faebcba: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

// "Delete my account" (the mobile app's contract, milestone M0c): a customer closes their own account,
// in the app or on /account/delete (the account deletion page Google Play asks for). Decided by the
// owner (20 November 2026): the account is disabled, not deleted. Login and notifications stop, the
// email and phone are freed for a new account, and the name, saved addresses and orders, with the
// details given with each, stay. There is no way back. Every place that says so uses these words.

export const ACCOUNT_DELETE_PATH = '/account/delete';

/** What closing does, as the app's Delete account screen says it (docs/APP design 32-delete-account). */
export const ACCOUNT_CLOSING_TEXT =
  'Your account will be closed: you won’t be able to log in, and notifications will stop. Your email and phone number are removed from it, so you can use them again for a new account. Your orders keep the details you gave with them.';

/** The answer of DELETE /api/account once the account is closed. */
export const ACCOUNT_CLOSED_MESSAGE = 'Your account has been closed.';

/** A missing or wrong password (DELETE /api/account answers 401 with it, as change-password does). */
export const WRONG_PASSWORD_MESSAGE = 'Password is incorrect';
