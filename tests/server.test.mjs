import { test, after } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
process.env.ROUTE_ACCESS_TOKEN = "a".repeat(64);
process.env.PORT = "0";
process.env.HOST = "127.0.0.1";
process.env.GOOGLE_ROUTES_KEY = "fake";
const { server } = await import("../server.mjs");
if (!server.listening) await once(server, "listening");
const send = global.fetch;
after(() => {
  global.fetch = send;
  server.close();
});
const origin = { latitude: 6.5, longitude: 3.4 };
const post = (mode, destination, token = process.env.ROUTE_ACCESS_TOKEN) =>
  send("http://127.0.0.1:" + server.address().port + "/route", {
    method: "POST",
    headers: token ? { Authorization: "Bearer " + token } : {},
    body: JSON.stringify({ origin, mode, destination }),
  });
test("invalid locations and modes stay local", async () => {
  global.fetch = () => {
    throw Error("unexpected external request");
  };
  assert.equal(
    (await post("WALK", { latitude: 91, longitude: 0 })).status,
    400,
  );
  assert.equal((await post("FLY", "London")).status, 400);
});
test("walk uses address, drive refresh uses coordinates and traffic", async () => {
  let request;
  global.fetch = async (url, options) => {
    assert.equal(options.redirect, "error");
    request = JSON.parse(options.body);
    return Response.json({
      routes: [
        {
          duration: "31.5s",
          distanceMeters: 120,
          polyline: { encodedPolyline: "abc" },
        },
      ],
    });
  };
  assert.deepEqual(await (await post("WALK", "Tōkyō")).json(), [
    { ms: 31500, meters: 120, line: "abc", steps: [] },
  ]);
  assert.equal(request.computeAlternativeRoutes, true);
  assert.deepEqual(request.destination, { address: "Tōkyō" });
  assert.equal(request.routingPreference, undefined);
  await post("DRIVE", origin);
  assert.equal(request.computeAlternativeRoutes, false);
  assert.equal(request.routingPreference, "TRAFFIC_AWARE");
  assert.deepEqual(request.destination.location.latLng, origin);
});
test("no route and provider failure remain distinct", async () => {
  global.fetch = async () => Response.json({});
  assert.equal((await post("WALK", "Island")).status, 404);
  global.fetch = async () =>
    new Response("private provider details", { status: 403 });
  const result = await post("DRIVE", "Island");
  assert.equal(result.status, 502);
  assert.deepEqual(await result.json(), {});
});

test("reject missing and incorrect credentials and cap the shared budget", async () => {
  let calls = 0;
  global.fetch = async () => {
    calls++;
    return Response.json({});
  };
  for (const token of ["", "b".repeat(64)])
    assert.equal((await post("WALK", "Test", token)).status, 401);
  assert.equal(calls, 0);
  for (let i = 0; i < 21; i++) {
    const result = await post("WALK", "Test");
    if (result.status === 429) {
      assert.ok(calls > 0 && calls < 20);
      return;
    }
    assert.equal(result.status, 404);
  }
  assert.fail("missing rate limit");
});
