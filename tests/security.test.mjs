import assert from "node:assert/strict";
import { test } from "node:test";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { routeStore } from "../savedRoutes.mjs";
import { problems } from "../scripts/check-security.mjs";

test("the release scan detects credentials without echoing them", () => {
  const secret = "fixture-only-" + "7".repeat(64);
  const bundle = Buffer.from(JSON.stringify({ token: secret }));
  assert.deepEqual(problems("app.js", bundle, [secret], true), [
    "configured credential",
  ]);
  assert.deepEqual(
    problems("app.js", Buffer.from("public"), [secret], true),
    [],
  );
  for (const file of [
    ".env",
    ".env.local",
    "release.keystore",
    "server.mjs",
    "app.js.map",
  ]) {
    assert.ok(problems(file, Buffer.alloc(0), [], true).length > 0);
  }
});

test("web token exchange refuses redirects and omits browser credentials", async () => {
  let called = false;
  const auth = load(
    "sessionAuth.web.ts",
    {},
    {
      location: {
        origin: "https://example.org",
        pathname: "/",
        search: "?code=mock&state=valid",
      },
      history: { replaceState() {} },
      sessionStorage: {
        getItem: () =>
          JSON.stringify({
            state: "valid",
            created: Date.now(),
            redirect: "https://example.org/",
            clientId: "test",
            verifier: "fixture",
          }),
        removeItem() {},
      },
      fetch: async (url, options) => {
        called = true;
        assert.equal(url, "https://accounts.spotify.com/api/token");
        assert.equal(options.redirect, "error");
        assert.equal(options.credentials, "omit");
        assert.equal(options.cache, "no-store");
        assert.equal(options.referrerPolicy, "no-referrer");
        return Response.json({
          access_token: "mock",
          refresh_token: "mock",
          expires_in: 3600,
        });
      },
    },
  );
  assert.equal(await auth.connected(), true);
  assert.equal(called, true);
});

const source = (name) =>
  readFileSync(new URL("../" + name, import.meta.url), "utf8").replace(
    /\r\n/g,
    "\n",
  );

// Exercise the actual platform modules with isolated, in-memory platform APIs.
function load(name, modules, globals = {}) {
  const code = ts.transpileModule(source(name), {
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
    },
  }).outputText;
  const api = {};
  new Function("exports", "require", ...Object.keys(globals), code)(
    api,
    (id) => modules[id],
    ...Object.values(globals),
  );
  return api;
}

test("concurrent refreshes cannot restore native credentials after disconnect", async () => {
  let stored = "fixture",
    resolveRefresh,
    requests = 0;
  const auth = load("sessionAuth.ts", {
    "expo-secure-store": {
      getItemAsync: async () => stored,
      getItem: () => "test-client",
      setItem: (_, value) => {
        stored = value;
      },
      deleteItemAsync: async () => {
        stored = null;
      },
    },
    "expo-auth-session": {
      refreshAsync: () => {
        requests++;
        return new Promise((resolve) => {
          resolveRefresh = resolve;
        });
      },
    },
  });
  const pending = [auth.token(), auth.token()];
  await Promise.resolve();
  assert.equal(requests, 1);
  await auth.disconnect();
  resolveRefresh({ accessToken: "late", refreshToken: "rotated" });
  await Promise.all(pending.map((p) => assert.rejects(p, /session ended/)));
  assert.equal(await auth.connected(), false);
  await assert.rejects(auth.token(), /Connect Spotify/);
});

test("web storage removes legacy GPS data and persists only sample routes", () => {
  const live = {
    id: 1,
    demo: false,
    route: { points: [{ latitude: 51.501 }] },
  };
  const sample = { id: 2, demo: true, route: { points: [] } };
  const key = "track.routes.v1";
  const map = new Map([
    [key, JSON.stringify([live])],
    ["track.plan", "private"],
  ]);
  const storage = {
    getItem: (k) => map.get(k),
    setItem: (k, v) => map.set(k, v),
    removeItem: (k) => map.delete(k),
  };
  const open = () =>
    load(
      "storage.web.ts",
      { "./savedRoutes.mjs": { routeStore } },
      { localStorage: storage, sessionStorage: storage },
    );
  const first = open();
  assert.equal(map.has("track.plan"), false);
  assert.deepEqual(first.bookmarks.all(), [live]);
  assert.equal(map.get(key), "[]");
  first.bookmarks.put(sample);
  first.bookmarks.put(live);
  assert.deepEqual(open().bookmarks.all(), [sample]);
  first.save(live);
  first.clearRecords();
  assert.deepEqual(first.history(), []);
  assert.deepEqual(first.bookmarks.all(), []);
  assert.equal(map.has(key), false);
});

test("CSP pins the layout script and disallows arbitrary scripts", () => {
  const html = source("public/index.html");
  const policy = html.match(/Content-Security-Policy" content="([^"]+)"/)[1];
  for (const [, script] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
    const hash = createHash("sha256").update(script).digest("base64");
    assert.equal(
      policy.match(/script-src [^;]+/)[0],
      "script-src 'self' 'sha256-" + hash + "'",
    );
  }
  assert.match(policy, /default-src 'none'/);
  assert.match(policy, /base-uri 'none'/);
  const connections = policy.match(/connect-src ([^;]+)/)[1].split(" ");
  assert.ok(
    connections.includes("https://vector.openstreetmap.org/shortbread_v1/14/"),
  );
  assert.ok(!connections.includes("*") && !connections.includes("https:"));
});

test("native migration commits before removing legacy records and falls back to memory without cipher support", async () => {
  const { DatabaseSync } = await import("node:sqlite");
  const stores = new Map();
  let cipher = false;
  function openDatabaseSync(name) {
    if (!stores.has(name)) stores.set(name, new DatabaseSync(":memory:"));
    const db = stores.get(name);
    return {
      execSync: (sql) => db.exec(sql),
      runSync: (sql, ...args) => db.prepare(sql).run(...args),
      getFirstSync: (sql) =>
        sql === "PRAGMA cipher_version"
          ? cipher
            ? { version: "test" }
            : null
          : db.prepare(sql).get(),
      getAllSync: (sql) => db.prepare(sql).all(),
      withTransactionSync(fn) {
        db.exec("BEGIN");
        try {
          fn();
          db.exec("COMMIT");
        } catch (e) {
          db.exec("ROLLBACK");
          throw e;
        }
      },
      closeSync() {},
    };
  }
  const old = openDatabaseSync("journeys.db");
  old.execSync("CREATE TABLE journeys(id INTEGER PRIMARY KEY,data TEXT)");
  old.runSync("INSERT INTO journeys VALUES(?,?)", 1, JSON.stringify({ id: 1 }));
  const kv = openDatabaseSync("ExpoSQLiteStorage");
  kv.execSync("CREATE TABLE storage(key TEXT PRIMARY KEY,value TEXT)");
  kv.runSync(
    "INSERT INTO storage VALUES(?,?)",
    "track.routes.v1",
    JSON.stringify([{ id: 2 }]),
  );
  const open = () =>
    load("storage.ts", {
      "expo-crypto": { getRandomValues: (arr) => arr.fill(1) },
      "expo-secure-store": { getItem: () => null, setItem() {} },
      "expo-sqlite": { openDatabaseSync },
      "expo-sqlite/kv-store": {
        default: {
          getItemSync: () =>
            kv.getFirstSync("SELECT value FROM storage")?.value,
        },
      },
      "./savedRoutes.mjs": { routeStore },
    });
  const temporary = open();
  assert.equal(temporary.temporaryBookmarks(), true);
  temporary.save({ id: 3 });
  assert.equal(old.getAllSync("SELECT * FROM journeys").length, 1);
  assert.ok(kv.getFirstSync("SELECT * FROM storage"));
  cipher = true;
  const app = open();
  assert.equal(app.temporaryBookmarks(), false);
  assert.deepEqual(app.history(), [{ id: 1 }]);
  assert.deepEqual(app.bookmarks.all(), [{ id: 2 }]);
  assert.equal(old.getAllSync("SELECT * FROM journeys").length, 0);
  assert.equal(kv.getFirstSync("SELECT * FROM storage"), undefined);
  app.clearRecords();
  assert.deepEqual(app.history(), []);
  assert.deepEqual(app.bookmarks.all(), []);
});
