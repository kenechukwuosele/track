import type { Trip } from "./types";
import { routeStore } from "./savedRoutes.mjs";
// Storage can be blocked or exhausted even when window.localStorage exists.
let temporary = false;
let memory = "[]";
export const temporaryBookmarks = () => temporary;
export const bookmarks = routeStore({
  getItemSync(key: string) {
    if (!temporary) {
      try {
        const data = localStorage.getItem(key) ?? "[]";
        const entries = JSON.parse(data);
        if (
          !Array.isArray(entries) ||
          entries.some(
            (entry) =>
              typeof entry?.demo !== "boolean" ||
              !Array.isArray(entry.route?.points),
          )
        )
          throw Error("Invalid saved routes");
        memory = data;
      } catch {
        temporary = true;
      }
    }
    return memory;
  },
  setItemSync(key: string, value: string) {
    memory = value;
    if (!temporary) {
      try {
        localStorage.setItem(key, value);
      } catch {
        temporary = true;
      }
    }
  },
});
// Both sample and GPS history expire when the page reloads.
const trips = new Map<number, Trip>();
export const save = (trip: Trip) => trips.set(trip.id, trip);
export const remove = (id: number) => trips.delete(id);
export const history = () => Array.from(trips.values()).reverse();
