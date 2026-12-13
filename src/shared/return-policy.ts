// Vendored from bdh lib/return-policy.ts at 0edb15e: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

// The store's return policy: the /return-policy page sets out its terms, and the home banner and
// the footer link to it. Change the terms only as the shop owner confirms them.

export const RETURN_POLICY_PATH = '/return-policy';

/** Days after delivery, or after buying in the shop, in which an eligible item can be returned. */
export const RETURN_WINDOW_DAYS = 14;

/** Working days, after a returned item comes back (or a paid order is cancelled), in which the refund is made. */
export const REFUND_DAYS = 7;
