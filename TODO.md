# Track · first iPhone pilot

**Goal** — One person completes a familiar 10–15 minute walk, hears a chosen Spotify playlist, sees the count react to a skip, and reopens a trip showing the right songs on the right stretches of road. Repeat the path with the saved playlist. Use the foreground app for this pilot.

**P0** before calling the walk successful · **P1** before inviting another tester · **P2** before wider distribution. A checked box records specific evidence only. No live provider or phone test has passed yet.

## First test from Windows

Use the [Safari pilot](IPHONE-TEST.md). Google billing, the route proxy, Mac and signing tasks below apply only to the later native build.

- [x] Export the /track/ browser build and exercise simulated Spotify sign-in, playlist playback requests, GPS, map pin, route preview and trip history in Chrome.
- [ ] **P0** Approve HTTPS hosting and confirm the final URL before adding the exact web callback alongside the native callback.
- [ ] **P0** Check real map tiles, walking and driving routes, Spotify access and GPS on the iPhone. Review history before reload.

## 1. What the owner needs to do

- [x] **P0** Confirm an iPhone and Spotify Premium are available. Both confirmed by the owner.
- [ ] **Native only** Confirm access to a Mac with Xcode and device signing, or choose a provisioned remote iOS build workflow. A browser preview alone cannot run this native test.
- [x] **P0** Register Track in the [Spotify dashboard](https://developer.spotify.com/dashboard). The owner’s screenshot confirms the Personal Web API tier.
- [x] **P0** Owner confirmed the exact Spotify redirect URI `com.trackjourneys.mobile://callback` and all five scopes in `sessionAuth.ts`.
- [ ] **P0** Confirm tester access, local public client ID configuration and live sign-in. No client secret is needed.
- [x] **P0** Create the Google Cloud project. The owner confirmed the `track` project in the Cloud Console. Billing, API enablement and keys remain unverified.
- [ ] **Native only** Once the provider review and spending decision are settled, enable billing, [Maps SDK for iOS](https://developers.google.com/maps/documentation/ios-sdk/get-api-key) and [Routes API](https://developers.google.com/maps/documentation/routes/cloud-setup). Set quotas and billing alerts. Restrict one key to the iOS SDK and the signed bundle ID, and another to the Routes server. No Android key is needed for the first walk.
- [ ] **P0** Sign in personally on the iPhone. Select two playlists with clearly different opening tracks, activate the phone in Spotify Connect and allow precise foreground location. Choose a non-sensitive test path. Keep passwords, tokens, keys and raw location traces out of chat and Git.

## 2. Blockers and decisions

- [ ] **P0** Review [Spotify integration restrictions](https://developer.spotify.com/policy) on combining services and retaining metadata before connecting live accounts. Resolve any required permissions or reduce the live scope. Keep the silent demo available independently.
- [ ] **Native only** Check [Google route storage restrictions](https://developers.google.com/maps/documentation/routes/policies). Preview bookmarks currently retain full geometry, timings and steps. Establish a permitted reuse model before saving real Google responses. Separate user-recorded GPS paths from provider data.
- [ ] **Native only** No signed iPhone build or private, authenticated HTTPS route endpoint is verified. The local proxy has no built-in authentication. Keep it off the public internet.
- [ ] **P1** Agree on history retention and deletion. Native SQLite currently stores locations and listening details without database-level encryption. Disconnecting Spotify leaves this history in place.

## 3. Developer work

- [ ] **Native only** Prepare the iOS build and test the callback, client ID, bundle identifier and native Maps key together. Follow [the setup guide](README.md#live-device-setup). Keep the Routes key server-side only.
- [ ] **Native only** Protect the route endpoint with access control, request limits and redacted logs. Check that the phone can reach it over HTTPS. Report a route failure separately from a Spotify failure.
- [ ] **Native only** Replace restricted bookmark data where needed. Recompute routes from permitted inputs and let the tester confirm an alternate before playback. Keep the playlist tied to the saved route ID.
- [ ] **P0** Exercise no active Spotify device, expired authorization, a removed playlist, empty queue, offline use and API throttling. Show recovery actions. Never count a planned song as heard.
- [ ] **P1** Check short loops and paths crossing their own finish area. A route starting near the end currently has to travel beyond 60 m before auto-finish can occur. Test GPS drift and manual Exit.
- [ ] **P1** Make interruption and recovery explicit. Foreground recording can miss events while locked or backgrounded. Distinguish interrupted sessions from completed walks and avoid drawing a continuous track across missing samples.

## 4. Verified locally

- [x] **P0** Strict TypeScript and 16 Node tests passed, including song boundaries, pauses, gaps, route geometry, mocked HTTP responses and SQLite-backed route association checks.
- [x] **P0** Expo exported JavaScript for iOS, Android and web. No native binary or signing was verified.
- [x] **P0** Chrome at 390 × 844 ran the silent drive, alternative choice, controls, Exit, walk to arrival and history selection. A second scenario saved two playlist associations, reloaded, changed and cleared one, and saved and removed a route from History.
- [x] **P1** Chrome touch checks ran at 320 × 568, 375 × 667 and 430 × 932 plus their landscape counterparts. Checked shorter viewports, rotation, scrolling, overflow, touch controls and sample playback. Simulated safe insets, a keyboard-sized visual viewport, blocked storage, missing UUID support and no wake lock. WebKit was unavailable.

## 5. Untested acceptance checks

- [ ] **P0 · Spotify** On iPhone, verify browser sign-in returns to Track. Open Liked Songs and a private playlist. Compare Spotify’s actual current track, remaining seconds, queue, pause and skip with Track. Check the lower-bound count when the queue is short.
- [ ] **Native only · Google Maps** Verify the native map, destination pin, walking route, ETA, distance and alternatives when available. Take a safe detour and check the reroute. Follow street signs rather than relying on experimental directions.
- [ ] **P0 · GPS and history** Walk past two known landmarks. Note the actual song at each. Verify both sections after arrival in the same browser tab or after native relaunch. Test denied location and weak GPS. Delete the test trip and verify it stays deleted.
- [ ] **P0 · Saved playlists** Save two permitted routes with distinct playlists. Restart the phone app, open each and verify actual playback. Change one and clear it. Confirm Liked Songs is the fallback and the other route stays intact.
- [ ] **P1 · Interruptions** Test lock/unlock, incoming calls, backgrounding, Bluetooth changes, loss of network, force-close and relaunch. Confirm gaps stay visible and recovery never fabricates listening history.
- [ ] **P1 · Safari** Test the silent demo on the actual iPhone in both orientations. Expand and collapse browser bars, focus both fields, dismiss the keyboard, pinch zoom, scroll options, use VoiceOver and retry in Private Browsing. Check the home indicator and notch. Browser history is in memory. Blocked browser storage makes bookmarks session-only.
- [ ] **P1 · Android and driving** Repeat on a physical Android phone with its own SDK key and signing certificate. Have a passenger operate the phone during the driving test.
- [ ] **P2 · Release** Resolve provider and design rights, third-party notices, privacy disclosures and consent, support and deletion paths, signing, test distribution and store requirements. Record device model, OS version and redacted pass/fail notes before expanding the pilot.
