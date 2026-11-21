// Vendored from bdh lib/client/errors.ts at d0cd952: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

// Messages for failed requests, written for the person using the site. The API's error bodies keep
// the Rails contract (`{ error: 'Unauthorized' }`, `{ status: 500, error: 'Internal Server Error' }`,
// `Missing required parameter: product`…), so pages never show them as they are: they pass through
// the messages meant for people (validation, wrong password) and build the rest from the status and
// what the user was trying to do.

export interface ErrorContext {
  /** What the user was trying to do, as a verb phrase: "place your order" gives "Please log in to place your order." */
  action: string;
  /** Messages that replace the one for a status, e.g. `{ 404: 'We couldn't find this order.' }`. */
  byStatus?: Partial<Record<number, string>>;
}

/** An error whose message is already written for the user; `thrownErrorMessage` shows it as it is. */
export class UserFacingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UserFacingError';
  }
}

// Statuses whose body can carry a message meant for people: validation, wrong credentials, a record
// that isn't there. A 403 body is only ever "Forbidden", and a 5xx body is never for the user.
const TRUSTED_STATUSES = new Set([400, 401, 404, 409, 422]);

// Server wording that is clear to a developer but not to a customer (keys lowercase, no final period).
const UNSUPPORTED_IMAGE = "This image type isn't supported. Please upload a JPEG or PNG image.";
const IMAGE_TOO_LARGE = 'This image is too large. Please upload an image smaller than 4 MB.';
const REWORDED: Record<string, string> = {
  'order items is invalid': 'One or more items in this order are no longer available. Please review the items and try again.',
  'reset token is invalid or has expired': 'This password reset link is invalid or has expired. Please request a new one.',
  'slug has already been taken': 'A product with this name already exists. Please use a different name.',
  'category must exist': 'Please choose a category.',
  'image jpeg and png files can be uploaded': UNSUPPORTED_IMAGE,
  'image file jpeg and png files can be uploaded': UNSUPPORTED_IMAGE,
  'image should be less than 4mb': IMAGE_TOO_LARGE,
  'image file should be less than 4mb': IMAGE_TOO_LARGE,
};

const STATUS_NAME =
  /^(unauthori[sz]ed|forbidden|not found|bad request|internal server error|unprocessable (content|entity)|service unavailable|bad gateway|gateway time-?out|method not allowed|conflict|too many requests|request timeout|payload too large|error|record not found|validation failed)$/i;

const TECHNICAL = [
  /\bstatus\b\D*\d{3}/i, // "Backend responded with status 500"
  /missing required parameter|param(eter)? is missing/i,
  /is not an? (hash|file|array)\b/i,
  /^validation failed:/i,
  /\b(json|fetch|exception|stack|backend|api|undefined|null|nan|sql|supabase|cloudinary|resend|token)\b/i,
  /not configured/i,
  /^(an )?(unexpected )?error (has )?occurred/i, // too vague to act on
  /^failed to\b/i,
  /^something went wrong/i,
  /[{}<>]/,
];

function key(text: string): string {
  return text.trim().replace(/\.+$/, '').toLowerCase();
}

function sentence(text: string): string {
  const trimmed = text.trim();
  const capitalized = trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
  return /[.!?]$/.test(capitalized) ? capitalized : `${capitalized}.`;
}

/** The message as the user should read it, or null when it is technical or doesn't fit the status. */
function readable(text: string, status: number): string | null {
  const reworded = REWORDED[key(text)];
  if (reworded) return reworded;
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 200 || STATUS_NAME.test(key(trimmed))) return null;
  if (TECHNICAL.some((pattern) => pattern.test(trimmed))) return null;
  // Some routes answer every failure with "Order not found" and the backend's status (401 included).
  if (status !== 404 && /\bnot found\b/i.test(trimmed)) return null;
  return sentence(trimmed);
}

/** The body's messages: `errors` (validation), else `message`, else `error`. */
function bodyMessages(body: unknown): string[] {
  if (!body || typeof body !== 'object') return [];
  const { errors, message, error } = body as Record<string, unknown>;
  if (Array.isArray(errors) && errors.length > 0) return errors.filter((item): item is string => typeof item === 'string');
  for (const value of [errors, message, error]) if (typeof value === 'string' && value.trim()) return [value];
  return [];
}

function statusMessage(status: number, action: string): string {
  if (status === 401) return `Please log in to ${action}.`;
  if (status === 403) return `Your account doesn't have permission to ${action}.`;
  if (status === 404) return "We couldn't find what you're looking for. It may have been removed.";
  // The rate limiter (lib/server/rate-limit.ts) and the platform's request-size limit.
  if (status === 429) return 'Too many attempts. Please wait a few minutes and try again.';
  if (status === 413) return `We couldn't ${action}: the file is too large. Please use a smaller file.`;
  if (status === 400 || status === 422) return `We couldn't ${action}. Please check the details and try again.`;
  return `Something went wrong on our end while trying to ${action}. Please try again in a moment.`;
}

/** The message for a response with this status and (parsed JSON) body. */
export function errorMessage(status: number, body: unknown, { action, byStatus }: ErrorContext): string {
  const override = byStatus?.[status];
  if (override) return override;
  if (TRUSTED_STATUSES.has(status)) {
    const messages = bodyMessages(body)
      .map((message) => readable(message, status))
      .filter((message): message is string => message !== null);
    if (messages.length > 0) return [...new Set(messages)].join(' ');
  }
  return statusMessage(status, action);
}

/** `errorMessage` for a failed response whose body hasn't been read (it may be empty or HTML). */
export async function responseErrorMessage(response: Response, context: ErrorContext): Promise<string> {
  const body: unknown = await response.json().catch(() => null);
  return errorMessage(response.status, body, context);
}

/** The message for an error thrown while making a request: no response (offline), or a `UserFacingError`. */
export function thrownErrorMessage(error: unknown, { action }: ErrorContext): string {
  if (error instanceof UserFacingError) return error.message;
  return `We couldn't ${action}. Please check your internet connection and try again.`;
}
