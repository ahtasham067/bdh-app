// Vendored from bdh lib/order-tutorial.ts at 0edb15e: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

// The "How to Place an Order" video: the /how-to-order page plays it, and the first-visit popup
// (components/ink/order-tutorial-popup.tsx) points to that page.

/**
 * The tutorial on YouTube: a video link (youtube.com/watch?v=…, youtu.be/…, /shorts/…) or its
 * 11-character ID. Empty, or not a YouTube video, and the page says the video is coming soon and
 * the popup stays hidden.
 */
// TODO(BDH): the shop's own tutorial video, once it is recorded.
export const ORDER_TUTORIAL_VIDEO = '';

export const ORDER_TUTORIAL_PATH = '/how-to-order';

/** The localStorage key that remembers the popup was shown, so it shows once per browser. */
export const ORDER_TUTORIAL_SEEN_KEY = 'orderTutorialSeen';

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtube-nocookie.com', 'www.youtube-nocookie.com']);
const ID_PATHS = new Set(['embed', 'shorts', 'live', 'v']);

/** The video ID of a YouTube link or bare ID; null when it is neither. */
export function youtubeVideoId(input: string | null | undefined): string | null {
  const value = input?.trim() ?? '';
  if (VIDEO_ID.test(value)) return value;

  let url: URL;
  try {
    url = new URL(value.includes('://') ? value : `https://${value}`);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;

  const [first = '', second = ''] = url.pathname.split('/').filter(Boolean);
  let id: string | null = null;
  if (url.hostname === 'youtu.be') id = first;
  else if (YOUTUBE_HOSTS.has(url.hostname)) id = first === 'watch' ? url.searchParams.get('v') : ID_PATHS.has(first) ? second : null;
  return id && VIDEO_ID.test(id) ? id : null;
}

/** The player's address: YouTube's privacy-enhanced domain, no related videos from other channels, never autoplay. */
export const youtubeEmbedUrl = (id: string) => `https://www.youtube-nocookie.com/embed/${id}?rel=0`;

/** The configured tutorial's video ID, or null when none is set (or it isn't valid). */
export const orderTutorialVideoId = () => youtubeVideoId(ORDER_TUTORIAL_VIDEO);
