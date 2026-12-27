<p align="center">
  <img src="docs/track.svg" width="100%" alt="Track — Seven songs away. A journey measured in music.">
</p>

<p align="center">
  <strong>Walk it. Drive it. Remember what was playing.</strong><br>
  An iOS and Android project by <a href="https://github.com/kenechukwuosele">kenechukwuosele</a>
</p>

<p align="center">
  <a href="#try-the-silent-demo">Try the demo</a> ·
  <a href="#how-many-songs-away">The algorithm</a> ·
  <a href="#what-ive-tested">Test results</a> ·
  <a href="#live-device-setup">Device setup</a>
</p>

## Track

I wanted to answer two questions with the same map. **How many songs until I get there?** And later, **what was playing when I crossed the river?**

Track pairs a route with a listening queue. Before you leave, it estimates where each song will end. After you arrive, it shows where you actually heard each one. For the run you repeat every Saturday, you can save the path with its own playlist.

<p align="center">
  <img src="previews/Walk.png" width="31%" alt="Walking preview for Hill Gardens, seven songs in 22 minutes">
  <img src="previews/Navigation.png" width="31%" alt="A left turn in two songs, with playback controls below the map">
  <img src="previews/History.png" width="31%" alt="Selecting Evergreen highlights the blue section of the recorded trip">
</p>

<p align="center"><sub>Plan a walk · Follow a drive · Revisit a song<br>390 × 844 browser captures from the silent demo. The roads, covers and songs are fictional.</sub></p>

> **Development status** — The sample runs without credentials. The iOS and Android JavaScript bundles export successfully. Spotify playback, Google Maps routing and GPS recording still need verification together on physical phones.

## iPhone browser pilot

[Track on the web](https://track.kenechukwuosele.me/) shows an illustrated sample drive before Spotify sign-in. Approved Spotify testers can sign in to unlock Google Maps, place search and walking or driving directions. The [privacy policy](https://track.kenechukwuosele.me/privacy/) explains what leaves the browser. Real Google searches and routes were checked with simulated Spotify and location data. The combined phone test is still pending.

[Read the iPhone test guide](IPHONE-TEST.md) for setup, the local community-map variant and session limits.

## Try the silent demo

Use Node.js 22.15 and npm. From the project root, run the following commands.

```sh
npm ci
npm start -- --web
```

The default local web build uses OpenStreetMap. Choose **Walk** or **Drive**, then **Demo** → **Try a silent sample trip**. No location permission or sign-in is required. The silent trip uses the same React Native screens with a drawn map and accelerated, silent playback.

| Try this | What to look for |
| --- | --- |
| [Drive to Hill Gardens](previews/Drive.png) | The 13-minute route fits four songs. |
| [Take the long way](previews/Alternative.png) | Two more minutes bring a fifth song into the trip. |
| Pause, resume or skip | The estimate follows the music while the journey keeps moving. |
| Let the trip finish, then tap **Evergreen** in History | The corresponding section of the walk stands out on the map. |

### A playlist for the park loop

<img align="right" src="previews/SavedRoute.png" width="205" alt="Saved Park loop with Morning Run selected and controls to change or clear it">

Bookmark a route in the preview, or choose **Save as route** from a past trip. Give it a name and choose its music. Two paths to the same destination can have different playlists.

Open **Plan → Saved routes** and select a path. **Use route** restores the saved path. For a live trip, Track requests the current contents of the chosen playlist from Spotify.

- **Change playlist** updates just that route.
- **Clear playlist** keeps the path and falls back to Liked Songs, or Riverside in the sample.
- **Remove saved route** leaves trip history and the Spotify playlist intact.

A saved preview retains the original estimate. A route made from History uses observed positions and elapsed time, without turn instructions. Start near the saved starting point.

<br clear="right">

## How many songs away?

Imagine the current song has **30 seconds** left. The next two tracks last **3:00** and **4:10**. The count includes the song playing now.

| Remaining journey | Music needed | Display |
| --- | --- | --- |
| 0:30 | The end of the current track | 1 song |
| 3:30 | The current track and all of the next one | 2 songs |
| 3:31 | One second of the third track, too | 3 songs |
| 8:00 | The three known tracks cover 7:40 | 3+ songs |

The plus sign tells you the queue ends before the route does. A pause suspends the count. No average song length fills in the gap.

**Prediction.** [journey.mjs](journey.mjs) consumes actual track durations. [geometry.mjs](geometry.mjs) uses each route step’s share of travel time to place the changes on the road. A slow block can contain more music than a long, fast stretch. Without step timing, the estimate assumes uniform speed.

**Observation.** [useJourney.ts](useJourney.ts) samples Spotify playback about every five seconds and pairs it with a recent GPS fix. Pauses and unconfirmed playback appear in gray. A gap over 25 seconds starts a separate section. A short skip can fall between samples.

## What I’ve tested

| Area | Evidence |
| --- | --- |
| Logic and route server | **32 tests passed** with Node’s test runner, including route access controls, OAuth, offline credential checks and simulated SQLCipher availability. Device encryption still needs a native test. |
| Browser interaction | **Previously passed** at 390 × 844 in Chrome before security changes. Tested walking, driving, alternate selection, playback controls, arrival, history, saving a recorded path, changing and clearing music, reloading two routes and removing a bookmark. |
| Toolchain | **Passed** strict TypeScript checks and Expo exports for iOS, Android and web. |
| Still to verify | Native compilation and signing, OAuth callback, real playback, live Google responses, GPS accuracy and SQLite persistence across a phone restart. |

<details>
<summary><strong>Reproduce the checks</strong></summary>

```sh
npm run check
npm test
npm exec --offline -- expo export --platform all --output-dir dist/native
```

The server tests require loopback access. They use mocked provider responses. The optional [screenshot harness](tests/preview.cjs) requires locally available Chrome and a resolvable Playwright package, for example on `NODE_PATH`. These are separate from the app dependencies.

```sh
node tests/preview.cjs --combined
node tests/preview.cjs --combined --saved-routes
```

The harness writes demo images to `previews/`. Use only fictional data for public screenshots.

</details>

## Inside the app

| Responsibility | Implementation |
| --- | --- |
| Screens and flow | [App.tsx](App.tsx), [Directions.tsx](Directions.tsx) and [useTrack.ts](useTrack.ts) use Expo SDK 54, React Native 0.81 and TypeScript. |
| Spotify | [spotify.ts](spotify.ts) uses authorization code with PKCE, SecureStore, playlist and saved-track reads, and Spotify Connect controls. It requests up to 100 playable tracks for the starting queue. Spotify handles audio. |
| Routing | [server.mjs](server.mjs) validates requests and calls Google Routes. [trips.ts](trips.ts) decodes the returned paths. [JourneyMap.tsx](JourneyMap.tsx) renders live routes with react-native-maps. |
| Reuse and history | [savedRoutes.mjs](savedRoutes.mjs) keeps playlist references separate from trip records. [storage.ts](storage.ts) uses SQLite. [storage.web.ts](storage.web.ts) keeps browser trip history in memory and bookmarks in browser local storage. |

## Live device setup

These steps apply to native builds. For Safari use [the web pilot guide](IPHONE-TEST.md).

Use a private development environment. Review the [release constraints](#privacy-and-release-constraints) before connecting real accounts. The silent demo needs none of the following credentials.

### 1. Configure Spotify

Copy [.env.example](.env.example) to an ignored `.env` for local configuration. Keep real values out of Git, screenshots and issue reports.

1. Register a Web API app in the [Spotify developer dashboard](https://developer.spotify.com/dashboard). Register the exact callback `com.trackjourneys.mobile://callback`.
2. Set `EXPO_PUBLIC_SPOTIFY_CLIENT_ID` to the public client ID. The mobile PKCE flow requires no client secret.
3. Use a Spotify Premium account with [access to the app](https://developer.spotify.com/personal/documentation/web-api/concepts/user-management). Add testers through User Management when required.
4. Open Spotify on your preferred device. Playback can start from paused. Track targets the active or sole controllable device, or asks you to choose. If none appear, open Spotify with the same Premium account and refresh devices.

### 2. Configure Google Maps and the route server

In a billing-enabled [Google Cloud project](https://console.cloud.google.com/google/maps-apis/overview), enable Routes API and the Maps SDK for each test platform. Set quotas. Use separate restricted keys.

| Variable | Where it belongs | Restriction or value |
| --- | --- | --- |
| `GOOGLE_MAPS_ANDROID_KEY` | Native Android build | Maps SDK for Android, package `com.trackjourneys.mobile` and the signing certificate’s SHA-1 |
| `GOOGLE_MAPS_IOS_KEY` | Native iOS build | Maps SDK for iOS and bundle ID `com.trackjourneys.mobile` |
| `GOOGLE_ROUTES_KEY` | Server environment only | Routes API and the server’s outgoing IP |
| `EXPO_PUBLIC_ROUTE_URL` | Mobile environment | Private HTTPS endpoint reachable by the phone, including `/route` |

Native SDK keys are embedded during prebuild. Rebuild after changing them. Never give the Routes key an `EXPO_PUBLIC_` prefix.

Run `npm run routes` with the server’s own `.env`, or `node server.mjs` with injected environment variables. The service defaults to `127.0.0.1:8787`. Keep it behind a private HTTPS gateway with access controls and quotas. Disable request and authorization logging. Set ROUTE_ACCESS_TOKEN on the server only. Generate it privately with `node -p "require('node:crypto').randomBytes(32).toString('hex')"`. Enter it in native Settings → Private route server. Rotate it if a tester leaves. This private pilot shares one credential and allows 20 requests per minute and three concurrent requests per server process. Use per-user authentication and shared quotas before scaling beyond the pilot. Never add this token to EXPO_PUBLIC variables.

Rebuild the native binary to enable SQLCipher. On first successful open Track copies legacy trips and bookmarks to encrypted storage before clearing the old records. The key is device-bound. When unavailable, new records live only in memory. Older records cannot be cleared in this mode. Verify migration on a test device before upgrading. Existing backups may still contain plaintext.

### 3. Build and check on a phone

| Target | Prerequisites | Command |
| --- | --- | --- |
| Android | Android SDK, compatible JDK and an authorized USB debugging device | `npm run android -- --device` |
| iOS | A Mac with Xcode, signing and a paired iPhone, or a provisioned remote build workflow | `npm run ios -- --device` on the Mac |

Use `npm start` for an installed development build. Expo Go and the browser preview cannot verify the custom callback and native map configuration.

Sign in directly on the phone. Grant library, playlist, playback and precise foreground location access. Check a short familiar walk first. Verify the destination, playlist and alternate route if available. **Start** changes the active playback queue. Compare a pause and a skip against Spotify. **Exit** saves observed positions and leaves playback running.

Reopen History, select a song, save the route and restart the app. Check the association, then remove the test data. Test GPS loss and an off-route refresh. For a drive, have a passenger operate the phone. Turn cues are estimates. Follow road signs and local conditions.

## Offline release checks

Run `npm run security` to check working files visible to Git and staged changes. After a web export, run `npm run security -- dist/security-verified` with the actual export directory. A finding returns a nonzero exit code. The scan looks for configured credentials, common key formats and sensitive filenames. It runs locally and does not inspect Git history, APK contents or dependency advisories.

## Privacy and release constraints

- **Location.** Keep Track visible. Locking the screen or switching apps can create gaps. The native route server receives location and destination and passes them to Google. Native records use SQLCipher. Confirming Spotify disconnection deletes trips and bookmarks. Settings also offers independent deletion. Web live routes and history expire on reload. Only sample bookmarks persist. See IPHONE-TEST.md for browser location sharing.
- **Provider review.** [Google’s Routes API policies](https://developers.google.com/maps/documentation/routes/policies) restrict caching. The current preview bookmark stores route geometry and instructions. Review or replace that storage before live distribution. [Spotify’s developer policy](https://developer.spotify.com/policy) also restricts integration with other services’ content. No provider clearance is claimed.
- **Design credit.** The map-first layout takes inspiration from @tatiana.digital_’s *What if we mix Google Maps and Spotify?* reel. The screenshots show Track’s implementation with illustrated sample roads and fictional music. Typography uses [Poppins](https://github.com/itfoundry/Poppins) and controls use [Ionicons](https://ionic.io/ionicons).

<p align="center"><strong>Track</strong> · Built by <a href="https://github.com/kenechukwuosele">kenechukwuosele</a></p>
