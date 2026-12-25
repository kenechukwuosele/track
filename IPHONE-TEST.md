# Track on an iPhone from Windows

The **Spotify + GPS** browser pilot uses OpenStreetMap tiles and the FOSSGIS OSRM service for walking and driving. Native builds still use Google. No Google billing, iOS signing or client secret is needed for the browser path.

## Before signing in

- GitHub Pages is configured for https://track.kenechukwuosele.me/ on the gh-pages branch. Verify DNS and a valid HTTPS connection before registering the web callback.
- Review [Spotify’s integration restrictions](https://developer.spotify.com/policy) before live use. Combining services and keeping listening data need review. No provider clearance is implied.
- Add the final address displayed by Track as an additional [Spotify redirect](https://developer.spotify.com/personal/documentation/web-api/concepts/redirect_uri), including its trailing slash. Keep the native redirect. A Windows LAN HTTP address will not work on iPhone.
- Use your own approved Premium account. Start with a playlist you own. Some listed playlists may be inaccessible.

## First walk

1. In Safari open Track. The map starts in central London until you choose **Use my location** or your browser reports previously granted permission. OpenStreetMap receives requests for the visible area. Tap **Spotify + GPS**, enter the public Client ID locally and choose **Connect Spotify**. Sign in only on Spotify. Track verifies the return using state and PKCE. Temporary sign-in information lives in the tab’s session storage. Access and refresh tokens stay in memory.
2. Choose **Walk**, open **Choose from Spotify** and select a playlist. Check that Liked Songs is also available. Play a song in Spotify on this iPhone and return to the same Safari tab. Start will replace playback on the active Spotify device.
3. At a public starting point tap **Use my location** or **My location** and allow precise location. Drag to pan, pinch or use the zoom buttons, tap to pin a nearby destination and choose **Preview route**. The [tile service](https://operations.osmfoundation.org/policies/tiles/) sees the map area. The [community router](https://routing.openstreetmap.de/about.html) logs requests including both endpoints. Use only for light manual tests. Avoid home addresses. There is no live traffic or automatic rerouting.
4. Save the route with its playlist. Tap **Start** and check the first song against Spotify. Keep Safari visible. Skip once and compare the count. Note which song plays at two landmarks. Use **Exit**, inspect **Along the way**, then reopen the saved route. Repeat with another playlist and check that changing or clearing one leaves the other intact.
5. Reload ends sign-in and clears trip history. Saved paths and playlist references persist in local storage when available. Remove test bookmarks separately. Locking the screen or switching apps can interrupt GPS and playback observations.

## Reproduce the local build

With the existing dependencies in PowerShell, run

```powershell
Remove-Item Env:TRACK_WEB_PATH -ErrorAction SilentlyContinue
node_modules\.bin\expo.cmd export --platform web --output-dir dist/web
node tests/preview.cjs --local --spotify
node tests/preview.cjs --local --mobile
```

Browser checks require Chrome and resolvable Playwright. The Spotify check uses fixtures for OAuth, playlists, playback, GPS, tiles and routing. It cannot establish live service availability, account eligibility, Safari compatibility or real location accuracy. The Pages site uses root-relative paths. Preserve its CNAME and .nojekyll files. Keep source files, environment files and the native proxy out of the hosting artifact.
