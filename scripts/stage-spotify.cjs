const fs = require("node:fs");
const source = "dist/spotify-site",
  site = source;
const read = (f) => fs.readFileSync(f, "utf8");
const path = read(source + "/index.html").match(
  /src="(\/_expo\/static\/js\/web\/AppEntry-[a-f0-9]+\.js)"/,
)[1];
const base = read(source + "/index.html");
if (base.includes("/spotify-map.js"))
  throw Error("Start with a fresh Expo export");
const boot = read("google-preview/device/boot.js");
const js = read(source + path);
const html = base
  .replace(/https:\/\/(?:[\w-]+\.openstreetmap\.(?:org|de)|photon\.komoot\.io)[^\s";]*/g, "")
  .replace(
    '<script src="' + path + '" defer>',
    '<script src="/spotify-map.js" defer></script><script src="' +
      path +
      '" defer>',
  )
  .replace(
    "script-src 'self'",
    "script-src 'self' https://maps.googleapis.com https://maps.gstatic.com https://*.google.com blob: 'unsafe-eval'",
  )
  .replace("style-src 'self'", "style-src 'self' https://fonts.googleapis.com")
  .replace("font-src 'self'", "font-src 'self' https://fonts.gstatic.com")
  .replace(
    "img-src 'self'",
    "img-src 'self' https://*.googleapis.com https://*.google.com https://*.gstatic.com https://*.googleusercontent.com",
  )
  .replace(
    "connect-src ",
    "worker-src 'self' blob:; frame-src https://*.google.com; connect-src https://track-places.vercel.app https://*.googleapis.com https://*.gstatic.com https://*.google.com https://*.googleusercontent.com data: blob: ",
  )
  .replaceAll("#explore button", "#explore button:where(:not(.gm-style *))")
  .replaceAll(
    "#explore .canvas img",
    "#explore .canvas img:where(:not(.gm-style *))",
  )
  .replace("</style>", read("google-preview/device/search.css") + "\n</style>");
if (
  !js.includes("Sign in with Spotify") ||
  !js.includes("Illustrated sample journey") ||
  !html.includes("/spotify-map.js")
)
  throw Error("Unexpected build");
for (const text of [js, boot, html])
  if (
    /AIza[\w-]{35}|gh[pousr]_\w{30}|-----BEGIN .*PRIVATE KEY|C:[\\/]+Users[\\/]+Alex/.test(
      text,
    )
  )
    throw Error("Sensitive content");

fs.writeFileSync(site + "/spotify-map.js", boot);
fs.writeFileSync(site + "/index.html", html);

fs.mkdirSync(site + "/privacy", { recursive: true });
fs.copyFileSync("public/privacy/index.html", site + "/privacy/index.html");
