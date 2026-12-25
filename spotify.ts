import type { Playback, Song, Source } from "./types";
import { token, invalidate } from "./sessionAuth";
export { login, disconnect, connected } from "./sessionAuth";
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
    if (response.status === 404)
      throw Error("Open Spotify on your phone, play a song, then try again.");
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
export const start = (songs: Song[]) =>
  api("me/player/play", "PUT", {
    uris: songs.map((s) => "spotify:track:" + s.id),
  });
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
