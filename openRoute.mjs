// Web Mercator, in 256px tiles. Only tiles intersecting the current viewport are requested.
export function project(p, z) {
  const world = 256 * 2 ** z;
  const lat =
    (Math.min(85.05112878, Math.max(-85.05112878, p.latitude)) * Math.PI) / 180;
  return {
    x: (world * (p.longitude + 180)) / 360,
    y: (world * (1 - Math.asinh(Math.tan(lat)) / Math.PI)) / 2,
  };
}
export function unproject(x, y, z) {
  const world = 256 * 2 ** z;
  return {
    longitude: (((((x / world) * 360) % 360) + 360) % 360) - 180,
    latitude:
      (Math.atan(
        Math.sinh(Math.PI * (1 - 2 * Math.max(0, Math.min(1, y / world)))),
      ) *
        180) /
      Math.PI,
  };
}
export function fit(points, width, height) {
  for (let z = 17; z >= 0; z--) {
    const xy = points.map((p) => project(p, z));
    const xs = xy.map((p) => p.x),
      ys = xy.map((p) => p.y);
    const left = Math.min(...xs),
      right = Math.max(...xs),
      top = Math.min(...ys),
      bottom = Math.max(...ys);
    if ((right - left <= width - 68 && bottom - top <= height - 146) || !z)
      return {
        z,
        center: unproject((left + right) / 2, (top + bottom) / 2 - 28, z),
      };
  }
}
const point = ([longitude, latitude]) => ({ latitude, longitude });
export function directions(data) {
  if (data.code !== "Ok" || !data.routes?.length)
    throw Error("No route found. Pick another point on a road or path.");
  return data.routes
    .filter((r) => r.geometry?.coordinates?.length >= 2 && r.duration > 0)
    .map((r) => ({
      origin: point(r.geometry.coordinates[0]),
      points: r.geometry.coordinates.map(point),
      ms: Math.round(r.duration * 1000),
      meters: r.distance,
      steps: r.legs
        .flatMap((leg) => leg.steps)
        .map((s) => {
          const { type, modifier = "" } = s.maneuver;
          const move =
            type === "arrive"
              ? "Arrive"
              : type === "depart"
                ? "Start"
                : type === "roundabout"
                  ? "At the roundabout"
                  : type === "turn"
                    ? "Turn"
                    : "Continue";
          return {
            end: point(s.geometry.coordinates.at(-1)),
            meters: s.distance,
            ms: Math.round(s.duration * 1000),
            maneuver: (type + " " + modifier).toUpperCase(),
            instruction: [move, modifier, s.name ? "on " + s.name : ""]
              .filter(Boolean)
              .join(" "),
          };
        }),
    }))
    .sort((a, b) => a.ms - b.ms);
}
let nextRequest = 0;
export async function openRoute(origin, destination, mode) {
  if (Date.now() < nextRequest)
    throw Error("Please wait a moment before trying again.");
  nextRequest = Date.now() + 1100;
  const profile = mode === "WALK" ? "foot" : "car";
  const coords = [origin, destination]
    .map((p) => [p.longitude.toFixed(3), p.latitude.toFixed(3)].join(","))
    .join(";");
  const abort = new AbortController(),
    timer = setTimeout(() => abort.abort(), 15000);
  try {
    const res = await fetch(
      "https://routing.openstreetmap.de/routed-" +
        profile +
        "/route/v1/driving/" +
        coords +
        "?steps=true&overview=full&geometries=geojson&alternatives=true",
      {
        signal: abort.signal,
        credentials: "omit",
        cache: "no-store",
        redirect: "error",
        referrerPolicy: "no-referrer",
      },
    );
    if (!res.ok)
      throw Error("Community routing is unavailable. Try again later.");
    const routes = directions(await res.json());
    if (!routes.length) throw Error("Pick a destination farther away.");
    return routes;
  } finally {
    clearTimeout(timer);
  }
}
