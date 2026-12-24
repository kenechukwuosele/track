import { meters } from "./journey.mjs";

// Store only the route and playlist reference. Track lists are fetched again at use time.
export function routeStore(storage) {
  const key = "track.routes.v1";
  function all() {
    return JSON.parse(storage.getItemSync(key) ?? "[]");
  }
  function write(routes) {
    storage.setItemSync(key, JSON.stringify(routes));
    return routes;
  }
  return {
    all,
    put(route) {
      const entries = all();
      const index = entries.findIndex((r) => r.id === route.id);
      if (index < 0) entries.unshift(route);
      else entries[index] = route;
      return write(entries);
    },
    remove(id) {
      return write(all().filter((r) => r.id !== id));
    },
  };
}

export function fromTrip(trip) {
  const points = trip.parts.flatMap((p) => p.points);
  if (points.length < 2)
    throw Error("This trip needs more GPS points to save a route.");
  const distance = points
    .slice(1)
    .reduce(
      (sum, p, i) =>
        sum +
        (trip.demo
          ? Math.hypot(
              p.latitude - points[i].latitude,
              p.longitude - points[i].longitude,
            ) * 5
          : meters(points[i], p)),
      0,
    );
  if (distance < 1) throw Error("This trip has no recorded movement.");
  const elapsed = (trip.finished ?? trip.parts.at(-1).end) - trip.id;
  return {
    points,
    origin: points[0],
    steps: [],
    meters: distance,
    ms: Math.max(1000, elapsed * (trip.demo ? 15000 / 450 : 1)),
  };
}
export const sampleSources = [
  { id: "river", name: "Riverside" },
  { id: "run", name: "Morning Run" },
  { id: "slow", name: "Easy Miles" },
];
export function sampleSelection(source, songs) {
  const offset = source?.id === "run" ? 2 : source?.id === "slow" ? 4 : 0;
  return [...songs.slice(offset), ...songs.slice(0, offset)];
}
