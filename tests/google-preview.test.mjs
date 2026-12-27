import test from "node:test";
import assert from "node:assert/strict";
import route from "../google-preview/api/route.js";
import maps from "../google-preview/api/maps.js";
import search from "../google-preview/api/search.js";
const origin = { latitude: 51.5, longitude: -0.12 };
const destination = { latitude: 51.505, longitude: -0.075 };
async function request(handler, body = {}, headers = {}) {
  const res = {
    code: 200,
    setHeader() {},
    status(n) {
      this.code = n;
      return this;
    },
    end() {},
    send(data) {
      this.data = data;
    },
    json(data) {
      this.data = data;
    },
  };
  await handler(
    {
      method: handler === maps ? "GET" : "POST",
      headers: {
        "content-type": "application/json",
        "sec-fetch-site": "same-origin",
        "sec-fetch-dest": "script",
        ...headers,
      },
      body,
    },
    res,
  );
  return res;
}
test("Google preview guards and routing adapter", async (t) => {
  const old = process.env;
  process.env = {
    ...old,
    GOOGLE_MAPS_API_KEY: "fixture",
    VERCEL_ENV: "production",
  };
  t.after(() => {
    process.env = old;
  });
  const mock = t.mock.method(globalThis, "fetch", async () => {
    throw Error("Unexpected network request");
  });
  for (const handler of [maps, search, route])
    assert.equal((await request(handler)).code, 403);
  process.env.VERCEL_ENV = "preview";
  for (const handler of [maps, search, route])
    assert.equal(
      (await request(handler, {}, { "sec-fetch-site": "cross-site" })).code,
      403,
    );
  assert.equal(
    (await request(maps, {}, { "sec-fetch-dest": "document" })).code,
    403,
  );
  assert.equal(
    (await request(route, { origin, destination, mode: "FLY" })).code,
    400,
  );
  assert.equal(
    (
      await request(route, {
        origin,
        destination: { ...destination, longitude: 200 },
        mode: "WALK",
      })
    ).code,
    400,
  );
  assert.equal(mock.mock.callCount(), 0);
  for (const mode of ["WALK", "DRIVE"]) {
    mock.mock.mockImplementation(async (_, opts) => {
      const payload = JSON.parse(opts.body);
      assert.equal(payload.travelMode, mode);
      assert.deepEqual(payload.origin.location.latLng, origin);
      assert.equal(opts.redirect, "error");
      return Response.json({
        routes: [45, 30].map((n) => ({
          distanceMeters: 123,
          duration: n + "s",
          polyline: { encodedPolyline: "test" },
          legs: [
            {
              steps: [
                {
                  endLocation: { latLng: destination },
                  staticDuration: "3.5s",
                  navigationInstruction: { instructions: "Turn left" },
                },
              ],
            },
          ],
        })),
      });
    });
    const result = await request(route, { origin, destination, mode });
    assert.equal(result.code, 200);
    assert.equal(result.data[0].ms, 30000);
    assert.equal(result.data[0].steps[0].ms, 3500);
    assert.equal(result.data[0].steps[0].instruction, "Turn left");
  }
  mock.mock.mockImplementation(async () => new Response(null, { status: 429 }));
  assert.equal(
    (await request(route, { origin, destination, mode: "WALK" })).code,
    429,
  );
});
