import type { Trip } from "./types";
import { routeStore } from "./savedRoutes.mjs";
export const bookmarks = routeStore({
  getItemSync: (key: string) => localStorage.getItem(key),
  setItemSync: (key: string, value: string) => localStorage.setItem(key, value),
});
// Web is a sample-only design preview. Keep simulated journeys separate from device history.
const trips = new Map<number, Trip>();
export const save = (trip: Trip) => trips.set(trip.id, trip);
export const remove = (id: number) => trips.delete(id);
export const history = () => Array.from(trips.values()).reverse();
