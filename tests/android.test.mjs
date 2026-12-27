import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { decode } from "../journey.mjs";

const js = ts.transpileModule(
  readFileSync(new URL("../trips.ts", import.meta.url), "utf8"),
  {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  },
).outputText;

function native(
  location,
  fetch,
  endpoint = "https://example.org/route",
  credential = "test-access",
) {
  const exports = {};
  const modules = {
    "react-native": { Platform: { OS: "android" } },
    "expo-location": location,
    "./journey.mjs": { decode },
    "./storage": { routeCredential: () => credential },
  };
  new Function("exports", "require", "process", "fetch", js)(
    exports,
    (id) => modules[id],
    { env: { EXPO_PUBLIC_ROUTE_URL: endpoint } },
    fetch,
  );
  return exports;
}

test("Android rejects coarse permission, disabled services and unreliable GPS", async () => {
  const android = { accuracy: "coarse" };
  const coords = { latitude: 8, longitude: 4, accuracy: 90 };
  const location = {
    requestForegroundPermissionsAsync: async () => ({ granted: true, android }),
    hasServicesEnabledAsync: async () => false,
    Accuracy: { High: 4 },
    getCurrentPositionAsync: async () => ({ coords }),
  };
  const { locate } = native(location);
  await assert.rejects(locate(), /precise location/);
  android.accuracy = "fine";
  await assert.rejects(locate(), /location services/);
  location.hasServicesEnabledAsync = async () => true;
  await assert.rejects(locate(), /imprecise/);
  coords.accuracy = 5;
  assert.deepEqual(await locate(), { latitude: 8, longitude: 4 });
});

test("Android keeps coordinates local without a clean HTTPS URL and route credential", async () => {
  let sent = 0;
  const send = async () => {
    sent++;
    throw Error("Unexpected request");
  };
  const pin = { latitude: 8, longitude: 4 };
  for (const endpoint of [
    "",
    "http://example.org/route",
    "https://user@example.org/route",
    "https://example.org/route?test=1",
    "https://example.org/route#test",
  ]) {
    await assert.rejects(
      native({}, send, endpoint).route(pin, pin, "WALK"),
      /HTTPS|route server URL/,
    );
  }
  await assert.rejects(
    native({}, send, undefined, null).route(pin, pin, "WALK"),
    /access code/,
  );
  assert.equal(sent, 0);
});

test("Android sends a map pin to the authenticated route server and decodes its path", async () => {
  const origin = { latitude: 8, longitude: 4 };
  const destination = { latitude: 8.001, longitude: 4.002 };
  const { route } = native({}, async (url, request) => {
    assert.equal(url, "https://example.org/route");
    assert.equal(request.headers.Authorization, "Bearer test-access");
    assert.equal(request.redirect, "error");
    assert.deepEqual(JSON.parse(request.body), {
      origin,
      destination,
      mode: "WALK",
    });
    return Response.json([{ line: "??AA", ms: 10000, meters: 10, steps: [] }]);
  });
  const [walk] = await route(origin, destination, "WALK");
  assert.equal(walk.points.length, 2);
});
