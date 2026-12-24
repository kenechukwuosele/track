import test from "node:test";
import assert from "node:assert/strict";
import { countSongs, record, decode, meters, playbackAt } from "../journey.mjs";
const p = { song: { id: "a", ms: 210000 }, progress: 180000, playing: true };
test("partial song, exact boundaries and unknown queue tail", () => {
  const queue = [{ ms: 60000 }, { ms: 310000 }];
  assert.deepEqual(
    [0, 30000, 30001, 90000, 90001, 400000, 400001].map((t) =>
      countSongs(t, p, queue),
    ),
    ["0", "1", "2", "2", "3", "3", "3+"],
  );
  assert.equal(countSongs(80000, { ...p, playing: false }, queue), null);
});
test("GPS samples split on pause, restart, skip and missing observations", () => {
  const parts = [];
  const point = { latitude: 0, longitude: 0 };
  [
    p,
    p,
    { ...p, progress: 0 },
    { ...p, playing: false },
    { ...p, song: { id: "b" } },
  ].forEach((s, i) =>
    record(parts, { ...point, latitude: i / 10000 }, s, i * 5000),
  );
  record(parts, point, p, 60000);
  assert.deepEqual(
    parts.map((s) => s.song?.id),
    ["a", "a", undefined, "b", "a"],
  );
  assert.equal(parts.at(-1).points.length, 1);
  assert.equal(parts[0].points.length, 2);
  assert.ok(meters(point, parts[0].points[1]) > 11);
});
test("Google route geometry", () => {
  assert.deepEqual(decode("_p~iF~ps|U_ulLnnqC"), [
    { latitude: 38.5, longitude: -120.2 },
    { latitude: 40.7, longitude: -120.95 },
  ]);
  assert.throws(() => decode("_"));
});
test("simulated playback through arrival survives a round trip through JSON", () => {
  const songs = [186, 205, 165, 242, 191, 224, 180].map((seconds, id) => ({
    id: String(id),
    ms: seconds * 1000,
  }));
  const parts = [];
  const counts = new Set();
  for (let t = 0; t <= 1290000; t += 15000) {
    const { state, queue } = playbackAt(songs, t);
    counts.add(countSongs(1290000 - t, state, queue));
    record(parts, { latitude: t / 1e8, longitude: 0 }, state, t / 30);
  }
  assert.deepEqual([...counts], ["7", "6", "5", "4", "3", "2", "1", "0"]);
  const loaded = JSON.parse(JSON.stringify(parts));
  assert.deepEqual(
    loaded.map((p) => p.song),
    songs,
  );
  assert.equal(loaded.at(-1).points.at(-1).latitude, 0.0129);
  assert.equal(playbackAt(songs, 1500000).state, null);
});
