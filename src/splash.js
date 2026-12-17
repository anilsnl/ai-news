// iOS launch images: CSS width, CSS height (portrait) and device pixel ratio.
// Each size gets a portrait and a landscape PNG in public/splash/v2/ (scripts/splash.py).
export const SPLASH = [
  [440, 956, 3], [402, 874, 3], [430, 932, 3], [420, 912, 3], [393, 852, 3], [428, 926, 3], [390, 844, 3],
  [375, 812, 3], [414, 896, 3], [414, 896, 2], [414, 736, 3], [375, 667, 2], [320, 568, 2],
  [1032, 1376, 2], [1024, 1366, 2], [834, 1210, 2], [834, 1194, 2], [834, 1112, 2], [820, 1180, 2],
  [810, 1080, 2], [768, 1024, 2], [744, 1133, 2],
];

export const splashLinks = () => SPLASH.map(([w, h, d]) => [false, true].map((l) =>
  `<link rel="apple-touch-startup-image" media="screen and (device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${d}) and (orientation: ${l ? 'landscape' : 'portrait'})" href="/splash/v2/${l ? h * d : w * d}x${l ? w * d : h * d}.png">`
).join('\n')).join('\n');
