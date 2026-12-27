// Maps JS needs a browser-visible key. Only serve the loader to this
// authenticated Vercel preview as a same-origin script, never to production.
export default function maps(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (
    process.env.VERCEL_ENV !== "preview" ||
    req.method !== "GET" ||
    req.headers["sec-fetch-site"] !== "same-origin" ||
    req.headers["sec-fetch-dest"] !== "script"
  )
    return res.status(403).end();
  const key = process.env.GOOGLE_MAPS_API_KEY?.trim();
  if (!key) return res.status(503).end();
  const src = new URL("https://maps.googleapis.com/maps/api/js");
  src.search = new URLSearchParams({
    key,
    libraries: "places",
    v: "weekly",
    loading: "async",
    callback: "initMap",
    auth_referrer_policy: "origin",
  });
  res.setHeader("Content-Type", "application/javascript; charset=utf-8");
  res
    .status(200)
    .send("window.loadGoogleMaps(" + JSON.stringify(src.href) + ")");
}
