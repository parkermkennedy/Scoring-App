// Adds the service worker that lets the web app open without internet: dist/sw.js.
// Runs after `expo export` as part of `npm run build:web`, and fails the build if a needed file would be missing offline.
import { readFile } from 'node:fs/promises';

import { generateSW } from 'workbox-build';

const DIST = 'dist';

// Everything the app needs to run. The export also holds icon sets and font styles the app never shows; those are left out.
const FILES = [
  'index.html',
  'manifest.json',
  'favicon.ico',
  '*.png',
  '_expo/static/js/web/*.js',
  'assets/**/Ionicons.*.ttf',
  'assets/**/Fraunces_600SemiBold.*.ttf',
  'assets/**/Fraunces_700Bold.*.ttf',
];

let saved = [];
const { size, warnings } = await generateSW({
  globDirectory: DIST,
  globPatterns: FILES,
  // Replaces the default, which skips node_modules: the export keeps its fonts in assets/node_modules.
  globIgnores: ['404.html'],
  swDest: `${DIST}/sw.js`,
  maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
  // Files with a content hash in their name never change, so they need no extra version check.
  dontCacheBustURLsMatching: /[-.][0-9a-f]{32}\./,
  // Every address in the app is the same page; the router picks the screen.
  navigateFallback: 'index.html',
  cleanupOutdatedCaches: true,
  // Lets the first visit work offline straight away.
  clientsClaim: true,
  // A new version waits until the player taps Refresh or closes the app, so it never swaps files mid-game.
  skipWaiting: false,
  inlineWorkboxRuntime: true,
  sourcemap: false,
  manifestTransforms: [
    async (manifest) => {
      saved = manifest.map((entry) => entry.url);
      return { manifest, warnings: [] };
    },
  ],
});

const problems = [...warnings];
for (const pattern of FILES) {
  const file = pattern.split('/').at(-1);
  const matcher = new RegExp(`(^|/)${file.replaceAll('.', '\\.').replaceAll('*', '[^/]*')}$`);
  if (!saved.some((url) => matcher.test(url))) problems.push(`Nothing in the build matches ${pattern}.`);
}
const html = await readFile(`${DIST}/index.html`, 'utf8');
for (const [, src] of html.matchAll(/<script[^>]* src="([^"]+)"/g)) {
  if (!saved.some((url) => src.endsWith(`/${url}`))) problems.push(`index.html loads ${src}, which is not saved for offline use.`);
}
if (problems.length) {
  console.error(`Offline support is incomplete:\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log(`Offline support: ${saved.length} files, ${(size / 1024 / 1024).toFixed(1)} MB.`);
