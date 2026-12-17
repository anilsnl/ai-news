// iOS launch images: CSS width, CSS height (portrait) and device pixel ratio.
// Each size gets a portrait and a landscape JPEG in public/splash/v3/ (scripts/splash.py).
// The last link has no media query: on Anıl's iPhone 15 Pro Max (iOS 26) the sized links never showed,
// while a single link without a query did (/ios-test-a). The image is centred, so iOS can crop it for any screen.
export const SPLASH = [
  [440, 956, 3], [402, 874, 3], [430, 932, 3], [420, 912, 3], [393, 852, 3], [428, 926, 3], [390, 844, 3],
  [375, 812, 3], [414, 896, 3], [414, 896, 2], [414, 736, 3], [375, 667, 2], [320, 568, 2],
  [1032, 1376, 2], [1024, 1366, 2], [834, 1210, 2], [834, 1194, 2], [834, 1112, 2], [820, 1180, 2],
  [810, 1080, 2], [768, 1024, 2], [744, 1133, 2],
];

export const splashLinks = () => SPLASH.map(([w, h, d]) => [false, true].map((l) =>
  `<link rel="apple-touch-startup-image" media="(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${d}) and (orientation: ${l ? 'landscape' : 'portrait'})" href="/splash/v3/${l ? h * d : w * d}x${l ? w * d : h * d}.jpg">`
).join('\n')).join('\n') +
  '\n<link rel="apple-touch-startup-image" href="/splash/v3/1290x2796.jpg">';
