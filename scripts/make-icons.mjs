// Draws the app icon and splash from the website's logo mark (src/shared/logo-mark.ts, vendored
// from bdh lib/logo-mark.ts): a white "BDH" on navy #1E2A78, as the website's scripts/pwa/icons.ts
// does. The PNGs are committed; run it again only when the logo changes: npm run assets:icons
// - assets/icon.png: 1024, navy to the edges (iOS rounds its own corners; Android 7 legacy icon).
// - assets/adaptive-icon.png, assets/monochrome-icon.png: the letters alone on transparent, inside the
//   adaptive icon's safe zone (a 66 dp circle of 108 dp); the navy comes from app.config.ts.
// - assets/splash-icon.png: the rounded tile, shown centred on sky #DCEBF7.
// - assets/notification-icon.png: 96 px, the letters alone in white on transparent (Android's status
//   bar draws only the shape; expo-notifications tints it navy, app.config.ts).
import { Buffer } from 'node:buffer';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

// Node 22.18+ strips the types of the vendored TypeScript module.
import { markPath, markTile } from '../src/shared/logo-mark.ts';

const OUT = path.resolve(import.meta.dirname, '../assets');

// The letters reach about 25 units from the centre of the 64 grid; at 0.72 that is 18 units, 288 px of
// 1024, inside the safe circle's 313 px radius.
const ADAPTIVE_SCALE = 0.72;
const letters = (size, scale) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64"><g transform="translate(32 32) scale(${scale}) translate(-32 -32)">${markPath()}</g></svg>`;

// The App Store icon may not have an alpha channel.
const render = (svg, opaque) => {
  const image = sharp(Buffer.from(svg));
  return (opaque ? image.removeAlpha() : image).png({ compressionLevel: 9 }).toBuffer();
};

async function save(file, svg, opaque = false) {
  await writeFile(path.join(OUT, file), await render(svg, opaque));
  console.log(`assets/${file}`);
}

await mkdir(OUT, { recursive: true });
await save('icon.png', markTile(1024, { rounded: false }), true);
await save('adaptive-icon.png', letters(1024, ADAPTIVE_SCALE));
await save('monochrome-icon.png', letters(1024, ADAPTIVE_SCALE));
await save('splash-icon.png', markTile(1024));
// The letters reach about 25 units from the centre; at 1.2 that is 30 of 32: the icon's whole square.
await save('notification-icon.png', letters(96, 1.2));
