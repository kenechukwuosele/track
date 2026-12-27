import { timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
const key = process.env.GOOGLE_ROUTES_KEY;
if (!key) throw Error("Set GOOGLE_ROUTES_KEY on the route server");
const access = process.env.ROUTE_ACCESS_TOKEN;
if (!/^[a-f0-9]{64}$/.test(access ?? ""))
  throw Error("Set ROUTE_ACCESS_TOKEN to 32 random bytes in lowercase hex");
const expected = Buffer.from("Bearer " + access);
// One private pilot credential, one shared budget. No IP or location logs.
let reset = 0,
  remaining = 0,
  active = 0;
const valid = (p) =>
  p &&
  Number.isFinite(p.latitude) &&
  Math.abs(p.latitude) <= 90 &&
  Number.isFinite(p.longitude) &&
  Math.abs(p.longitude) <= 180;
const waypoint = (latLng) => ({
  location: {
    latLng: { latitude: latLng.latitude, longitude: latLng.longitude },
  },
});
export const server = createServer(
  { requestTimeout: 15000, headersTimeout: 10000 },
  async (req, res) => {
    function send(code, data) {
      res.writeHead(code, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      });
      res.end(JSON.stringify(data));
    }
    if (req.url != "/route" || req.method != "POST") return send(404, {});
    const provided = Buffer.from(req.headers.authorization || "");
    if (
      provided.length !== expected.length ||
      !timingSafeEqual(provided, expected)
    )
      return send(401, {});
    const now = Date.now();
    if (now >= reset) {
      reset = now + 60000;
      remaining = 20;
    }
    if (!remaining || active >= 3) {
      res.setHeader("Retry-After", String(Math.ceil((reset - now) / 1000)));
      return send(429, {});
    }
    remaining--;
    active++;
    try {
      req.setEncoding("utf8");
      let body = "";
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 4096) return send(413, {});
      }
      const { origin, destination, mode } = JSON.parse(body);
      if (
        !valid(origin) ||
        !["DRIVE", "WALK"].includes(mode) ||
        !(
          valid(destination) ||
          (typeof destination === "string" &&
            destination.trim() &&
            destination.length <= 300)
        )
      )
        return send(400, {});
      const response = await fetch(
        "https://routes.googleapis.com/directions/v2:computeRoutes",
        {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.timeout(10000),
          headers: {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": key,
            "X-Goog-FieldMask":
              "routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline,routes.legs.steps.distanceMeters,routes.legs.steps.staticDuration,routes.legs.steps.navigationInstruction,routes.legs.steps.endLocation",
          },
          body: JSON.stringify({
            origin: waypoint(origin),
            destination: valid(destination)
              ? waypoint(destination)
              : { address: destination },
            computeAlternativeRoutes: typeof destination === "string",
            travelMode: mode,
            ...(mode === "DRIVE" ? { routingPreference: "TRAFFIC_AWARE" } : {}),
          }),
        },
      );
      if (!response.ok) return send(response.status === 400 ? 400 : 502, {});
      const routes = (await response.json()).routes ?? [];
      if (!routes.length) return send(404, {});
      send(
        200,
        routes
          .map((route) => ({
            ms: parseFloat(route.duration) * 1000,
            meters: route.distanceMeters ?? 0,
            line: route.polyline.encodedPolyline,
            steps: (route.legs?.[0]?.steps ?? []).map((s) => ({
              end: s.endLocation.latLng,
              ms: parseFloat(s.staticDuration || "0") * 1000,
              meters: s.distanceMeters ?? 0,
              instruction: s.navigationInstruction?.instructions ?? "",
              maneuver: s.navigationInstruction?.maneuver ?? "",
            })),
          }))
          .sort((a, b) => a.ms - b.ms),
      );
    } catch (e) {
      send(e instanceof SyntaxError ? 400 : 502, {});
    } finally {
      active--;
    }
  },
).listen(Number(process.env.PORT || 8787), process.env.HOST || "127.0.0.1");
