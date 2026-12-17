// iOS launch image: one link with no media query, pointing to /splash/v3/1290x2796.jpg (made by scripts/splash.py).
// On Anıl's iPhone 15 Pro Max (iOS 26, Display Zoom default) a link with a device-size media query never showed
// (tested on 2026-12-17 with a single-link test page), while the same link without a query did. The logo sits in
// the middle of the image, so iOS can crop it for any screen.
export const splashLinks = () => '<link rel="apple-touch-startup-image" href="/splash/v3/1290x2796.jpg">';
