// After an isolated Expo web export with EXPO_PUBLIC_GOOGLE_PREVIEW=1.
// Only this preview accepts Google scripts. Keep the public site's CSP intact.
import {
  readFileSync as read,
  writeFileSync as write,
  mkdirSync,
  copyFileSync,
} from "node:fs";
import { createHash } from "node:crypto";
const output = "dist/google-track/";
const html = output + "public/index.html";
let page = read(html, "utf8");
const config = JSON.parse(read("google-preview/vercel.json", "utf8"));
const csp = config.headers[0].headers.find(
  (h) => h.key === "Content-Security-Policy",
);
const hash = createHash("sha256")
  .update(
    page.match(/<script>([\s\S]*?)<\/script>/)[1].replaceAll("\r\n", "\n"),
  )
  .digest("base64");
csp.value = csp.value
  .replace("script-src ", "script-src 'sha256-" + hash + "' ")
  .replace("font-src ", "font-src 'self' data: ")
  .replace("img-src ", "img-src https://*.scdn.co https://*.spotifycdn.com ")
  .replace(
    "connect-src ",
    "connect-src https://accounts.spotify.com https://api.spotify.com ",
  );
page = page
  .replace(/<meta http-equiv="Content-Security-Policy"[^>]+>/, "")
  .replaceAll("#explore button", "#explore button:where(:not(.gm-style *))")
  .replaceAll(
    "#explore .canvas img",
    "#explore .canvas img:where(:not(.gm-style *))",
  );
write(html, page);
mkdirSync(output + "api", { recursive: true });
for (const file of [
  "api/maps.js",
  "api/search.js",
  "api/route.js",
  "package.json",
])
  copyFileSync("google-preview/" + file, output + file);
write(output + "vercel.json", JSON.stringify(config));

// Vercel excludes any directory named node_modules, even in Expo's public assets.
const bundle=output+"public"+page.match(/src="(\/_expo\/static\/js\/web\/AppEntry-[a-f0-9]+\.js)"/)[1];
const fonts=output+"public/fonts/";
mkdirSync(fonts,{recursive:true});
const js=read(bundle,"utf8").replace(/\/assets\/node_modules\/[^"']+?\/((?:Poppins_\w+|Ionicons)\.[a-f0-9]+\.ttf)/g,(path,name)=>{
 copyFileSync(output+"public"+path,fonts+name);
 return "/fonts/"+name;
});
write(bundle,js);
