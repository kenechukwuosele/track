import type { Playback, Song, Source } from "./types";
import { token, invalidate } from "./sessionAuth";
export { login, disconnect, connected } from "./sessionAuth";
class PlayerUnavailable extends Error {}
let blockedUntil = 0;
async function api(path: string, method = "GET", body?: object): Promise<any> {
  if (Date.now() < blockedUntil)
    throw Error("Spotify is rate limiting playback checks. Try again shortly.");
  const access = await token();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch("https://api.spotify.com/v1/" + path, {
      method,
      signal: controller.signal,
      headers: {
        Authorization: "Bearer " + access,
        "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (response.status === 429)
      blockedUntil =
        Date.now() + 1000 * (Number(response.headers.get("Retry-After")) || 30);
    if (response.status === 401) {
      invalidate();
      throw Error("Reconnect Spotify to continue.");
    }
    if (response.status === 404) {
      if (path.startsWith("me/player"))
        throw new PlayerUnavailable(
          "Spotify lost the player. Open Spotify on your preferred device and try again.",
        );
      throw Error(
        "Spotify couldn't find this playlist. Choose another playlist.",
      );
    }
    if (response.status === 403)
      throw Error(
        "Check Spotify Premium and permission to use this playlist or device.",
      );
    if (!response.ok)
      throw Error(
        "Spotify unavailable (" + response.status + "). Try again shortly.",
      );
    return response.status === 204 || method !== "GET" ? null : response.json();
  } finally {
    clearTimeout(timer);
  }
}
export const liked = { id: "liked", name: "Liked Songs" };
export async function library() {
  const list: Source[] = [liked];
  for (let offset = 0; ; offset += 50) {
    const page = await api("me/playlists?limit=50&offset=" + offset);
    for (const row of page.items)
      if (row) list.push({ id: row.id, name: row.name });
    if (!page.next) break;
  }
  return list;
}
function track(row: any): Song | null {
  if (
    !row?.id ||
    row.type !== "track" ||
    !row.duration_ms ||
    row.is_local ||
    row.is_playable === false
  )
    return null;
  return {
    id: row.id,
    title: row.name,
    artist: row.artists.map((a: any) => a.name).join(", "),
    ms: row.duration_ms,
    art: row.album?.images?.[1]?.url ?? row.album?.images?.[0]?.url,
  };
}
export async function selection(source: Source, eta: number) {
  const songs: Song[] = [];
  const path =
    source.id === "liked" ? "me/tracks" : "playlists/" + source.id + "/items";
  let total = 0;
  for (let offset = 0; offset < 5000; offset += 50) {
    const page = await api(path + "?limit=50&offset=" + offset);
    for (const row of page.items) {
      const song = track(row?.item ?? row?.track);
      if (song) {
        songs.push(song);
        total += song.ms;
      }
      if (songs.length >= 100) break;
    }
    if (total >= eta + 600000 || songs.length >= 100 || !page.next) break;
  }
  if (!songs.length)
    throw Error("No playable tracks found. Choose another playlist.");
  return songs;
}
export type Device = {
  id: string;
  name: string;
  type: string;
  is_active: boolean;
};
type Choose = (devices: Device[]) => Promise<Device | "retry" | null>;
export async function start(songs: Song[], choose: Choose) {
  if (!songs.length) throw Error("Choose a playlist with playable songs.");
  let lost = false;
  while (true) {
    const response = await api("me/player/devices");
    const devices: Device[] = (response?.devices ?? []).filter(
      (d: any) =>
        typeof d?.id === "string" &&
        d.id.length > 0 &&
        !d.is_restricted &&
        !d.is_private_session,
    );
    const active = devices.find((d) => d.is_active);
    const device =
      (!lost && (active ?? (devices.length === 1 ? devices[0] : undefined))) ||
      (await choose(devices));
    if (!device) return null;
    if (device === "retry") {
      lost = false;
      continue;
    }
    try {
      await api(
        "me/player/play?device_id=" + encodeURIComponent(device.id),
        "PUT",
        { uris: songs.map((s) => "spotify:track:" + s.id) },
      );
      return device;
    } catch (e) {
      if (!(e instanceof PlayerUnavailable) || lost) throw e;
      lost = true;
    }
  }
}
export const control = (action: "pause" | "play" | "next") =>
  api("me/player/" + action, action === "next" ? "POST" : "PUT");
export async function playback(): Promise<Playback | null> {
  const state = await api("me/player");
  const song = track(state?.item);
  return song
    ? { song, playing: state.is_playing, progress: state.progress_ms ?? 0 }
    : null;
}
export async function queue(): Promise<Song[]> {
  const data = await api("me/player/queue");
  const songs: Song[] = [];
  for (const item of data?.queue ?? []) {
    const song = track(item);
    if (!song) break;
    songs.push(song);
  }
  return songs;
}
