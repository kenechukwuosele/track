import { test } from "node:test";
import assert from "node:assert/strict";
import { routeStore, fromTrip, sampleSelection } from "../savedRoutes.mjs";
import { DatabaseSync } from "node:sqlite";
test("two paths with the same name keep independent playlists across reload, change, clear and removal", () => {
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE kv(key TEXT PRIMARY KEY,value TEXT)");
  const storage = {
    getItemSync: (key) =>
      db.prepare("SELECT value FROM kv WHERE key=?").get(key)?.value,
    setItemSync: (key, value) =>
      db.prepare("INSERT OR REPLACE INTO kv VALUES (?,?)").run(key, value),
  };
  const a = { id: "abc", name: "Intervals" },
    b = { id: "xyz", name: "Long run" };
  const first = {
    id: "one",
    name: "Park",
    route: { meters: 1200 },
    playlist: a,
  };
  const second = { ...first, id: "two", route: { meters: 3500 }, playlist: b };
  const store = routeStore(storage);
  store.put(first);
  store.put(second);
  assert.deepEqual(routeStore(storage).all(), [second, first]);
  store.put({ ...first, playlist: b });
  assert.equal(routeStore(storage).all()[1].playlist.id, "xyz");
  store.put({ ...first, playlist: null });
  assert.deepEqual(routeStore(storage).all(), [
    second,
    { ...first, playlist: null },
  ]);
  assert.deepEqual(store.remove("one"), [second]);
  db.close();
});
test("reusable paths retain GPS and timing without historical songs", () => {
  const points = [
    { latitude: 0, longitude: 0 },
    { latitude: 0, longitude: 0.001 },
  ];
  const path = fromTrip({
    id: 1000,
    finished: 61000,
    parts: [{ points, song: { id: "old" } }],
  });
  assert.deepEqual(path.points, points);
  assert.equal(path.ms, 60000);
  assert.ok(path.meters > 110 && path.meters < 112);
  assert.equal(JSON.stringify(path).includes("old"), false);
  assert.throws(() => fromTrip({ parts: [] }));
});
test("sample music returns to its original order after clearing", () => {
  const songs = [0, 1, 2, 3, 4];
  assert.equal(sampleSelection({ id: "run" }, songs)[0], 2);
  assert.deepEqual(sampleSelection(null, songs), [0, 1, 2, 3, 4]);
});
