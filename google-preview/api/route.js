const valid = (p) =>
  Number.isFinite(p?.latitude) &&
  Math.abs(p.latitude) <= 90 &&
  Number.isFinite(p.longitude) &&
  Math.abs(p.longitude) <= 180;
const waypoint = ({ latitude, longitude }) => ({
  location: { latLng: { latitude, longitude } },
});
export default async function route(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  const fail = (code, error) => res.status(code).json({ error });
  if (
    process.env.VERCEL_ENV !== "preview" ||
    (req.headers["sec-fetch-site"] &&
      req.headers["sec-fetch-site"] !== "same-origin")
  )
    return fail(403, "Open the private preview.");
  if (req.method !== "POST") return fail(405, "Use POST.");
  return authorized(req, res, process.env.GOOGLE_MAPS_API_KEY?.trim());
}
export async function authorized(req, res, key) {
  const fail = (code, error) => res.status(code).json({ error });
  if (req.headers["content-type"]?.split(";")[0] !== "application/json")
    return fail(415, "Use JSON.");
  const { origin, destination, mode } = req.body || {};
  if (
    !valid(origin) ||
    !valid(destination) ||
    !["WALK", "DRIVE"].includes(mode)
  )
    return fail(400, "Check the start, destination and mode.");
  if (!key) return fail(503, "Google routing is unavailable.");
  try {
    const reply = await fetch(
      "https://routes.googleapis.com/directions/v2:computeRoutes",
      {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(9000),
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": key,
          "X-Goog-FieldMask":
            "routes.duration,routes.distanceMeters,routes.polyline.encodedPolyline,routes.legs.steps.distanceMeters,routes.legs.steps.staticDuration,routes.legs.steps.navigationInstruction,routes.legs.steps.endLocation",
        },
        body: JSON.stringify({
          origin: waypoint(origin),
          destination: waypoint(destination),
          travelMode: mode,
          computeAlternativeRoutes: true,
        }),
      },
    );
    if (reply.status === 429)
      return fail(429, "Google route quota reached. Try later.");
    if (!reply.ok)
      return fail(
        502,
        "Google could not calculate this route. Try another destination.",
      );
    const routes = ((await reply.json()).routes || [])
      .filter(
        (r) =>
          r.polyline?.encodedPolyline &&
          r.distanceMeters > 0 &&
          parseFloat(r.duration) > 0,
      )
      .map((r) => ({
        line: r.polyline.encodedPolyline,
        ms: parseFloat(r.duration) * 1000,
        meters: r.distanceMeters,
        steps: (r.legs?.[0]?.steps || [])
          .filter((s) => valid(s.endLocation?.latLng))
          .map((s) => ({
            end: s.endLocation.latLng,
            ms: parseFloat(s.staticDuration || "0") * 1000,
            meters: s.distanceMeters || 0,
            instruction: s.navigationInstruction?.instructions || "",
            maneuver: s.navigationInstruction?.maneuver || "",
          })),
      }))
      .sort((a, b) => a.ms - b.ms);
    return routes.length
      ? res.status(200).json(routes)
      : fail(404, "No route found. Try another destination or mode.");
  } catch {
    return fail(502, "Google routing unavailable. Please retry.");
  }
}
