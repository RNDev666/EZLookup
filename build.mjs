import { build } from 'esbuild';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

/** Chrome rejects SVG icons, so every size is rasterised from the one SVG source. */
const ICON_SIZES = [16, 32, 48, 96, 128];

const target = process.argv[2] ?? 'chrome';
if (!['chrome', 'firefox'].includes(target)) {
  throw new Error(`Unknown target "${target}". Use "chrome" or "firefox".`);
}

const outdir = `dist/${target}`;
await rm(outdir, { recursive: true, force: true });
await mkdir(outdir, { recursive: true });

await build({
  entryPoints: ['src/background.ts', 'src/options.ts'],
  bundle: true,
  outdir,
  // ponytail: iife, not esm — works as both a Chrome service worker and a
  // Firefox event-page classic script without touching the manifest.
  format: 'iife',
  target: 'es2022',
  minify: process.env.NODE_ENV === 'production',
  logLevel: 'info',
});

await cp('public', outdir, { recursive: true });

await mkdir(`${outdir}/icons`, { recursive: true });
await Promise.all(
  ICON_SIZES.map(async (size) => {
    // Render at 3x then downsample, so the 16px icon keeps clean edges.
    const png = await sharp('assets/icon.svg', { density: 72 * 3 })
      .resize(size, size)
      .png({ compressionLevel: 9 })
      .toBuffer();
    await writeFile(`${outdir}/icons/icon-${size}.png`, png);
  }),
);
await cp(`manifest.${target}.json`, `${outdir}/manifest.json`);

// Stores reject an upload whose version doesn't match what we think we're shipping.
const { version: pkgVersion } = JSON.parse(await readFile('package.json', 'utf8'));
const { version: manifestVersion } = JSON.parse(await readFile(`${outdir}/manifest.json`, 'utf8'));
if (manifestVersion !== pkgVersion) {
  throw new Error(
    `manifest.${target}.json is at ${manifestVersion} but package.json is at ${pkgVersion}. ` +
      'Bump with `npm version <patch|minor|major>` to keep them in sync.',
  );
}

console.log(`Built ${outdir}`);
