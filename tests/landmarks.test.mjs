import test from "node:test";
import assert from "node:assert/strict";
import { readPlaces } from "../landmarks.mjs";

// A one-point Shortbread tile, including an unrelated layer.
function field(n, bytes) {
  return [8 * n + 2, bytes.length, ...bytes];
}
function str(n, text) {
  return field(n, new TextEncoder().encode(text));
}
function tile(layer = "pois", name = "Clinic") {
  const feature = [...field(2, [0, 0, 1, 1]), 24, 1, ...field(4, [9, 32, 64])];
  return new Uint8Array(
    field(3, [
      ...str(1, layer),
      ...field(2, feature),
      ...str(3, "name"),
      ...str(3, "amenity"),
      ...field(4, str(1, name)),
      ...field(4, str(1, "clinic")),
      40,
      64,
    ]),
  );
}
test("reads named POIs at the declared tile extent", () => {
  assert.deepEqual(readPlaces(tile()), [
    { name: "Clinic", kind: "clinic", x: 0.25, y: 0.5 },
  ]);
});
test("skips unrelated layers and unnamed features", () => {
  assert.deepEqual(readPlaces(tile("roads")), []);
  assert.deepEqual(readPlaces(tile("pois", "")), []);
});
test("rejects truncated vector tiles", () =>
  assert.throws(() => readPlaces(tile().slice(0, -1)), /Truncated/));
