import * as Location from "expo-location";
export { save, remove, history } from "./storage";
import type { Mode, Point, Route, Song, Trip } from "./types";
import { decode } from "./journey.mjs";
import { Platform } from "react-native";

export async function locate() {
  if (Platform.OS === "web") {
    if (!window.isSecureContext || !navigator.geolocation)
      throw Error("Location needs a secure browser connection.");
    return new Promise<Point>((resolve, reject) =>
      navigator.geolocation.getCurrentPosition(
        ({ coords }) =>
          resolve({ latitude: coords.latitude, longitude: coords.longitude }),
        () =>
          reject(
            Error(
              "Couldn’t get your position. Allow precise location in Safari and try again.",
            ),
          ),
        { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 },
      ),
    );
  }
  if (!(await Location.requestForegroundPermissionsAsync()).granted)
    throw Error("Enable location in Settings to plan a trip.");
  const {
    coords: { latitude, longitude },
  } = await Location.getCurrentPositionAsync({
    accuracy: Location.Accuracy.High,
  });
  return { latitude, longitude };
}
export async function route(
  origin: Point,
  destination: string | Point,
  mode: Mode,
): Promise<Route[]> {
  const url = process.env.EXPO_PUBLIC_ROUTE_URL;
  if (!url) throw Error("Configure the route server URL to start live trips.");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({ origin, destination, mode }),
    });
    if (!response.ok)
      throw Error("Route unavailable. Check the address and travel mode.");
    return (await response.json()).map(
      ({ line, ms, meters, steps }: Route & { line: string }) => {
        const points = decode(line);
        if (!points.length) throw Error("No route found.");
        return { points, origin, ms, meters, steps };
      },
    );
  } finally {
    clearTimeout(timer);
  }
}

export const sample: Song[] = [
  "Coastline",
  "Light Years",
  "Evergreen",
  "Daybreak",
  "Slow Motion",
  "After Hours",
  "Homebound",
].map((title, i) => ({
  title,
  id: "sample" + i,
  artist: [
    "Civic Sea",
    "Mira Lane",
    "Soft Focus",
    "Westward",
    "Eli Grey",
    "Glass Orchard",
    "Civic Sea",
  ][i],
  ms: [186, 205, 165, 242, 191, 224, 240][i] * 1000,
}));
const corners = [
  [323, 353],
  [320, 322],
  [315, 271],
  [160, 309],
  [141, 308],
  [111, 243],
  [89, 213],
  [76, 198],
  [60, 171],
  [44, 182],
];
export const path = corners
  .slice(1)
  .flatMap(([x, y], i) =>
    Array.from({ length: 10 }, (_, j) => ({
      longitude: corners[i][0] + ((x - corners[i][0]) * j) / 10,
      latitude: corners[i][1] + ((y - corners[i][1]) * j) / 10,
    })),
  )
  .concat({ longitude: 44, latitude: 182 });
export function demoRoute(mode: Mode): Route[] {
  const ms = mode === "WALK" ? 1290000 : 780000;
  const alt = path.map((p, i) => ({
    ...p,
    latitude: p.latitude + Math.sin((i * Math.PI) / 90) * 44,
  }));
  return [path, alt].map((points, i) => ({
    origin: path[0],
    points,
    meters: mode === "WALK" ? 1800 + 200 * i : 3060 + 550 * i,
    ms: ms + 120000 * i,
    steps: [
      {
        end: points[30],
        ms: ms / 3,
        meters: (mode === "WALK" ? 1800 + 200 * i : 3060 + 550 * i) / 3,
        instruction: "Follow Riverside",
        maneuver: "DEPART",
      },
      {
        end: points[60],
        ms: ms / 3,
        meters: (mode === "WALK" ? 1800 + 200 * i : 3060 + 550 * i) / 3,
        instruction: i
          ? "Turn left onto River Walk"
          : "Turn right onto Oak Street",
        maneuver: i ? "TURN_LEFT" : "TURN_RIGHT",
      },
      {
        end: points[90],
        ms: ms / 3 + 120000 * i,
        meters: (mode === "WALK" ? 1800 + 200 * i : 3060 + 550 * i) / 3,
        instruction: "Turn left onto Hill Road",
        maneuver: "TURN_LEFT",
      },
    ],
  }));
}
