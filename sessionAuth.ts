import * as Auth from "expo-auth-session";
import * as Store from "expo-secure-store";

const configuredId = process.env.EXPO_PUBLIC_SPOTIFY_CLIENT_ID || "";
const clientKey = "track.spotify.client";
const discovery = {
  authorizationEndpoint: "https://accounts.spotify.com/authorize",
  tokenEndpoint: "https://accounts.spotify.com/api/token",
};
const redirectUri = "com.trackjourneys.mobile://callback";
const key = "track.spotify";
let session: Auth.TokenResponse | null = null;

let generation = 0;
let renewing: Promise<string> | undefined;
function save(data: Auth.TokenResponse, version: number, clientId: string) {
  if (version !== generation) throw Error("Spotify session ended.");
  if (!data.refreshToken) throw Error("Please reconnect Spotify.");
  Store.setItem(clientKey, clientId, {
    keychainAccessible: Store.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
  Store.setItem(key, data.refreshToken, {
    keychainAccessible: Store.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
  session = data;
}
export async function login(input?: string) {
  const clientId = input?.trim() || configuredId;
  if (!/^[a-zA-Z0-9]{32}$/.test(clientId))
    throw Error("Enter your public Spotify client ID in Settings.");
  const version = generation;
  const request = new Auth.AuthRequest({
    clientId,
    redirectUri,
    usePKCE: true,
    scopes: [
      "playlist-read-private",
      "playlist-read-collaborative",
      "user-library-read",
      "user-read-playback-state",
      "user-modify-playback-state",
    ],
  });
  const result = await request.promptAsync(discovery);
  if (result.type !== "success")
    throw Error("Spotify connection cancelled or declined.");
  save(
    await Auth.exchangeCodeAsync(
      {
        clientId,
        redirectUri,
        code: result.params.code,
        extraParams: { code_verifier: request.codeVerifier! },
      },
      discovery,
    ),
    version,
    clientId,
  );
}
export async function disconnect() {
  generation++;
  renewing = undefined;
  session = null;
  await Store.deleteItemAsync(key);
  await Store.deleteItemAsync(clientKey);
}
export const connected = async () => !!(await Store.getItemAsync(key));
export async function token() {
  if (session?.shouldRefresh() === false) return session.accessToken;
  const version = generation;
  return (renewing ??= renew(version).finally(() => {
    if (version === generation) renewing = undefined;
  }));
}
async function renew(version: number) {
  const refreshToken = await Store.getItemAsync(key);
  if (version !== generation || !refreshToken)
    throw Error("Connect Spotify first.");
  const clientId = Store.getItem(clientKey) || configuredId;
  const next = await Auth.refreshAsync({ clientId, refreshToken }, discovery);
  next.refreshToken ||= refreshToken;
  save(next, version, clientId);
  return next.accessToken;
}
export const invalidate = () => {
  session = null;
};
