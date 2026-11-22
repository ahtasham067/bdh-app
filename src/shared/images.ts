// Vendored from bdh lib/images.ts at d0cd952: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

/**
 * The API gives a product or category without an uploaded image a made-up path
 * (`/products/<name>.jpg`, `/categories/<name>.jpg`, the Rails fallback). No such files exist, so
 * those are no image at all; a name can hold a slash ("Staples Pins 24/6").
 */
export function isPlaceholderImage(url: string | null | undefined): boolean {
  return !url || /^\/(products|categories)\//.test(url);
}

const CLOUDINARY_UPLOAD = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(.*)$/;
/** Widths the photo is offered in (srcset). */
export const IMAGE_WIDTHS = [320, 480, 640, 960, 1280] as const;

/**
 * A Cloudinary photo delivered at `width`, in the browser's best format and a sensible quality
 * (f_auto, q_auto), never enlarged. Other URLs, or ones already transformed, are left as they are.
 */
export function cloudinaryUrl(url: string, width: number): string {
  const match = CLOUDINARY_UPLOAD.exec(url);
  if (!match) return url;
  const [, base, rest] = match;
  // Already transformed (a path segment of key_value pairs before the version or public id).
  if (/^[a-z]{1,3}_[^/]+\//.test(rest)) return url;
  return `${base}f_auto,q_auto,c_limit,w_${width}/${rest}`;
}

/** The srcset of a Cloudinary photo; undefined for other URLs. */
export function cloudinarySrcSet(url: string): string | undefined {
  if (!CLOUDINARY_UPLOAD.test(url)) return undefined;
  return IMAGE_WIDTHS.map((width) => `${cloudinaryUrl(url, width)} ${width}w`).join(', ');
}
