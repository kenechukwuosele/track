import { test } from "node:test";
import assert from "node:assert/strict";
import { segments, progress } from "../geometry.mjs";
const points = [0, 1, 2].map((longitude) => ({ longitude, latitude: 0 }));
const route = {
  points,
  steps: [
    { meters: 100, ms: 30000 },
    { meters: 100, ms: 90000 },
  ],
  ms: 120000,
  meters: 200,
};
test("step speed and partial track set predicted change, unknown queue stays blank", () => {
  const pieces = segments(
    route,
    { playing: true, song: { ms: 60000 }, progress: 30000 },
    [{ ms: 45000 }],
  );
  assert.equal(pieces[0].points.at(-1).longitude, 1);
  assert.equal(pieces[1].points.at(-1).longitude, 1.5);
  assert.equal(pieces[2].song, undefined);
});
test("projection handles a fix between vertices and drops completed turns", () => {
  const { remaining } = progress(route, { latitude: 0, longitude: 1.5 });
  assert.equal(remaining.steps.length, 1);
  assert.equal(remaining.ms, 45000);
  assert.equal(remaining.meters, 50);
});
