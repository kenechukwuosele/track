// All playback and ETA values are in milliseconds.
export function playbackAt(songs, elapsed) {
  for (let i = 0; i < songs.length; i++) {
    if (elapsed < songs[i].ms)
      return {
        state: { song: songs[i], progress: elapsed, playing: true },
        queue: songs.slice(i + 1),
      };
    elapsed -= songs[i].ms;
  }
  return { state: null, queue: [] };
}

export function countSongs(eta, current, queue) {
  if (eta <= 0) return "0";
  if (!current || !current.playing) return null;
  let left = eta - Math.max(0, current.song.ms - current.progress);
  let count = left < eta ? 1 : 0;
  for (const song of queue) {
    if (left <= 0) break;
    if (!song?.ms) break;
    left -= song.ms;
    count++;
  }
  return left > 0 ? (count ? count + "+" : null) : String(count);
}

export function meters(a, b) {
  const r = Math.PI / 180;
  const h =
    Math.sin(((a.latitude - b.latitude) * r) / 2) ** 2 +
    Math.cos(a.latitude * r) *
      Math.cos(b.latitude * r) *
      Math.sin(((a.longitude - b.longitude) * r) / 2) ** 2;
  return 12742000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

// Gaps and pauses get their own uncolored segments. Never infer a listen from a plan.
export function record(parts, point, playback, time) {
  const last = parts.at(-1);
  const song = playback?.playing ? playback.song : null;
  const gap = last && time - last.end > 25000;
  if (
    !last ||
    gap ||
    song?.id !== last.song?.id ||
    (song && playback.progress + 4000 < last.progress)
  ) {
    const points = last && !gap ? [last.points.at(-1), point] : [point];
    parts.push({
      song,
      start: time,
      end: time,
      points,
      progress: playback?.progress,
    });
  } else {
    last.end = time;
    last.progress = playback?.progress;
    if (meters(last.points.at(-1), point) >= 3) last.points.push(point);
  }
  return parts;
}

export function decode(encoded) {
  let i = 0,
    lat = 0,
    lng = 0;
  function delta() {
    let result = 0,
      shift = 0,
      b;
    do {
      if (i >= encoded.length || shift > 30) throw Error("Invalid route");
      b = encoded.charCodeAt(i++) - 63;
      result |= (b & 31) << shift;
      shift += 5;
    } while (b >= 32);
    return result & 1 ? ~(result >> 1) : result >> 1;
  }
  const points = [];
  while (i < encoded.length)
    points.push({
      latitude: (lat += delta()) / 1e5,
      longitude: (lng += delta()) / 1e5,
    });
  return points;
}
