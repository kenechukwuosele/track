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
  if ((globalThis as any).trackTestCall) {
    const probe = await connectGate("status", {});
    if (!probe.ok || !(await probe.json().catch(()=>null))?.ready)
      throw Error("Track’s sign-in service is unavailable. Try again in a few minutes.");
  }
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
async function connectGate(action:"status"|"login", body:Record<string,string>):Promise<Response>{
 const controller = new AbortController();
 const timeout=setTimeout(()=>controller.abort(),action==="status"?10000:25000);
 try{
   return await (globalThis as any).trackTestCall(action,{body:JSON.stringify(body),signal:controller.signal});
 }catch{
   if(!navigator.onLine)throw Error("You’re offline. Reconnect and try signing in again.");
   throw Error("Can’t reach Track’s sign-in service. Open Track in Chrome or Safari and switch between Wi-Fi and mobile data, then try again.");
 }finally{clearTimeout(timeout)}
}
async function exchange(
  clientId: string,
  params: Record<string, string>,
  previous?: string,
) {
  const version = generation;
  const gate=(globalThis as any).trackTestCall;
 const unlock=gate && params.grant_type==="authorization_code";
 const response = unlock ? await connectGate("login",params) : await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    redirect: "error",
    cache: "no-store",
    credentials: "omit",
    referrerPolicy: "no-referrer",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: clientId, ...params }),
  });
  if(unlock && response.status===403)throw Error('Spotify denied playlist access. Check that you signed in with the account invited to Track.');
  if(unlock && (response.status===429 || response.status>=500))throw Error('Spotify verification unavailable. Please reconnect.');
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
  if(unlock){if(!result.mapSession)throw Error('Sign in again to unlock Google Maps.'); (globalThis as any).trackSession(result.mapSession)}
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
  (globalThis as any).trackSession?.('');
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
