import test from "node:test";
import assert from "node:assert/strict";
import ts from "typescript";
import { readFileSync } from "node:fs";

function client(devices, statuses = []) {
  const calls = [];
  const code = ts.transpileModule(
    readFileSync(new URL("../spotify.ts", import.meta.url), "utf8"),
    {
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.CommonJS,
      },
    },
  ).outputText;
  const api = {};
  const request = async (url, options) => {
    const path = new URL(url);
    calls.push({
      path: path.pathname,
      device: path.searchParams.get("device_id"),
      method: options.method,
    });
    if (path.pathname === "/v1/me/player/devices")
      return Response.json({ devices: devices.shift() });
    return new Response(null, { status: statuses.shift() ?? 204 });
  };
  new Function("exports", "require", "fetch", code)(
    api,
    () => ({ token: async () => "fixture" }),
    request,
  );
  return { api, calls };
}
const songs = [{ id: "example" }],
  one = { id: "one" },
  two = { id: "two" };
test("a stale device triggers a fresh choice and never silently switches speakers", async () => {
  const { api, calls } = client([[one], [two]], [404, 204]);
  let count = 0;
  const d = await api.start(songs, async (options) => {
    count++;
    assert.deepEqual(options, [two]);
    return options[0];
  });
  assert.equal(count, 1);
  assert.equal(d.id, "two");
  assert.deepEqual(
    calls.map((c) => c.device),
    [null, "one", null, "two"],
  );
});
test("cancelling excludes private, restricted and unidentified devices", async () => {
  const { api, calls } = client([
    [
      { ...one, is_private_session: true },
      { ...two, is_restricted: true },
      { id: null },
    ],
  ]);
  assert.equal(
    await api.start(songs, async (options) => {
      assert.deepEqual(options, []);
      return null;
    }),
    null,
  );
  assert.equal(calls.length, 1);
});
test("a playlist lookup error does not tell the user to play a song", async () => {
  const { api } = client([], [404]);
  await assert.rejects(api.selection({ id: "missing" }, 0), /playlist/);
});
test("a forbidden player request stops without retrying", async () => {
  const { api, calls } = client([[one]], [403]);
  await assert.rejects(
    api.start(songs, () => assert.fail()),
    /Premium/,
  );
  assert.equal(calls.length, 2);
});
