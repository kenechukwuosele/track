import * as SQLite from "expo-sqlite";
import Storage from "expo-sqlite/kv-store";
import { routeStore } from "./savedRoutes.mjs";
export const bookmarks = routeStore(Storage);
export const temporaryBookmarks=()=>false;
import type { Trip } from "./types";
const db = SQLite.openDatabaseSync("journeys.db");
db.execSync(
  "CREATE TABLE IF NOT EXISTS journeys (id INTEGER PRIMARY KEY, data TEXT NOT NULL)",
);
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
