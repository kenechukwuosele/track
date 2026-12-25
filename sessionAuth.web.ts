// Safari uses a top-level redirect, so it needs neither a popup nor a client secret.
const prefix = "track.spotify.web.";
const scopes =
  "playlist-read-private playlist-read-collaborative user-library-read user-read-playback-state user-modify-playback-state";
export const callback = () => location.origin + location.pathname;
type Session = {
  clientId: string;
  access: string;
  refresh: string;
  expires: number;
};
let current: Session | undefined;
let renewing: Promise<string> | undefined;
let generation = 0;
function encode(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}
function random() {
  return encode(crypto.getRandomValues(new Uint8Array(32)));
}
export async function login(
  input = process.env.EXPO_PUBLIC_SPOTIFY_CLIENT_ID || "",
) {
  const clientId = input.trim();
  if (!/^[a-f0-9]{32}$/i.test(clientId))
    throw Error("Enter your Spotify app’s public Client ID.");
  if (
    !window.isSecureContext ||
    !globalThis.crypto?.subtle ||
    !(location.protocol === "https:" || location.hostname === "127.0.0.1")
  )
    throw Error("Open Track on its registered HTTPS address in Safari.");
  const verifier = random(),
    state = random(),
    redirect = callback();
  const challenge = encode(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)),
    ),
  );
  try {
    sessionStorage.setItem(
      prefix + "pending",
      JSON.stringify({
        clientId,
        state,
        verifier,
        redirect,
        created: Date.now(),
      }),
    );
  } catch {
    throw Error("Allow temporary website storage for Spotify sign-in.");
  }
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirect,
    response_type: "code",
    scope: scopes,
    state,
    code_challenge_method: "S256",
    code_challenge: challenge,
  });
  location.assign("https://accounts.spotify.com/authorize?" + params);
}
async function exchange(
  clientId: string,
  params: Record<string, string>,
  previous?: string,
) {
  const version = generation;
  const response = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: clientId, ...params }),
  });
  if (!response.ok)
    throw Error(
      "Spotify sign-in expired or was rejected. Check your registered address and reconnect.",
    );
  const result = await response.json();
  if (
    version !== generation ||
    !result.access_token ||
    !(result.refresh_token || previous)
  )
    throw Error("Please reconnect Spotify.");
  current = {
    clientId,
    access: result.access_token,
    refresh: result.refresh_token || previous,
    expires: Date.now() + 1000 * result.expires_in,
  };
  return current.access;
}
async function complete() {
  const params = new URLSearchParams(location.search);
  if (!params.has("code") && !params.has("error")) return !!current;
  history.replaceState(null, "", location.pathname);
  const raw = sessionStorage.getItem(prefix + "pending");
  sessionStorage.removeItem(prefix + "pending");
  const grant = raw && JSON.parse(raw);
  if (
    !grant ||
    grant.redirect !== callback() ||
    grant.state !== params.get("state") ||
    Date.now() - grant.created > 600000
  )
    throw Error(
      "Spotify sign-in could not be verified. Start again in this tab.",
    );
  if (params.has("error") || !params.get("code"))
    throw Error("Spotify sign-in cancelled.");
  await exchange(grant.clientId, {
    grant_type: "authorization_code",
    code: params.get("code")!,
    code_verifier: grant.verifier,
    redirect_uri: grant.redirect,
  });
  return true;
}
let completing: Promise<boolean> | undefined;
export function connected() {
  return (completing ??= complete().finally(() => {
    completing = undefined;
  }));
}
export function invalidate() {
  if (current) current.expires = 0;
}
export async function disconnect() {
  generation++;
  current = undefined;
  renewing = undefined;
  try {
    sessionStorage.removeItem(prefix + "pending");
  } catch {}
}
export async function token() {
  if (!current) throw Error("Reconnect Spotify in this tab.");
  if (current.expires > Date.now() + 60000) return current.access;
  return (renewing ??= exchange(
    current.clientId,
    { grant_type: "refresh_token", refresh_token: current.refresh },
    current.refresh,
  ).finally(() => {
    renewing = undefined;
  }));
}
