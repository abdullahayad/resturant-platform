// Adds what app.json can't hold: the Google Maps key for the Android map
// (Explore > Map). It comes from the GOOGLE_MAPS_API_KEY environment
// variable - set on expo.dev for the preview/production builds - so it is
// never written in the code. The key is restricted in Google Cloud to this
// app's package name and signing certificate.
//
// One local-testing switch: LIGETA_WEB_SPA=1 serves the web test version as
// a plain single page (no server-side page rendering, which kept freezing
// the local dev server). Builds never set it.
module.exports = ({ config }) => ({
  ...config,
  ...(process.env.LIGETA_WEB_SPA === '1' ? { web: { ...config.web, output: 'single' } } : {}),
  plugins: [
    ...(config.plugins ?? []),
    ['react-native-maps', { androidGoogleMapsApiKey: process.env.GOOGLE_MAPS_API_KEY ?? '' }],
  ],
});
