import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { authorized as search } from "../api/search.js";
import { authorized as route } from "../api/route.js";

const redirect = "https://track.kenechukwuosele.me/";
function sign(value, secret) {
  return createHmac("sha256", secret).update(value).digest("hex");
}
async function authorize(body, res, secret) {
  const clientId = process.env.SPOTIFY_CLIENT_ID?.trim();
  if (!clientId) return res.status(503).end();
  const { code, code_verifier } = body;
  if (
    typeof code !== "string" ||
    !code ||
    code.length > 4096 ||
    typeof code_verifier !== "string" ||
    !/^[-A-Za-z0-9._~]{43,128}$/.test(code_verifier)
  )
    return res.status(400).end();
  try {
    const token = await fetch("https://accounts.spotify.com/api/token", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        code_verifier,
        client_id: clientId,
        redirect_uri: redirect,
      }),
    });
    if (!token.ok) return res.status(401).end();
    const { access_token, refresh_token, expires_in } = await token.json();
    if (!access_token || !refresh_token || !expires_in)
      return res.status(401).end();
    const access = await fetch(
      "https://api.spotify.com/v1/me/playlists?limit=1",
      {
        redirect: "error",
        signal: AbortSignal.timeout(9000),
        headers: { Authorization: "Bearer " + access_token },
      },
    );
    await access.body?.cancel();
    if (!access.ok) return res.status(access.status === 403 ? 403 : 503).end();
    const grant =
      Date.now() + 8 * 3600000 + "." + randomBytes(18).toString("hex");
    return res
      .status(200)
      .json({
        access_token,
        refresh_token,
        expires_in,
        mapSession: grant + "." + sign(grant, secret),
      });
  } catch {
    return res.status(503).end();
  }
}
export default async function test(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Vary", "Origin");
  res.setHeader("X-Content-Type-Options", "nosniff");
  const origin = "https://track.kenechukwuosele.me";
  if (req.headers.origin !== origin) return res.status(403).end();
  res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).end();
  const secret = process.env.TRACK_SESSION_SECRET;
  if (!secret) return res.status(503).end();
  if (req.headers["content-type"]?.split(";")[0] !== "application/json")
    return res.status(415).end();
  if (req.body?.action === "status") {
    if(!process.env.SPOTIFY_CLIENT_ID?.trim()||!process.env.TRACK_TEST_MAPS_KEY?.trim())return res.status(503).end();
    return res.status(200).json({ ready: true });
  }
  if (req.body?.action === "login") return authorize(req.body, res, secret);
  const match = /^Bearer (([0-9]{13})\.[a-f0-9]{36})\.([a-f0-9]{64})$/.exec(
    req.headers.authorization || "",
  );
  if (
    !match ||
    Number(match[2]) <= Date.now() ||
    !timingSafeEqual(
      Buffer.from(match[3], "hex"),
      Buffer.from(sign(match[1], secret), "hex"),
    )
  )
    return res.status(403).end();
  const key = process.env.TRACK_TEST_MAPS_KEY?.trim();
  if (!key) return res.status(503).end();
  if (req.body?.action === "maps") return res.status(200).json({ key });
  const handler = { search, route }[req.body?.action];
  if (handler !== search && handler !== route) return res.status(400).end();
  return handler(req, res, key);
}
