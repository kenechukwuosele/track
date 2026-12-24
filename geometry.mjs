import { meters } from "./journey.mjs";

function length(a, b, demo) {
  return demo
    ? Math.hypot(a.latitude - b.latitude, a.longitude - b.longitude)
    : meters(a, b);
}
function interpolate(a, b, t) {
  return {
    latitude: a.latitude + (b.latitude - a.latitude) * t,
    longitude: a.longitude + (b.longitude - a.longitude) * t,
  };
}
// Project a fix onto a polyline, including long edges with no intermediate vertices.
export function nearest(points, fix, demo = false) {
  let best = { index: 0, t: 0, offset: Infinity, point: points[0] };
  const scale = demo ? 1 : Math.cos((fix.latitude * Math.PI) / 180);
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i];
    const x = (b.longitude - a.longitude) * scale,
      y = b.latitude - a.latitude;
    const t = Math.max(
      0,
      Math.min(
        1,
        ((fix.longitude - a.longitude) * scale * x +
          (fix.latitude - a.latitude) * y) /
          (x * x + y * y || 1),
      ),
    );
    const point = interpolate(a, b, t);
    const offset = length(point, fix, demo);
    if (offset < best.offset) best = { index: i - 1, t, offset, point };
  }
  return best;
}
export function progress(route, fix, demo = false) {
  const { points, steps } = route;
  const hit = nearest(points, fix, demo);
  const rest = [hit.point, ...points.slice(hit.index + 1)];
  const total = points.reduce(
    (sum, p, i) => (i ? sum + length(points[i - 1], p, demo) : 0),
    0,
  );
  const fraction = Math.min(
    1,
    rest.reduce(
      (sum, p, i) => (i ? sum + length(rest[i - 1], p, demo) : 0),
      0,
    ) / (total || 1),
  );
  const m = route.meters * fraction;
  let consumed = route.meters - m;
  let index = 0;
  while (index < steps.length - 1 && consumed >= steps[index].meters) {
    consumed -= steps[index++].meters;
  }
  const current = steps[index];
  const left = current ? Math.max(0, current.meters - consumed) : m;
  const pending = steps.slice(index);
  if (current)
    pending[0] = {
      ...current,
      meters: left,
      ms: (current.ms * left) / (current.meters || 1),
    };
  const totalMs = steps.reduce((s, p) => s + p.ms, 0);
  const ms = totalMs
    ? (route.ms * pending.reduce((s, p) => s + p.ms, 0)) / totalMs
    : route.ms * fraction;
  return {
    offset: hit.offset,
    remaining: {
      ...route,
      points: rest,
      origin: hit.point,
      meters: m,
      ms,
      steps: pending,
    },
  };
}
// Estimate future song boundaries by travel time, weighted by Google's step durations.
export function segments(route, player, queue, demo = false) {
  const { points, steps, ms } = route;
  if (points.length < 2 || !ms) return [];
  const totalMs = steps.reduce((n, s) => n + s.ms, 0);
  const totalMeters = steps.reduce((n, s) => n + s.meters, 0);
  const distances = [0];
  for (let i = 1; i < points.length; i++)
    distances.push(distances[i - 1] + length(points[i - 1], points[i], demo));
  const size = distances.at(-1);
  function boundary(time) {
    if (time >= ms) return size;
    if (!totalMs || !totalMeters) return (size * time) / ms;
    let remaining = (time * totalMs) / ms,
      travelled = 0;
    for (const step of steps) {
      if (remaining < step.ms)
        return (
          (size * (travelled + (step.meters * remaining) / step.ms)) /
          totalMeters
        );
      remaining -= step.ms;
      travelled += step.meters;
    }
    return size;
  }
  let cursor = 1,
    elapsed = 0,
    part = [points[0]];
  const result = [];
  const songs = player?.playing ? [player.song, ...queue] : [];
  for (let i = 0; i <= songs.length && elapsed < ms; i++) {
    const song = songs[i];
    elapsed += song
      ? Math.max(0, song.ms - (i === 0 ? player.progress : 0))
      : ms;
    const end = boundary(elapsed);
    while (cursor < points.length - 1 && distances[cursor] < end)
      part.push(points[cursor++]);
    const last = interpolate(
      points[cursor - 1],
      points[cursor],
      (end - distances[cursor - 1]) /
        (distances[cursor] - distances[cursor - 1] || 1),
    );
    part.push(last);
    result.push({ points: part, song });
    part = [last];
  }
  return result;
}
