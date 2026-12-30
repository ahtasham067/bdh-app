# Screenshots and the feature graphic

Phones only: the app sets `supportsTablet: false`, so no iPad screenshots are needed, and Play shows phone screenshots on tablets.

## What to shoot

Take them from a **preview build** (store-like, no developer menu), on the backend chosen for testing ([RELEASE_PLAN.md](RELEASE_PLAN.md#the-test-backend-your-choice-before-the-first-closed-test-build)). Use real products and a test account, never a customer's details. Use the same eight screens, in this order, on both stores. The designs they match are in `docs/spec/design/`.

| #   | Screen                                  | Design file                      | Caption (optional, if you add text above the shot) |
| --- | --------------------------------------- | -------------------------------- | -------------------------------------------------- |
| 1   | Home                                    | `02-home-full.png`               | Toys, stationery and school supplies               |
| 2   | A category, grid view                   | `08-category.png`                | Browse every category and brand                    |
| 3   | A product with sizes and colours        | `10-product-full.png`            | Sizes, packs and stock before you add              |
| 4   | Search with results                     | `05-results.png`                 | Find it by name                                    |
| 5   | Cart                                    | `12-cart-full.png`               | Your cart stays on your phone                      |
| 6   | Checkout with the delivery charge shown | `13-checkout-full.png`           | The delivery charge before you order               |
| 7   | Order confirmation                      | `21-order-confirmation-full.png` | Cash on delivery, anywhere in Pakistan             |
| 8   | Order details with its status           | `23-order-detail-full.png`       | Know where your order is                           |

Don't show:

- the offline banner;
- an error state;
- a real customer's name, phone or address;
- a price the shop has since changed.

## Sizes (check each console before uploading: it is the final word)

| Store       | What                    | Size                                                                                                  |
| ----------- | ----------------------- | ----------------------------------------------------------------------------------------------------- |
| App Store   | iPhone 6.9" screenshots | 1320 × 2868 portrait (or 1290 × 2796). Apple scales them down for the smaller iPhones. 3 to 10 shots. |
| Google Play | Phone screenshots       | Portrait 9:16, at least 1080 × 1920 so Play can feature them; PNG or JPEG; 2 to 8 shots.              |
| Google Play | Feature graphic         | 1024 × 500, JPEG or 24-bit PNG without transparency                                                   |
| Google Play | App icon                | 512 × 512 PNG                                                                                         |

How to get them:

- **iOS:** a 6.9" iPhone simulator (a Pro Max model) on a Mac, with a preview build made for the simulator, or a real 6.9" iPhone. `xcrun simctl io booted screenshot shot.png` saves the screen at full size.
- **Android:** a 1080 × 2400 phone or emulator with the preview build. Use `adb exec-out screencap -p > shot.png`. Crop to 9:16 if the phone is taller.

## Feature graphic (Play)

Drawn: [graphics/play-feature-1024x500.png](graphics/play-feature-1024x500.png), and the 512 × 512 icon [graphics/play-icon-512.png](graphics/play-icon-512.png). Look at both before uploading. How the feature graphic is made:

- **Background:** sky `#DCEBF7` (the splash colour).
- **Content:** the BDH logo tile (navy `#1E2A78`, white BDH mark, `lib/logo-mark.ts`) on the left, and "Kids, Toys & Stationery" in Nunito, navy, on the right.
- **Layout:** no screenshot inside it; keep everything important inside the middle 80%, since Play may crop the edges.
- **Colours:** only the website's (`app/theme-pastel.css`).
