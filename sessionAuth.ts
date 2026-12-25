import * as Auth from "expo-auth-session";
import * as Store from "expo-secure-store";

const clientId = process.env.EXPO_PUBLIC_SPOTIFY_CLIENT_ID || "";
const discovery = {
  authorizationEndpoint: "https://accounts.spotify.com/authorize",
  tokenEndpoint: "https://accounts.spotify.com/api/token",
};
const redirectUri = "com.trackjourneys.mobile://callback";
const key = "track.spotify";
let session: Auth.TokenResponse | null = null;

async function save(data: Auth.TokenResponse) {
  if (!data.refreshToken) throw Error("Please reconnect Spotify.");
  await Store.setItemAsync(key, data.refreshToken);
  session = data;
}
export async function login(_browserClientId?: string) {
  if (!clientId)
    throw Error("Add the Spotify client ID and rebuild to enable live trips.");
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
  await save(
    await Auth.exchangeCodeAsync(
      {
        clientId,
        redirectUri,
        code: result.params.code,
        extraParams: { code_verifier: request.codeVerifier! },
      },
      discovery,
    ),
  );
}
export async function disconnect() {
  session = null;
  await Store.deleteItemAsync(key);
}
export const connected = async () => !!(await Store.getItemAsync(key));
export async function token() {
  if (session?.shouldRefresh() === false) return session.accessToken;
  const refreshToken = await Store.getItemAsync(key);
  if (!refreshToken) throw Error("Connect Spotify first.");
  const next = await Auth.refreshAsync({ clientId, refreshToken }, discovery);
  next.refreshToken ||= refreshToken;
  await save(next);
  return next.accessToken;
}
export const invalidate = () => {
  session = null;
};
