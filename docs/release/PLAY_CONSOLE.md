# Google Play Console: ready to paste

Everything the console asks for, in its order, with the answer. `<site>` is the production address. Keys and passwords never go in this file. The console is the final word if a question has changed.

Written elsewhere: names and descriptions in [STORE_LISTING.md](STORE_LISTING.md), the icon and feature graphic in [graphics/](graphics/), screenshots in [SCREENSHOTS.md](SCREENSHOTS.md), Data safety in [PRIVACY_ANSWERS.md](PRIVACY_ANSWERS.md#google-play-console-data-safety), builds and tracks in [RELEASE_PLAN.md](RELEASE_PLAN.md).

## Create the app

| Question         | Answer            |
| ---------------- | ----------------- |
| App name         | Bharawan Di Hatti |
| Default language | English           |
| App or game      | App               |
| Free or paid     | Free              |
| Package name     | `pk.bdh.app`      |

## App content

### Privacy policy

`<site>/privacy-policy`

### App access

Choose **All or some functionality in my app is restricted**, then add one instruction:

- **Name:** Customer account
- **Username and password:** the demo account's, typed in the console only ([APP_REVIEW.md](APP_REVIEW.md#demo-account-you-create-it-it-never-goes-in-git-an-issue-or-a-chat))
- **Any other information:**

> No login is needed to browse, search, fill the cart or order as a guest. The login shows the account screens: Account tab, then Log in. No code by SMS or email is asked for.
>
> Placing an order creates a real order in our shop in Pakistan. Please stop at the checkout screen, or write "App review" in the Order instructions.
>
> To see account deletion: Account, then Delete account. Please don't confirm it with this account, as a closed account can't be opened again.

### Ads

**No, my app does not contain ads.**

### Content rating (the IARC questionnaire)

- **Email:** the support address of the store listing.
- **Category:** All other app types (a shopping app; not a game, not a social or communication app).

| The questionnaire asks about                                   | Answer                                                                              |
| -------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Violence, blood, fear, sexual content, nudity, bad language    | No                                                                                  |
| Drugs, alcohol, tobacco                                        | No (the shop sells none; confirm this for your stock)                               |
| Gambling, or simulated gambling                                | No                                                                                  |
| Users can interact or share content with each other            | No (the contact form goes to the shop only)                                         |
| Shares the user's physical location with other users           | No                                                                                  |
| Buying digital goods in the app                                | No. It sells physical goods, paid on delivery or on the payment provider's own page |
| A web browser or search engine; news; promotes age-rated goods | No                                                                                  |

Expected result: the lowest rating (Everyone, PEGI 3).

### Target audience and content

- **Target age group:** **18 and over** only. The app sells toys and school supplies to the adults who buy them: it takes orders, addresses and phone numbers.
- **Could the app unintentionally appeal to children?** Toys are among its products, so answer truthfully if asked. The listing speaks to adults, and has no cartoon characters or children's games. If Google shows the "Not designed for children" label, accept it.

The app is not a children's app and doesn't join the Designed for Families programme.

### Data safety

Copy [PRIVACY_ANSWERS.md](PRIVACY_ANSWERS.md#google-play-console-data-safety). The two links it asks for:

- **Delete account URL:** `<site>/account/delete`. It works without the app: the page asks for the account's email or phone number and its password.
- **Delete data without deleting the account:** No.

### The other declarations

| Declaration                                  | Answer                                                                                    |
| -------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Advertising ID                               | No, the app doesn't use it                                                                |
| Government app                               | No                                                                                        |
| Financial features                           | "My app doesn't provide any financial features": paying for an order in a shop is not one |
| Health                                       | "My app doesn't have any health features"                                                 |
| News app                                     | No                                                                                        |
| Foreground services, exact alarms, all files | Not used, so not asked                                                                    |

## Permissions

What a production build asks for. Everything else that a library or the template adds is removed (`blockedPermissions` in `app.config.ts`); `src/config/__tests__/releaseConfig.test.ts` fails when an installed package asks for something new.

| Permission                                                | Why                                                                                     | In the privacy policy                                    |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| `INTERNET`                                                | Talks to the shop's server                                                              | All of it                                                |
| `ACCESS_NETWORK_STATE`                                    | Knows when the phone is offline, to show saved pages and say so                         | Nothing is collected with it                             |
| `POST_NOTIFICATIONS`                                      | Order updates. Android asks the customer, and only after the app has explained why      | Notifications: the push token, the platform, the version |
| `VIBRATE`                                                 | An order update may vibrate                                                             | Nothing is collected with it                             |
| `WAKE_LOCK`, `com.google.android.c2dm.permission.RECEIVE` | Firebase Cloud Messaging's own, added at build time: receives the push                  | The same as notifications                                |
| `pk.bdh.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`     | AndroidX's own, added at build time: keeps other apps from sending the app its messages | Nothing is collected with it                             |

Not asked for: location, camera, microphone, contacts, photos or files, phone, SMS, the advertising ID, biometrics, drawing over other apps, starting after a reboot.

**Check on the first build:** Play Console → Test and release → App bundle explorer → the build → Details → Permissions must show only this list. If it shows another one (a Google library can add one at build time), add its name to `blockedPermissions` or explain it here.

## Technical requirements

| Requirement                      | Where it stands                                                                                                                                                         |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| App bundle (AAB), signed by Play | The `preview` and `production` profiles of `eas.json` build one (EAS's default for a store build)                                                                       |
| Version code goes up             | EAS counts it (`appVersionSource: remote`, `autoIncrement`)                                                                                                             |
| Target API level 36 (Android 16) | Expo SDK 58's default, and Play's minimum for new apps and updates since 31 August 2026. The oldest phone: Android 7 (API 24)                                           |
| 64-bit                           | React Native builds `arm64-v8a` and `x86_64` beside the 32-bit ones; Play serves each phone its own                                                                     |
| 16 KB memory pages               | To confirm on the first build: App bundle explorer says "Supports 16 KB"                                                                                                |
| No cleartext                     | `usesCleartextTraffic` is false outside development, and a preview or production build stops on an address that isn't https                                             |
| Icons                            | `assets/`: icon, adaptive icon, monochrome icon and splash at 1024 × 1024, notification icon at 96 × 96. The listing's 512 × 512 icon: [SCREENSHOTS.md](SCREENSHOTS.md) |

## Quality

- **No network, or the shop's server down:** the app starts and says so (`src/navigation/__tests__/startup.test.tsx` starts the real root layout in each case).
- **To check on a phone:** the pre-launch report (Play Console → Testing → Pre-launch report) after the first upload, for crashes on Google's own devices.
