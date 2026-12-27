import test from "node:test";
import assert from "node:assert/strict";
import { project, unproject, directions, fit } from "../openRoute.mjs";

const origin = { latitude: 51.5, longitude: -0.12 },
  destination = { latitude: 51.51, longitude: -0.13 };
const geometry = {
  coordinates: [
    [-0.12, 51.5],
    [-0.13, 51.51],
  ],
};
const step = {
  distance: 100,
  duration: 60,
  geometry,
  maneuver: { type: "turn", modifier: "left" },
  name: "Test Road",
};
const route = { ...step, legs: [{ steps: [step] }] };
const data = { code: "Ok", routes: [{ ...route, duration: 80 }, route] };
test("map pins round-trip and the camera fits the route", () => {
  const { z, center } = fit([origin, destination], 320, 300);
  for (const p of [origin, destination]) {
    const { x, y } = project(p, z);
    const pin = unproject(x, y, z);
    assert.ok(
      Math.abs(pin.latitude - p.latitude) < 1e-8 &&
        Math.abs(pin.longitude - p.longitude) < 1e-8,
    );
    assert.ok(
      Math.abs(project(center, z).x - x) < 160 &&
        Math.abs(project(center, z).y - y) < 150,
    );
  }
});
test("OSRM alternatives use milliseconds, coordinate order and step endpoints", () => {
  const routes = directions(data);
  assert.deepEqual(
    routes.map((r) => r.ms),
    [60000, 80000],
  );
  assert.deepEqual(routes[0].origin, origin);
  assert.deepEqual(routes[0].steps[0].end, destination);
  assert.equal(routes[0].steps[0].instruction, "Turn left on Test Road");
  assert.throws(() => directions({ code: "NoRoute" }), /No route/);
});
for (const [mode, profile] of [
  ["WALK", "foot"],
  ["DRIVE", "car"],
]) {
  test(
    mode + " selects the correct community endpoint and throttles retries",
    async (t) => {
      const { openRoute } = await import("../openRoute.mjs?" + mode);
      const fetch = t.mock.method(globalThis, "fetch", async () => ({
        ok: true,
        json: async () => data,
      }));
      await openRoute({ ...origin, latitude: 51.50027 }, destination, mode);
      assert.ok(
        fetch.mock.calls[0].arguments[0].startsWith(
          "https://routing.openstreetmap.de/routed-" +
            profile +
            "/route/v1/driving/-0.120,51.500;-0.130,51.510?",
        ),
      );
      await assert.rejects(openRoute(origin, destination, mode), /wait/);
      assert.equal(fetch.mock.callCount(), 1);
    },
  );
}
