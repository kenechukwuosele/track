const endpoint = "https://places.googleapis.com/v1/places:searchText";

function safeLink(value, mapsOnly = false) {
  try {
    const u = new URL(value);
    if (u.protocol !== "https:" || u.username || u.password) return null;
    if (
      mapsOnly &&
      ![
        "www.google.com",
        "maps.google.com",
        "maps.app.goo.gl",
        "google.com",
      ].includes(u.hostname)
    )
      return null;
    return u.href;
  } catch {
    return null;
  }
}

export default async function search(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  const fail = (status, error) => res.status(status).json({ error });
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return fail(405, "Use the search form.");
  }
  if (process.env.VERCEL_ENV !== "preview")
    return fail(
      403,
      "Open the protected Vercel Preview deployment to test search.",
    );
  if (
    req.headers["sec-fetch-site"] &&
    req.headers["sec-fetch-site"] !== "same-origin"
  )
    return fail(403, "Use the search form on this site.");
  return authorized(req, res, process.env.GOOGLE_MAPS_API_KEY?.trim());
}
export async function authorized(req, res, key) {
  const fail = (code, error) => res.status(code).json({ error });
  if (req.headers["content-type"]?.split(";")[0] !== "application/json")
    return fail(415, "Use JSON.");
  const text = typeof req.body?.query === "string" ? req.body.query.trim() : "";
  if (text.length < 3 || text.length > 140)
    return fail(400, "Enter a place and town in 3 to 140 characters.");
  if (!key)
    return fail(
      503,
      "Add GOOGLE_MAPS_API_KEY to this branch’s Preview environment and redeploy.",
    );
  try {
    const reply = await fetch(endpoint, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(8500),
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": key,
        "X-Goog-FieldMask":
          "places.location,places.displayName,places.formattedAddress,places.googleMapsUri,places.attributions",
      },
      body: JSON.stringify({
        textQuery: text,
        pageSize: 10,
        ...(Number.isFinite(req.body.lat) &&
        Number.isFinite(req.body.lng) &&
        Math.abs(req.body.lat) <= 90 &&
        Math.abs(req.body.lng) <= 180
          ? {
              locationBias: {
                circle: {
                  center: { latitude: req.body.lat, longitude: req.body.lng },
                  radius: 10000,
                },
              },
            }
          : {}),
      }),
    });
    if (reply.status === 429)
      return fail(429, "Google’s request limit was reached. Try again later.");
    if (reply.status === 403 || reply.status === 401)
      return fail(
        502,
        "Google denied the request. Check your demo key and Places API access.",
      );
    if (!reply.ok)
      return fail(502, "Google Places could not complete the search.");
    const data = await reply.json();
    const places = (data.places ?? []).slice(0, 6).map((p) => ({
      position: p.location
        ? { lat: p.location.latitude, lng: p.location.longitude }
        : null,
      name: p.displayName?.text || "Unnamed place",
      address: p.formattedAddress || "",
      link: safeLink(p.googleMapsUri, true),
      credits: (p.attributions ?? [])
        .map((a) => ({ name: a.provider, link: safeLink(a.providerUri) }))
        .filter((a) => a.name),
    }));
    return res.status(200).json({ places });
  } catch {
    return fail(502, "Search unavailable. Please try again later.");
  }
}
