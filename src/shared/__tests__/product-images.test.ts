// Vendored from bdh lib/__tests__/product-images.test.ts at d0cd952: do not edit here. Change it in the website repo, then copy it
// again; `npm run shared:check` compares this file with its source.

import { coverFirst, galleryUrls, MAX_PRODUCT_IMAGE_BYTES, MAX_PRODUCT_IMAGES, PRODUCT_IMAGE_MESSAGES, productImageProblem } from '@/lib/product-images';

describe('product pictures', () => {
  it('allows five per product', () => {
    expect(MAX_PRODUCT_IMAGES).toBe(5);
    expect(PRODUCT_IMAGE_MESSAGES.limit).toBe('A product can have at most 5 pictures.');
  });

  it('takes JPEG, PNG and WebP up to 4 MB', () => {
    expect(productImageProblem({ type: 'image/jpeg', size: 1000 })).toBeNull();
    expect(productImageProblem({ type: 'image/png', size: MAX_PRODUCT_IMAGE_BYTES })).toBeNull();
    expect(productImageProblem({ type: 'image/webp', size: 10 })).toBeNull();
    expect(productImageProblem({ type: 'image/gif', size: 10 })).toBe(PRODUCT_IMAGE_MESSAGES.type);
    expect(productImageProblem({ type: 'application/pdf', size: 10 })).toBe(PRODUCT_IMAGE_MESSAGES.type);
    expect(productImageProblem({ type: 'image/png', size: MAX_PRODUCT_IMAGE_BYTES + 1 })).toBe(PRODUCT_IMAGE_MESSAGES.size);
  });

  it('puts the cover first, then the upload order', () => {
    const images = [
      { id: 3, url: 'c', isCover: false, position: 3 },
      { id: 1, url: 'a', isCover: false, position: 1 },
      { id: 2, url: 'b', isCover: true, position: 2 },
    ];
    expect(coverFirst(images).map((image) => image.url)).toEqual(['b', 'a', 'c']);
  });

  it('shows several pictures, one picture, or none', () => {
    expect(
      galleryUrls({
        image: 'b',
        images: [
          { id: 1, url: 'a', isCover: false },
          { id: 2, url: 'b', isCover: true },
        ],
      }),
    ).toEqual(['b', 'a']);
    expect(galleryUrls({ image: 'https://res.cloudinary.com/x/image/upload/v1/one.jpg' })).toEqual(['https://res.cloudinary.com/x/image/upload/v1/one.jpg']);
    expect(galleryUrls({ image: '/products/geometry-box.jpg' })).toEqual([]);
    expect(galleryUrls({ image: null })).toEqual([]);
  });
});
