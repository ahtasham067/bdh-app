// Vendored from bdh lib/__tests__/images.test.ts at d0cd952: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

import { cloudinarySrcSet, cloudinaryUrl, isPlaceholderImage } from '../images';

const photo = 'https://res.cloudinary.com/bdh/image/upload/v1700000000/bdh/production/abc123.jpg';

test('Cloudinary photos are delivered sized, in the best format, never enlarged', () => {
  expect(cloudinaryUrl(photo, 640)).toBe('https://res.cloudinary.com/bdh/image/upload/f_auto,q_auto,c_limit,w_640/v1700000000/bdh/production/abc123.jpg');
  expect(cloudinarySrcSet(photo)?.split(', ')).toHaveLength(5);
  expect(cloudinarySrcSet(photo)).toContain('w_320/v1700000000/bdh/production/abc123.jpg 320w');
});

test('other URLs, and photos already transformed, are left alone', () => {
  const transformed = 'https://res.cloudinary.com/bdh/image/upload/w_200/v1/x.jpg';
  expect(cloudinaryUrl(transformed, 640)).toBe(transformed);
  expect(cloudinaryUrl('https://example.com/pen.jpg', 640)).toBe('https://example.com/pen.jpg');
  expect(cloudinarySrcSet('https://example.com/pen.jpg')).toBeUndefined();
  expect(isPlaceholderImage('/products/pen.jpg')).toBe(true);
  expect(isPlaceholderImage('/products/oro-staples-pins-24/6.jpg')).toBe(true);
  expect(isPlaceholderImage('/categories/office-tools.jpg')).toBe(true);
  expect(isPlaceholderImage(photo)).toBe(false);
});
