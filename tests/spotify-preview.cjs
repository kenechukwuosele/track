const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
module.exports = async (base) => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const p = await browser.newPage({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    p.setDefaultTimeout(8000);
    p.on("pageerror", (e) => unexpected.push(e.message));
    p.on("dialog", async (d) => {
      console.log(d.message());
      if (d.message().startsWith("Share approximate")) await d.accept();
      else await d.dismiss();
    });
    await p.addInitScript(() => {
      const position = (cb) =>
        setTimeout(
          () =>
            cb({
              coords: { latitude: 51.5, longitude: -0.12, accuracy: 5 },
              timestamp: Date.now(),
            }),
          20,
        );
      Object.defineProperty(navigator, "geolocation", {
        value: {
          getCurrentPosition: position,
          watchPosition: position,
          clearWatch: (id) => clearTimeout(id),
        },
      });
    });
    const item = {
      id: "fixture1",
      name: "One",
      artists: [{ name: "Tester" }],
      type: "track",
      duration_ms: 200000,
    };
    const phone = {
        id: "phone-1",
        type: "Smartphone",
        name: "Test phone",
        is_active: false,
      },
      pc = {
        id: "pc-2",
        type: "Computer",
        name: "Test computer",
        is_active: false,
      };
    let devices = [],
      targets = [];
    let auth,
      exchange,
      played,
      profile,
      invalid = true;
    const unexpected = [],
      queries = [];
    let endpoint;
    await p.route("**/*", async (r) => {
      const req = r.request(),
        u = new URL(req.url()),
        path = u.pathname;
      if (u.href.startsWith(base)) return r.continue();
      const headers = {
        "access-control-allow-origin": "*",
        "access-control-allow-methods": "GET,PUT,POST,OPTIONS",
        "access-control-allow-headers": "Authorization,Content-Type",
      };
      const ok = (json) => r.fulfill({ headers, json });
      if (req.method() === "OPTIONS")
        return r.fulfill({ headers, status: 204 });
      if (u.host === "photon.komoot.io") {
        assert.equal(
          u.searchParams.has("lat") || u.searchParams.has("lon"),
          false,
        );
        const q = u.searchParams.get("q");
        queries.push(q);
        if (q === "offline") return r.abort();
        if (q === "nowhere") return ok({ features: [] });
        return ok({
          features: ["Bridge", "Bridge Park"].map((name, i) => ({
            properties: { name, city: "London", country: "United Kingdom" },
            geometry: { coordinates: [-0.11 + i * 0.02, 51.51] },
          })),
        });
      }
      if (u.host === "routing.openstreetmap.de") endpoint = path;
      if (u.host === "accounts.spotify.com" && path === "/authorize") {
        auth = u.searchParams;
        return r.fulfill({
          status: 302,
          headers: {
            location:
              base +
              "?code=fixture&state=" +
              (invalid ? "wrong" : auth.get("state")),
          },
        });
      }
      if (u.host === "accounts.spotify.com" && path === "/api/token") {
        exchange = new URLSearchParams(req.postData());
        return ok({
          access_token: "test",
          refresh_token: "test",
          expires_in: 3600,
        });
      }
      if (u.host === "vector.openstreetmap.org")
        return r.fulfill({ headers, status: 204 });
      if (u.host === "tile.openstreetmap.org")
        return r.fulfill({
          contentType: "image/svg+xml",
          body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>',
        });
      if (u.host === "routing.openstreetmap.de") {
        profile = path.split("/")[1];
        const geometry = {
          coordinates: path
            .split("/")
            .pop()
            .split(";")
            .map((x) => x.split(",").map(Number)),
        };
        const leg = { distance: 400, duration: 300, geometry };
        return ok({
          code: "Ok",
          routes: [
            {
              ...leg,
              legs: [
                {
                  steps: [
                    { ...leg, maneuver: { type: "depart" }, name: "Test" },
                  ],
                },
              ],
            },
          ],
        });
      }
      if (u.host === "api.spotify.com") {
        if (path === "/v1/me/playlists")
          return ok({ items: [{ id: "running", name: "Test Run" }] });
        if (path === "/v1/playlists/running/items")
          return ok({
            items: [
              { item },
              { item: { ...item, id: "fixture2", name: "Two" } },
            ],
          });
        if (path === "/v1/me/player/devices") return ok({ devices });
        if (path === "/v1/me/player/play") {
          targets.push(u.searchParams.get("device_id"));
          played = req.postDataJSON();
          return r.fulfill({ headers, status: 204 });
        }
        if (path === "/v1/me/player")
          return ok({ is_playing: true, item, progress_ms: 1000 });
        if (path === "/v1/me/player/queue") return ok({ queue: [item] });
      }
      if (path !== "/favicon.ico") unexpected.push(u.host + path);
      return r.abort();
    });
    const show = (t) => p.getByText(t, { exact: true }).first();
    const tap = (t) => show(t).tap();
    await p.goto(base);
    const map = p.getByLabel("OpenStreetMap", { exact: true });
    await tap("Plan my own trip");
    await p.getByText("Set up your first trip").waitFor();
    await p.getByLabel("Close", { exact: true }).tap();
    await map.waitFor();
    const tiles = () =>
      map
        .locator("img")
        .evaluateAll((imgs) => imgs.map((x) => x.src).join(","));
    const initial = await tiles();
    await p.mouse.move(92, 300);
    await p.mouse.down();
    await p.mouse.move(360, 310, { steps: 8 });
    await p.mouse.up();
    assert.notEqual(await tiles(), initial);
    assert.equal(await p.getByLabel("Clear destination").count(), 0);
    await p.getByLabel("Zoom in").tap();
    await p.waitForFunction(() =>
      document.querySelector(".canvas img").src.includes("/15/"),
    );
    await p.getByLabel("Zoom out").tap();
    await p.waitForFunction(() =>
      document.querySelector(".canvas img").src.includes("/14/"),
    );

    const touch = await p.context().newCDPSession(p);
    const fingers = (type, spread) =>
      touch.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: spread
          ? [
              { id: 1, x: 190 - spread, y: 350 },
              { id: 2, x: 190 + spread, y: 350 },
            ]
          : [],
      });
    await fingers("touchStart", 40);
    await fingers("touchMove", 85);
    await fingers("touchEnd", 0);
    await p.waitForFunction(() =>
      document.querySelector(".canvas img").src.includes("/15/"),
    );
    assert.equal(await p.getByLabel("Clear destination").count(), 0);
    const search = p.getByLabel("Search destination");
    await search.fill("Br");
    await p.waitForTimeout(650);
    assert.deepEqual(queries, []);
    await search.fill("nowhere");
    await p.getByText(/No places found/).waitFor();
    await search.fill("offline");
    await p.getByText(/Search unavailable/).waitFor();
    await search.fill("Bri");
    await search.fill("Bridge");
    await p.getByRole("option").first().waitFor();
    assert.deepEqual(queries, ["nowhere", "offline", "Bridge"]);
    await search.press("ArrowDown");
    await search.press("ArrowDown");
    await search.press("Enter");
    assert.equal(await search.inputValue(), "Bridge Park");
    await p.getByLabel("Clear destination").tap();
    for (const bad of [true, false]) {
      invalid = bad;
      if (!bad) await p.getByLabel("Close", { exact: true }).tap();
      if (bad) {
        await p
          .getByLabel("OpenStreetMap", { exact: true })
          .tap({ position: { x: 90, y: 300 } });
        await search.fill("Bridge");
        await p.locator(".name-pin").tap();
        await tap("Play");
      } else {
        await search.fill("Bridge");
        await p.getByRole("option").first().tap();
        await tap("Play");
      }
      await p.getByLabel("Spotify client ID").fill("a".repeat(32));
      await Promise.all([
        p.waitForRequest((req) => req.url().startsWith(base + "?code=")),
        tap("Connect Spotify"),
      ]);
      if (bad) {
        await p.getByLabel("Spotify client ID").waitFor();
        await p.waitForURL(base);
        assert.equal(exchange, undefined);
      }
    }
    await tap("Choose from Spotify");
    assert.equal(auth.get("redirect_uri"), base);
    assert.equal(exchange.get("redirect_uri"), base);
    assert.equal(auth.get("code_challenge_method"), "S256");
    assert.equal(
      createHash("sha256")
        .update(exchange.get("code_verifier"))
        .digest("base64url"),
      auth.get("code_challenge"),
    );
    await tap("Test Run");
    await tap("Play");
    await show("Open Spotify").waitFor();
    assert.equal(targets.length, 0);
    devices = [phone, pc, { id: "x", is_restricted: true, name: "Restricted" }];
    await tap("Refresh devices");
    await show("Test computer").waitFor();
    assert.equal(await show("Restricted").count(), 0);
    await tap("Cancel");
    assert.equal(targets.length, 0);
    await tap("Play");
    await tap("Test computer");
    await p.getByText(/Playback requested on Test computer/).waitFor();
    assert.deepEqual(targets, ["pc-2"]);
    devices = [phone];
    await tap("Play");
    await p.getByText(/Playback requested on Test phone/).waitFor();
    assert.deepEqual(targets, ["pc-2", "phone-1"]);
    devices = [phone, { ...pc, is_active: true }];
    console.log(
      "Empty devices, refresh, cancel, choice, restricted and sole inactive device passed",
    );
    assert.equal(await search.inputValue(), "");
    await search.fill("Bridge");
    await p.getByRole("option").first().tap();
    await tap("Use my location");
    await show("My location").waitFor();

    await tap("Preview route");
    await tap("Play");
    await show("One").waitFor();
    assert.deepEqual(targets, ["pc-2", "phone-1", "pc-2"]);
    assert.ok(endpoint.endsWith(";-0.110,51.510"));
    assert.deepEqual(played.uris, [
      "spotify:track:fixture1",
      "spotify:track:fixture2",
    ]);
    assert.ok(profile === "routed-car" || profile === "routed-foot");
    await tap("Exit");
    await show("Along the way").waitFor();
    await show("One").waitFor();
    assert.deepEqual(unexpected, []);
    console.log(
      "Mocked OAuth rejection, PKCE, playlist, GPS, map pin, routing, playback request and Exit passed",
    );
  } finally {
    await browser.close();
  }
};
