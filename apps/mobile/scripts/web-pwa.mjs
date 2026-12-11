// After `expo export --platform web`: make dist/ installable from the browser (PLAN.md 13).
// iPhones use the web app from the home screen (no App Store), so index.html gets the
// home-screen tags, a manifest and the app icon. Run from apps/mobile.
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';

const dist = 'dist';
const bg = '#111827';

copyFileSync('assets/images/icon.png', `${dist}/icon-1024.png`);
copyFileSync('assets/images/icon.png', `${dist}/apple-touch-icon.png`);

writeFileSync(
  `${dist}/manifest.webmanifest`,
  JSON.stringify(
    {
      name: 'Arena',
      short_name: 'Arena',
      start_url: '/',
      scope: '/',
      display: 'standalone',
      orientation: 'portrait',
      background_color: bg,
      theme_color: bg,
      icons: [{ src: '/icon-1024.png', sizes: '1024x1024', type: 'image/png', purpose: 'any' }],
    },
    null,
    2,
  ),
);

let html = readFileSync(`${dist}/index.html`, 'utf8');
html = html.replace(
  /<meta name="viewport"[^>]*>/,
  '<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover" />',
);
const head = [
  '<link rel="manifest" href="/manifest.webmanifest" />',
  '<link rel="apple-touch-icon" href="/apple-touch-icon.png" />',
  '<meta name="apple-mobile-web-app-capable" content="yes" />',
  '<meta name="mobile-web-app-capable" content="yes" />',
  '<meta name="apple-mobile-web-app-title" content="Arena" />',
  '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />',
  `<meta name="theme-color" content="${bg}" />`,
  `<style>html,body{background:${bg}}</style>`,
].join('\n    ');
if (!html.includes('rel="manifest"')) html = html.replace('</head>', `    ${head}\n  </head>`);
writeFileSync(`${dist}/index.html`, html);
console.log('web-pwa: manifest, icons and home-screen tags added');
