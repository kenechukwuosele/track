import test from "node:test";
import assert from "node:assert/strict";
import gate from "../google-preview/device/test.js";
const origin = "https://track.kenechukwuosele.me";
test("Track Google endpoints require successful Spotify app authorization", async (t) => {
  const old = process.env;
  process.env = {
    ...old,
    SPOTIFY_CLIENT_ID: "fixture-app",
    TRACK_SESSION_SECRET: "test-secret",
    TRACK_TEST_MAPS_KEY: "test-only",
  };
  t.after(() => {
    process.env = old;
  });
  async function call(body, bearer = "", from = origin) {
    const res = {
      code: 200,
      setHeader() {},
      status(n) {
        this.code = n;
        return this;
      },
      end() {},
      json(value) {
        this.value = value;
      },
    };
    await gate(
      {
        method: "POST",
        headers: {
          origin: from,
          "content-type": "application/json",
          authorization: "Bearer " + bearer,
        },
        body,
      },
      res,
    );
    return res;
  }
  let allowed = false;
  const mock = t.mock.method(globalThis, "fetch", async (url, opts) => {
    if (url === "https://accounts.spotify.com/api/token") {
      assert.equal(opts.body.get("redirect_uri"), origin + "/");
      assert.equal(opts.body.get("code_verifier"), "z".repeat(43));
      return Response.json({
        access_token: "test",
        refresh_token: "test",
        expires_in: 3600,
      });
    }
    assert.equal(url, "https://api.spotify.com/v1/me/playlists?limit=1");
    return Response.json({}, { status: allowed ? 200 : 403 });
  });
  assert.deepEqual((await call({ action:"status" })).value,{ready:true});
  assert.equal((await call({action:"status"},"","https://example.com")).code,403);
  for (const action of ["maps", "search", "route"]) {
    assert.equal((await call({ action })).code, 403);
    assert.equal((await call({ action }, "a".repeat(64))).code, 403);
  }
  assert.equal((await call({ action: "login" })).code, 400);
  assert.equal(mock.mock.callCount(), 0);
  const login = {
    action: "login",
    code: "test",
    code_verifier: "z".repeat(43),
  };
  assert.equal((await call(login)).code, 403);
  allowed = true;
  const { mapSession } = (await call(login)).value;
  assert.equal(
    (await call({ action: "maps" }, mapSession)).value.key,
    "test-only",
  );
  assert.equal(
    (await call({ action: "maps" }, mapSession, "https://example.com")).code,
    403,
  );
  const oldTime = Date.now();
  t.mock.method(Date, "now", () => oldTime + 9 * 3600000);
  assert.equal((await call({ action: "maps" }, mapSession)).code, 403);
});
