# Track on an iPhone from Windows

## Hosted test

Open [Track](https://track.kenechukwuosele.me/) in Safari. Review [privacy](https://track.kenechukwuosele.me/privacy/) and tap **Sign in with Spotify** using an account approved for this app. The server exchanges the authorization code and checks playlist access. This unlocks Google Maps for the tab. The test session expires after eight hours.

Choose **Use my location**, then search **Where to?** for a public destination. Google receives your typed query and approximate start when available. Confirming a route shares both precise endpoints through the test backend. Choose a playlist and **Preview route** before tapping **Play**. Use **Exit** and review history before reloading. Keep Safari visible during the trip.

## Hosted test source

The public app ID is supplied at build time as EXPO_PUBLIC_SPOTIFY_CLIENT_ID. The Google browser build also needs EXPO_PUBLIC_GOOGLE_PREVIEW=1. Export Expo web at the domain root into dist/spotify-site, then run `node scripts/stage-spotify.cjs` to assemble the output in dist/spotify-site. This command does not publish anything. Preserve .nojekyll and the domain configuration when hosting on Pages.

For the Spotify gate, expose google-preview/device/test.js as /api/test alongside api/search.js and api/route.js using the google-preview package. Set SPOTIFY_CLIENT_ID on the server to the same app ID, TRACK_SESSION_SECRET to a private random signing secret and TRACK_TEST_MAPS_KEY to the demo key. Set these before deploying the backend. Never put secrets in Expo public variables. The Maps JavaScript loader necessarily receives the demo key after authorization. Keep this a limited test. For another domain, update the allowed origin, Spotify callback and backend address in the device sources and CSP together.

## Local community-map variant

The default browser export uses OpenStreetMap tiles, Photon and community routing. The remaining steps describe that local variant.

## Before signing in

- GitHub Pages is configured for https://track.kenechukwuosele.me/ on the gh-pages branch. Verify DNS and a valid HTTPS connection before registering the web callback.
- Review [Spotify’s integration restrictions](https://developer.spotify.com/policy) before live use. Combining services and keeping listening data need review. No provider clearance is implied.
- Add the final address displayed by Track as an additional [Spotify redirect](https://developer.spotify.com/personal/documentation/web-api/concepts/redirect_uri), including its trailing slash. Keep the native redirect. A Windows LAN HTTP address will not work on iPhone.
- Use your own approved Premium account. Start with a playlist you own. Some listed playlists may be inaccessible.

## First walk

1. In Safari open Track. The map starts in central London until you choose **Use my location**. OpenStreetMap receives requests for the visible area. Tap **Play**, enter the public Client ID locally and choose **Connect Spotify**. Sign in only on Spotify. Track verifies the return using state and PKCE. Temporary sign-in information lives in the tab’s session storage. Access and refresh tokens stay in memory.
2. Choose **Walk**, open **Choose from Spotify** and select a playlist. Check that Liked Songs is also available. Leave Spotify paused. Tap **Play** to request music on the active or only available device. With multiple idle players, pick one. If none appear, open Spotify with the same Premium account, return to Track and tap **Refresh devices**. With your start and destination set, **Play** also starts the fastest route. Use **Preview route** to choose an alternate.
3. At a public starting point tap **Use my location** or **My location** and allow precise location. Drag to pan, pinch or use the zoom buttons, tap to pin a nearby destination and choose **Preview route**. The [tile service](https://operations.osmfoundation.org/policies/tiles/) sees the map area. The [community router](https://routing.openstreetmap.de/about.html) logs both endpoints after confirmation. Track rounds each coordinate to three decimal places, which can shift a route to a different street. Photon receives typed searches of three or more characters. Drop a pin instead to avoid sharing search text. Select the destination after Spotify sign-in because redirects discard the draft. Use only for light manual tests. Avoid home addresses. There is no live traffic or automatic rerouting.
4. Save the route with its playlist. Tap **Start** and check the first song against Spotify. Keep Safari visible. Skip once and compare the count. Note which song plays at two landmarks. Use **Exit**, inspect **Along the way**, then reopen the saved route. Repeat with another playlist and check that changing or clearing one leaves the other intact.
5. Reload ends sign-in and clears trip history. Live bookmarks also expire on reload. Only sample bookmarks persist. Upgrading loads older live bookmarks into memory for this visit and removes their persistent copies. Settings lets you delete all trips and routes. Confirming disconnection clears them too. Locking the screen or switching apps can interrupt GPS and playback observations.

## Reproduce the local build

With the existing dependencies in PowerShell, run

```powershell
Remove-Item Env:TRACK_WEB_PATH -ErrorAction SilentlyContinue
node_modules\.bin\expo.cmd export --platform web --output-dir dist/web
node tests/preview.cjs --local --spotify
node tests/preview.cjs --local --mobile
```

Browser checks require Chrome and resolvable Playwright. The Spotify check uses fixtures for OAuth, playlists, playback, GPS, tiles and routing. It cannot establish live service availability, account eligibility, Safari compatibility or real location accuracy. The Pages site uses root-relative paths. Preserve its CNAME and .nojekyll files. Keep source files, environment files and the native proxy out of the hosting artifact.
