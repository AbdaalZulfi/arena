// After `expo export --platform web`: make dist/ installable from the browser (PLAN.md 13).
// iPhones use the web app from the home screen (no App Store), so index.html gets the
// home-screen tags, a manifest and the app icon. Run from apps/mobile.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const dist = 'dist';
const bg = '#111827';
/** tokens.ts light.bg */
const lightBg = '#F3F4F6';

copyFileSync('assets/images/icon.png', `${dist}/icon-1024.png`);
// Sharp icons for browser tabs, the web manifest and the Home Screen (user request 2026-12-14).
for (const size of [32, 192, 512]) copyFileSync(`assets/images/web/icon-${size}.png`, `${dist}/icon-${size}.png`);

// Android App Links (PLAN.md 7): lets the installed app open invite links (/welcome) instead of the
// browser. The fingerprint is the SHA-256 of the app's signing certificate, which Expo holds.
mkdirSync(`${dist}/.well-known`, { recursive: true });
writeFileSync(
  `${dist}/.well-known/assetlinks.json`,
  JSON.stringify(
    [
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: 'com.abdaalrana.arena',
          sha256_cert_fingerprints: ['5A:C7:DF:67:29:72:FE:F3:66:DE:46:C3:F2:72:0D:F3:35:06:01:A9:A3:EA:96:81:32:79:2B:AC:D8:BC:4E:48'],
        },
      },
    ],
    null,
    2,
  ),
);
copyFileSync('assets/images/icon.png', `${dist}/apple-touch-icon.png`);

// Web push (PLAN.md 3.10): OneSignal's service worker, which must be served from the site root.
writeFileSync(`${dist}/OneSignalSDKWorker.js`, 'importScripts("https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.sw.js");\n');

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
      icons: [
        { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        { src: '/icon-1024.png', sizes: '1024x1024', type: 'image/png', purpose: 'any' },
      ],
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
  '<link rel="icon" type="image/png" sizes="32x32" href="/icon-32.png" />',
  '<link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png" />',
  '<link rel="apple-touch-icon" href="/apple-touch-icon.png" />',
  '<meta name="apple-mobile-web-app-capable" content="yes" />',
  '<meta name="mobile-web-app-capable" content="yes" />',
  '<meta name="apple-mobile-web-app-title" content="Arena" />',
  '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />',
  `<meta name="theme-color" content="${bg}" />`,
  `<style>html,body{background:var(--bg,${bg})}</style>`,
  // The Appearance setting (PLAN.md 9.3b), applied before the app loads so a light start never
  // flashes dark: page colour, browser bar colour, and dark status bar text on iPhones.
  `<script>try{var a=localStorage.getItem('appearance');if(a==='light'||(a!=='dark'&&!matchMedia('(prefers-color-scheme: dark)').matches)){document.documentElement.style.setProperty('--bg','${lightBg}');document.querySelector('meta[name=theme-color]').setAttribute('content','${lightBg}');document.querySelector('meta[name=apple-mobile-web-app-status-bar-style]').setAttribute('content','default')}}catch(e){}</script>`,
].join('\n    ');
if (!html.includes('rel="manifest"')) html = html.replace('</head>', `    ${head}\n  </head>`);
writeFileSync(`${dist}/index.html`, html);
console.log('web-pwa: manifest, icons and home-screen tags added');
