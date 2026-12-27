import * as Secure from "expo-secure-store";
import { getRandomValues } from "expo-crypto";
import * as SQLite from "expo-sqlite";
import Storage from "expo-sqlite/kv-store";
export const welcomeSeen = () => Storage.getItemSync("track.welcome") === "1";
export const markWelcomeSeen = () => Storage.setItemSync("track.welcome", "1");
import { routeStore } from "./savedRoutes.mjs";

import type { Trip } from "./types";
export const routeCredential = () => Secure.getItem("track.route.token");
export function storeCredential(value: string) {
  if (!/^[0-9a-f]{64}$/.test(value))
    throw Error("Enter a 64-character lowercase hex route code.");
  Secure.setItem("track.route.token", value, {
    keychainAccessible: Secure.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}
const schema =
  "CREATE TABLE IF NOT EXISTS journeys (id INTEGER PRIMARY KEY,data TEXT NOT NULL); CREATE TABLE IF NOT EXISTS routes (id INTEGER PRIMARY KEY,data TEXT NOT NULL)";
const routeKey = "track.routes.v1";
let temporary = false;
function initialize() {
  const encrypted = SQLite.openDatabaseSync("private-v1.db");
  let key = Secure.getItem("track.db.key");
  if (!key) {
    key = Array.from(getRandomValues(new Uint8Array(32)), (n) =>
      n.toString(16).padStart(2, "0"),
    ).join("");
    Secure.setItem("track.db.key", key, {
      keychainAccessible: Secure.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
  }
  if (!/^[0-9a-f]{64}$/.test(key)) throw Error("Invalid storage key");
  encrypted.execSync(`PRAGMA key = "x'${key}'"`);
  if (!encrypted.getFirstSync("PRAGMA cipher_version"))
    throw Error("SQLCipher unavailable");
  encrypted.execSync("PRAGMA secure_delete=ON; " + schema);
  // Commit before clearing either legacy store. Retries cannot overwrite newer records.
  const old = SQLite.openDatabaseSync("journeys.db");
  try {
    old.execSync(
      "PRAGMA secure_delete=ON; CREATE TABLE IF NOT EXISTS journeys (id INTEGER PRIMARY KEY,data TEXT NOT NULL)",
    );
    const routes = Storage.getItemSync(routeKey);
    encrypted.withTransactionSync(() => {
      for (const row of old.getAllSync<{ id: number; data: string }>(
        "SELECT id,data FROM journeys",
      ))
        encrypted.runSync(
          "INSERT OR IGNORE INTO journeys VALUES (?,?)",
          row.id,
          row.data,
        );
      if (routes)
        encrypted.runSync("INSERT OR IGNORE INTO routes VALUES (1,?)", routes);
    });
    old.execSync("DELETE FROM journeys");
    if (routes) {
      const kv = SQLite.openDatabaseSync("ExpoSQLiteStorage", {
        useNewConnection: true,
      });
      try {
        kv.execSync("PRAGMA secure_delete=ON");
        kv.runSync("DELETE FROM storage WHERE key=?", routeKey);
      } finally {
        kv.closeSync();
      }
    }
  } finally {
    old.closeSync();
  }
  return encrypted;
}
function openPrivate() {
  try {
    return initialize();
  } catch {
    temporary = true;
    const memory = SQLite.openDatabaseSync(":memory:");
    memory.execSync(schema);
    return memory;
  }
}
const db = openPrivate();
export const temporaryBookmarks = () => temporary;
export const bookmarks = routeStore({
  getItemSync: () =>
    db.getFirstSync<{ data: string }>("SELECT data FROM routes WHERE id=1")
      ?.data ?? null,
  setItemSync: (_key: string, data: string) =>
    db.runSync("INSERT OR REPLACE INTO routes VALUES (1,?)", data),
});
export function clearRecords() {
  db.withTransactionSync(() =>
    db.execSync("DELETE FROM journeys; DELETE FROM routes"),
  );
  if (temporary)
    throw Error(
      "Temporary records cleared. Unlock the device and reopen a SQLCipher build to clear any older records.",
    );
}
export const save = (trip: Trip) =>
  db.runSync(
    "INSERT OR REPLACE INTO journeys VALUES (?,?)",
    trip.id,
    JSON.stringify(trip),
  );
export const remove = (id: number) =>
  db.runSync("DELETE FROM journeys WHERE id=?", id);
export const history = (): Trip[] =>
  db
    .getAllSync<{ data: string }>("SELECT data FROM journeys ORDER BY id DESC")
    .map((r) => JSON.parse(r.data));
