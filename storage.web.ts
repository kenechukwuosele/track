import type { Trip } from "./types";
import { routeStore } from "./savedRoutes.mjs";
export function welcomeSeen() {
  const params = new URLSearchParams(location.search);
  if (params.has("code") || params.has("error")) return true;
  try {
    return localStorage.getItem("track.welcome") === "1";
  } catch {
    return false;
  }
}
export function markWelcomeSeen() {
  try {
    localStorage.setItem("track.welcome", "1");
  } catch {
    // The guide can still be dismissed for this visit.
  }
}

export const routeCredential = () => null;
export const storeCredential = (_value: string) => {
  throw Error("Native only");
};
let temporary = false;
export const temporaryBookmarks = () => temporary;
// Keep live data in this document. Only fictional sample bookmarks persist.
const key = "track.routes.v1";
let memory = "[]";
function samples(value: string) {
  const entries = JSON.parse(value);
  if (
    !Array.isArray(entries) ||
    entries.some(
      (entry) =>
        typeof entry?.demo !== "boolean" || !Array.isArray(entry.route?.points),
    )
  )
    throw Error("Invalid bookmarks");
  return JSON.stringify(
    entries.filter(
      (entry) => entry?.demo === true && Array.isArray(entry.route?.points),
    ),
  );
}
try {
  sessionStorage.removeItem("track.plan");
} catch {}
try {
  const previous = localStorage.getItem(key) ?? "[]";
  const safe = samples(previous);
  if (safe !== previous) localStorage.setItem(key, safe);
  memory = previous;
} catch {
  temporary = true;
}
export const bookmarks = routeStore({
  getItemSync: () => memory,
  setItemSync(_key: string, value: string) {
    memory = value;
    try {
      localStorage.setItem(key, samples(value));
    } catch {
      temporary = true;
    }
  },
});
export function clearRecords() {
  memory = "[]";
  trips.clear();
  try {
    localStorage.removeItem(key);
    sessionStorage.removeItem("track.plan");
  } catch {
    throw Error(
      "Temporary data cleared. Clear site data in browser settings to remove any older bookmarks.",
    );
  }
}
// Both sample and GPS history expire when the page reloads.
const trips = new Map<number, Trip>();
export const save = (trip: Trip) => trips.set(trip.id, trip);
export const remove = (id: number) => trips.delete(id);
export const history = () => Array.from(trips.values()).reverse();
